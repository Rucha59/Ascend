package com.sprout.backend.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sprout.backend.entity.ChecklistItem;
import com.sprout.backend.entity.Habit;
import com.sprout.backend.entity.HabitEvidencePhoto;
import com.sprout.backend.entity.HabitEvidenceStat;
import com.sprout.backend.entity.HabitLog;
import com.sprout.backend.entity.HabitStatus;
import com.sprout.backend.entity.JournalEntry;
import com.sprout.backend.entity.JournalImage;
import com.sprout.backend.entity.Milestone;
import com.sprout.backend.entity.Project;
import com.sprout.backend.entity.Todo;
import com.sprout.backend.entity.TodoPriority;
import com.sprout.backend.entity.User;
import com.sprout.backend.repository.UserRepository;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.support.TransactionTemplate;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.InetSocketAddress;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AccountDeletionTest {

    private static final String ADMIN_KEY = "sb_secret_local-fixture";
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final Set<UUID> AUTH_USERS = ConcurrentHashMap.newKeySet();
    private static final Set<String> STORAGE_OBJECTS = ConcurrentHashMap.newKeySet();
    private static final AtomicBoolean FAIL_AUTH_DELETE_ONCE = new AtomicBoolean();
    private static final HttpServer SUPABASE = startSupabaseFixture();

    @TempDir static Path uploads;
    @Autowired private MockMvc mvc;
    @Autowired private EntityManager entities;
    @Autowired private TransactionTemplate transactions;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private UserRepository users;
    @Autowired private AccountDeletionService accountDeletion;
    @MockBean private JwtDecoder decoder;

    @DynamicPropertySource
    static void isolatedServices(DynamicPropertyRegistry properties) {
        String database = System.getenv().getOrDefault("SPRING_DATASOURCE_URL",
                "jdbc:postgresql://localhost:5432/sprout_test");
        if (!database.matches("jdbc:postgresql://(?:localhost|127\\.0\\.0\\.1):[0-9]+/sprout_test")) {
            throw new IllegalStateException("Account deletion tests require a local sprout_test database.");
        }
        properties.add("spring.datasource.url", () -> database);
        properties.add("sprout.supabase.url", () -> "http://127.0.0.1:" + SUPABASE.getAddress().getPort());
        properties.add("sprout.supabase.account-admin-key", () -> ADMIN_KEY);
        properties.add("sprout.supabase.service-key", () -> "");
        properties.add("sprout.supabase.journal-bucket", () -> "journal-images");
        properties.add("sprout.uploads.dir", () -> uploads.toString());
    }

    @AfterAll
    static void stopFixture() {
        SUPABASE.stop(0);
    }

    @Test
    void removesOneAccountAfterTemporaryFailureAndPreservesTheOtherAccount() throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String firstEmail = "first-" + suffix + "@example.test";
        String secondEmail = "second-" + suffix + "@example.test";
        UUID firstAuthId = fakeGoogleSession("first-google", firstEmail);
        UUID secondAuthId = fakeGoogleSession("second-google", secondEmail);

        // A pre-existing account must link to its verified Supabase subject on sign-in.
        User legacy = users.save(User.builder().name("First").username("first-" + suffix)
                .email(firstEmail).password("unused-test-password").build());
        Session first = signIn("first-google");
        Session firstOtherSession = signIn("first-google");
        Session second = signIn("second-google");
        assertThat(first.id()).isEqualTo(legacy.getId());
        assertThat(users.findById(first.id()).orElseThrow().getSupabaseUserId()).isEqualTo(firstAuthId);

        fakeGoogleSession("different-subject", firstEmail);
        exchange("different-subject").andExpect(status().isForbidden());

        jdbc.execute("""
                CREATE TABLE public.google_calendar_connections (
                    user_id bigint PRIMARY KEY REFERENCES public.users(id)
                )
                """);
        try {
            Map<String, Long> firstRows = seedData(first.id());
            Map<String, Long> secondRows = seedData(second.id());
            List<Path> firstFiles = seedPhotos(first.id());
            List<Path> secondFiles = seedPhotos(second.id());
            List<String> firstObjects = seedStorage(first.id());
            List<String> secondObjects = seedStorage(second.id());
            assertRows(firstRows, 1L);
            assertRows(secondRows, 1L);

            FAIL_AUTH_DELETE_ONCE.set(true);
            mvc.perform(delete("/api/users/me").header(HttpHeaders.AUTHORIZATION, first.authorization()))
                    .andExpect(status().isServiceUnavailable());
            assertThat(users.findById(first.id()).orElseThrow().isDeletionPending()).isTrue();
            assertRows(firstRows, 1L);
            profile(first).andExpect(status().isUnauthorized());
            profile(firstOtherSession).andExpect(status().isUnauthorized());
            exchange("first-google").andExpect(status().isForbidden());
            profile(second).andExpect(status().isOk()).andExpect(jsonPath("$.id").value(second.id()));

            accountDeletion.retryPendingDeletions();
            assertRows(firstRows, 0L);
            assertRows(secondRows, 1L);
            assertThat(firstFiles).allSatisfy(file -> assertThat(file).doesNotExist());
            assertThat(secondFiles).allSatisfy(file -> assertThat(file).exists());
            assertThat(STORAGE_OBJECTS).doesNotContainAnyElementsOf(firstObjects).containsAll(secondObjects);
            assertThat(AUTH_USERS).doesNotContain(firstAuthId).contains(secondAuthId);
            profile(first).andExpect(status().isUnauthorized());
            profile(firstOtherSession).andExpect(status().isUnauthorized());
            exchange("first-google").andExpect(status().isUnauthorized());
            profile(second).andExpect(status().isOk()).andExpect(jsonPath("$.id").value(second.id()));
            assertThat(signIn("second-google").id()).isEqualTo(second.id());

            mvc.perform(delete("/api/users/me").header(HttpHeaders.AUTHORIZATION, second.authorization()))
                    .andExpect(status().isNoContent());
            assertRows(secondRows, 0L);
            assertThat(AUTH_USERS).doesNotContain(secondAuthId);
        } finally {
            jdbc.execute("DROP TABLE public.google_calendar_connections");
        }
    }

    private UUID fakeGoogleSession(String token, String email) {
        UUID id = UUID.randomUUID();
        AUTH_USERS.add(id);
        when(decoder.decode(token)).thenReturn(Jwt.withTokenValue(token).header("alg", "ES256")
                .subject(id.toString()).claim("email", email)
                .claim("amr", List.of(Map.of("method", "oauth")))
                .claim("app_metadata", Map.of("provider", "google", "providers", List.of("google")))
                .build());
        return id;
    }

    private ResultActions exchange(String token) throws Exception {
        return mvc.perform(post("/api/auth/register-oauth").header(HttpHeaders.AUTHORIZATION, "Bearer " + token));
    }

    private Session signIn(String token) throws Exception {
        JsonNode result = JSON.readTree(exchange(token).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        return new Session(result.path("user").path("id").asLong(), "Bearer " + result.path("token").asText());
    }

    private ResultActions profile(Session session) throws Exception {
        return mvc.perform(get("/api/users/me").header(HttpHeaders.AUTHORIZATION, session.authorization()));
    }

    private Map<String, Long> seedData(Long userId) {
        return transactions.execute(status -> {
            LocalDate date = LocalDate.of(2026, 1, 5);
            User user = entities.getReference(User.class, userId);
            Todo todo = persist(Todo.builder().user(user).title("Task").priority(TodoPriority.MEDIUM)
                    .tags(List.of("test")).build());
            Habit habit = persist(Habit.builder().user(user).title("Habit").icon("book").color("green")
                    .scheduledDays(Set.of(DayOfWeek.MONDAY)).build());
            HabitLog log = persist(HabitLog.builder().user(user).habit(habit).logDate(date)
                    .status(HabitStatus.COMPLETED).build());
            HabitEvidencePhoto photo = persist(HabitEvidencePhoto.builder().habitLog(log)
                    .storedFileName("legacy.png").contentType("image/png").sizeBytes(1L).build());
            HabitEvidenceStat stat = persist(HabitEvidenceStat.builder().habitLog(log).label("Count").value(1.0).build());
            JournalEntry entry = persist(JournalEntry.builder().user(user).entryDate(date).content("Notes").build());
            JournalImage image = persist(JournalImage.builder().journalEntry(entry)
                    .storedFileName("supabase/photo.png").contentType("image/png").sizeBytes(1L).build());
            Project project = persist(Project.builder().user(user).name("Project").build());
            Milestone milestone = persist(Milestone.builder().project(project).name("Milestone").build());
            ChecklistItem item = persist(ChecklistItem.builder().milestone(milestone).title("Checklist").build());
            jdbc.update("INSERT INTO public.google_calendar_connections(user_id) VALUES (?)", userId);
            return Map.ofEntries(Map.entry("users/id", userId), Map.entry("todos/id", todo.getId()),
                    Map.entry("todo_tags/todo_id", todo.getId()), Map.entry("habits/id", habit.getId()),
                    Map.entry("habit_schedule_days/habit_id", habit.getId()), Map.entry("habit_logs/id", log.getId()),
                    Map.entry("habit_evidence_photos/id", photo.getId()), Map.entry("habit_evidence_stats/id", stat.getId()),
                    Map.entry("journal_entries/id", entry.getId()), Map.entry("journal_images/id", image.getId()),
                    Map.entry("projects/id", project.getId()), Map.entry("milestones/id", milestone.getId()),
                    Map.entry("checklist_items/id", item.getId()), Map.entry("google_calendar_connections/user_id", userId));
        });
    }

    private <T> T persist(T entity) {
        entities.persist(entity);
        return entity;
    }

    private void assertRows(Map<String, Long> rows, long expected) {
        rows.forEach((tableAndColumn, id) -> {
            String[] parts = tableAndColumn.split("/");
            assertThat(jdbc.queryForObject("SELECT count(*) FROM " + parts[0] + " WHERE " + parts[1] + " = ?",
                    Long.class, id)).as(parts[0]).isEqualTo(expected);
        });
    }

    private List<Path> seedPhotos(Long userId) throws IOException {
        List<Path> files = List.of(uploads.resolve("habit-evidence/" + userId + "/legacy.png"),
                uploads.resolve("journal/" + userId + "/legacy.png"));
        for (Path file : files) {
            Files.createDirectories(file.getParent());
            Files.write(file, new byte[] {1});
        }
        return files;
    }

    private List<String> seedStorage(Long userId) {
        List<String> paths = List.of(userId + "/photo.png", userId + "/old/orphan.png");
        STORAGE_OBJECTS.addAll(paths);
        return paths;
    }

    private static HttpServer startSupabaseFixture() {
        try {
            HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            server.createContext("/auth/v1/admin/users/", AccountDeletionTest::handleAuth);
            server.createContext("/storage/v1/", AccountDeletionTest::handleStorage);
            server.start();
            return server;
        } catch (IOException ex) {
            throw new UncheckedIOException(ex);
        }
    }

    private static void handleAuth(HttpExchange request) throws IOException {
        try (request) {
            if (!isAdmin(request)) return;
            UUID id = UUID.fromString(request.getRequestURI().getPath().substring("/auth/v1/admin/users/".length()));
            if (!AUTH_USERS.contains(id)) {
                respond(request, 404, Map.of("error_code", "user_not_found"));
            } else if ("GET".equals(request.getRequestMethod())) {
                respond(request, 200, Map.of("id", id));
            } else if (FAIL_AUTH_DELETE_ONCE.getAndSet(false)) {
                respond(request, 503, Map.of());
            } else if (JSON.readTree(request.getRequestBody()).path("should_soft_delete").asBoolean(true)) {
                respond(request, 400, Map.of());
            } else {
                AUTH_USERS.remove(id);
                respond(request, 200, Map.of());
            }
        }
    }

    private static void handleStorage(HttpExchange request) throws IOException {
        try (request) {
            if (!isAdmin(request)) return;
            switch (request.getRequestURI().getPath()) {
                case "/storage/v1/bucket/journal-images" -> respond(request, 200, Map.of("public", false));
                case "/storage/v1/object/list/journal-images" -> {
                    String prefix = JSON.readTree(request.getRequestBody()).path("prefix").asText();
                    Set<String> folders = new HashSet<>();
                    List<Map<String, String>> entries = new ArrayList<>();
                    for (String object : STORAGE_OBJECTS) {
                        if (!object.startsWith(prefix)) continue;
                        String name = object.substring(prefix.length());
                        int slash = name.indexOf('/');
                        if (slash < 0) entries.add(Map.of("id", object, "name", name));
                        else if (folders.add(name.substring(0, slash))) entries.add(Map.of("name", name.substring(0, slash)));
                    }
                    respond(request, 200, entries);
                }
                case "/storage/v1/object/journal-images" -> {
                    for (JsonNode path : JSON.readTree(request.getRequestBody()).path("prefixes")) {
                        STORAGE_OBJECTS.remove(path.asText());
                    }
                    respond(request, 200, List.of());
                }
                default -> respond(request, 404, Map.of());
            }
        }
    }

    private static boolean isAdmin(HttpExchange request) throws IOException {
        if (ADMIN_KEY.equals(request.getRequestHeaders().getFirst("apikey"))) return true;
        respond(request, 403, Map.of());
        return false;
    }

    private static void respond(HttpExchange request, int status, Object response) throws IOException {
        byte[] bytes = JSON.writeValueAsBytes(response);
        request.getResponseHeaders().set("Content-Type", "application/json");
        request.sendResponseHeaders(status, bytes.length);
        request.getResponseBody().write(bytes);
    }

    private record Session(long id, String authorization) {}
}
