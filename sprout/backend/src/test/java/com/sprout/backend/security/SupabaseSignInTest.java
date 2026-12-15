package com.sprout.backend.security;

import tools.jackson.databind.ObjectMapper;
import com.sprout.backend.config.SecurityConfig;
import com.sprout.backend.controller.AnalyticsController;
import com.sprout.backend.controller.AuthController;
import com.sprout.backend.controller.HabitEvidenceController;
import com.sprout.backend.controller.HabitEvidenceFileController;
import com.sprout.backend.controller.UserController;
import com.sprout.backend.entity.User;
import com.sprout.backend.repository.UserRepository;
import com.sprout.backend.service.AccountDeletionService;
import com.sprout.backend.service.AnalyticsService;
import com.sprout.backend.service.AuthService;
import com.sprout.backend.service.HabitEvidenceService;
import com.sprout.backend.service.SupabaseAccountAdmin;
import com.sprout.backend.service.UserMapper;
import com.sprout.backend.service.UserService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.context.annotation.Import;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpHeaders;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest({AuthController.class, UserController.class, AnalyticsController.class,
        HabitEvidenceController.class, HabitEvidenceFileController.class})
@Import({SecurityConfig.class, JwtAuthenticationFilter.class, JwtService.class, ApiRateLimits.class,
        UserDetailsServiceImpl.class, AuthService.class})
class SupabaseSignInTest {

    private static final String WEBSITE_ORIGIN = "https://ascend.example";
    private static final String EXTENSION_ORIGIN = "chrome-extension://" + "a".repeat(32);

    @Autowired private MockMvc mvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JwtService jwtService;
    @MockitoBean private JwtDecoder decoder;
    @MockitoBean private UserRepository users;
    @MockitoBean private UserService userService;
    @MockitoBean private AccountDeletionService accountDeletion;
    @MockitoBean private SupabaseAccountAdmin accountAdmin;
    @MockitoBean private TokenRevocationStore revocations;
    @MockitoBean private AnalyticsService analytics;
    @MockitoBean private HabitEvidenceService habitEvidence;

    @DynamicPropertySource
    static void signingKey(DynamicPropertyRegistry properties) {
        properties.add("sprout.jwt.secret", UUID.randomUUID()::toString);
        properties.add("sprout.cors.allowed-origin", () -> WEBSITE_ORIGIN + ", " + EXTENSION_ORIGIN);
    }

    @Test
    void pausesNewHabitPhotosWhileExistingPhotosAndStatsRemainAccessible() throws Exception {
        User user = User.builder().id(80L).username("habit-user").email("habit@example.test").build();
        when(users.findById(user.getId())).thenReturn(Optional.of(user));
        String authorization = "Bearer " + jwtService.generateToken(new UserPrincipal(user));

        mvc.perform(multipart("/api/habits/5/logs/images")
                        .file(new MockMultipartFile("file", "example.png", "image/png", new byte[] {1}))
                        .header(HttpHeaders.AUTHORIZATION, authorization))
                .andExpect(status().isForbidden());
        verifyNoInteractions(habitEvidence);

        when(habitEvidence.loadPhotoFile(any(UserPrincipal.class), eq(9L)))
                .thenReturn(new HabitEvidenceService.ImageFile(new ByteArrayResource(new byte[] {1}),
                        "image/png", "example.png"));
        mvc.perform(get("/api/habits/evidence/images/9/file").header(HttpHeaders.AUTHORIZATION, authorization))
                .andExpect(status().isOk());
        mvc.perform(delete("/api/habits/5/logs/images/9").header(HttpHeaders.AUTHORIZATION, authorization))
                .andExpect(status().isNoContent());
        mvc.perform(post("/api/habits/5/logs/stats").header(HttpHeaders.AUTHORIZATION, authorization)
                        .contentType("application/json").content("{\"label\":\"distance\",\"value\":1}"))
                .andExpect(status().isCreated());
    }

    @Test
    void googleSignInPreflightAllowsOnlyConfiguredOrigins() throws Exception {
        for (String origin : List.of(WEBSITE_ORIGIN, EXTENSION_ORIGIN)) {
            mvc.perform(options("/api/auth/register-oauth")
                            .header(HttpHeaders.ORIGIN, origin)
                            .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "POST")
                            .header(HttpHeaders.ACCESS_CONTROL_REQUEST_HEADERS, "authorization"))
                    .andExpect(status().isOk())
                    .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, origin));
        }

        mvc.perform(options("/api/auth/register-oauth")
                        .header(HttpHeaders.ORIGIN, "chrome-extension://" + "b".repeat(32))
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "POST"))
                .andExpect(status().isForbidden())
                .andExpect(header().doesNotExist(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN));
    }

    @Test
    void signInAliasesShareAnIpLimitAndThrottlingKeepsCorsHeaders() throws Exception {
        when(decoder.decode("over-limit")).thenThrow(new JwtException("Invalid token"));
        for (int i = 0; i < 12; i++) {
            String route = i % 2 == 0 ? "/api/auth/register-oauth" : "/api/auth/supabase";
            mvc.perform(post(route)
                            .header(HttpHeaders.AUTHORIZATION, "Bearer over-limit")
                            .with(request -> {
                                request.setRemoteAddr("192.0.2.10");
                                return request;
                            }))
                    .andExpect(status().isUnauthorized());
        }

        mvc.perform(post("/api/auth/supabase")
                        .header(HttpHeaders.ORIGIN, EXTENSION_ORIGIN)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer over-limit")
                        .with(request -> {
                            request.setRemoteAddr("192.0.2.10");
                            return request;
                        }))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists(HttpHeaders.RETRY_AFTER))
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, EXTENSION_ORIGIN));
        verify(decoder, times(12)).decode("over-limit");
    }

    @Test
    void analyticsLimitIsSharedBySessionsButLeavesOtherAccountsAndProfileUsable() throws Exception {
        User first = User.builder().id(71L).username("first").email("first@example.test").build();
        User second = User.builder().id(72L).username("second").email("second@example.test").build();
        when(users.findById(71L)).thenReturn(Optional.of(first));
        when(users.findById(72L)).thenReturn(Optional.of(second));
        when(userService.getCurrentUser(any(UserPrincipal.class))).thenReturn(UserMapper.toResponse(first));

        String website = jwtService.generateToken(new UserPrincipal(first));
        String extension = jwtService.generateToken(new UserPrincipal(first));
        for (int i = 0; i < 12; i++) {
            mvc.perform(get("/api/analytics")
                            .header(HttpHeaders.ORIGIN, i % 2 == 0 ? WEBSITE_ORIGIN : EXTENSION_ORIGIN)
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + (i % 2 == 0 ? website : extension)))
                    .andExpect(status().isOk());
        }

        mvc.perform(get("/api/analytics").header(HttpHeaders.AUTHORIZATION, "Bearer " + extension))
                .andExpect(status().isTooManyRequests());
        mvc.perform(get("/api/analytics")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + jwtService.generateToken(new UserPrincipal(second))))
                .andExpect(status().isOk());
        mvc.perform(get("/api/users/me").header(HttpHeaders.AUTHORIZATION, "Bearer " + website))
                .andExpect(status().isOk());
        mvc.perform(post("/api/auth/logout").header(HttpHeaders.AUTHORIZATION, "Bearer " + website))
                .andExpect(status().isNoContent());
    }

    @Test
    void exchangesSupabaseTokenForAscendTokenThatCanReadProfile() throws Exception {
        User user = User.builder().id(42L).username("example").email("example@example.test").build();
        when(users.lockByEmail(user.getEmail())).thenReturn(Optional.of(user));
        when(users.findById(user.getId())).thenReturn(Optional.of(user));
        when(userService.getCurrentUser(any(UserPrincipal.class))).thenAnswer(invocation ->
                UserMapper.toResponse(invocation.<UserPrincipal>getArgument(0).getUser()));
        when(decoder.decode("supabase-session")).thenReturn(Jwt.withTokenValue("supabase-session")
                .header("alg", "ES256")
                .subject(UUID.randomUUID().toString())
                .claim("email", user.getEmail())
                .claim("amr", List.of(Map.of("method", "oauth")))
                .claim("app_metadata", Map.of("provider", "email", "providers", List.of("email", "google")))
                .build());

        String response = mvc.perform(post("/api/auth/register-oauth")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer supabase-session"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.id").value(42))
                .andReturn().getResponse().getContentAsString();
        String token = objectMapper.readTree(response).get("token").asText();

        // An existing session belongs to the same account even if its username changes.
        user.setUsername("renamed");
        mvc.perform(get("/api/users/me").header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(42))
                .andExpect(jsonPath("$.username").value("renamed"));
        mvc.perform(get("/api/users/me")).andExpect(status().isUnauthorized());

        when(users.findById(42L)).thenReturn(Optional.empty());
        mvc.perform(get("/api/users/me").header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void logoutRevokesOnlyTheAscendTokenPresentedByThatSession() throws Exception {
        User user = User.builder().id(42L).username("example").email("example@example.test").build();
        when(users.lockByEmail(user.getEmail())).thenReturn(Optional.of(user));
        when(users.findById(user.getId())).thenReturn(Optional.of(user));
        when(userService.getCurrentUser(any(UserPrincipal.class))).thenReturn(UserMapper.toResponse(user));
        when(decoder.decode("google-session")).thenReturn(Jwt.withTokenValue("google-session")
                .header("alg", "ES256")
                .subject(UUID.randomUUID().toString())
                .claim("email", user.getEmail())
                .claim("amr", List.of(Map.of("method", "oauth")))
                .claim("app_metadata", Map.of("provider", "google"))
                .build());

        Set<UUID> revokedIds = ConcurrentHashMap.newKeySet();
        when(revocations.isRevoked(any(UUID.class))).thenAnswer(call -> revokedIds.contains(call.getArgument(0)));
        doAnswer(call -> {
            revokedIds.add(call.<JwtService.VerifiedToken>getArgument(0).id());
            return null;
        }).when(revocations).revoke(any(JwtService.VerifiedToken.class));

        String websiteToken = exchangeGoogleSession();
        String extensionToken = exchangeGoogleSession();
        assertThat(websiteToken).isNotEqualTo(extensionToken);

        mvc.perform(post("/api/auth/logout").header(HttpHeaders.AUTHORIZATION, "Bearer google-session"))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/logout").header(HttpHeaders.AUTHORIZATION, "Bearer " + websiteToken))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/users/me").header(HttpHeaders.AUTHORIZATION, "Bearer " + websiteToken))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/logout").header(HttpHeaders.AUTHORIZATION, "Bearer " + websiteToken))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/api/users/me").header(HttpHeaders.AUTHORIZATION, "Bearer " + extensionToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(42));
        assertThat(revokedIds).hasSize(1);

        mvc.perform(get("/api/users/me").header(HttpHeaders.AUTHORIZATION, "Bearer " + exchangeGoogleSession()))
                .andExpect(status().isOk());
    }

    private String exchangeGoogleSession() throws Exception {
        String response = mvc.perform(post("/api/auth/register-oauth")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer google-session"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(response).get("token").asText();
    }

    @Test
    void rejectsMissingAndInvalidSupabaseTokens() throws Exception {
        when(decoder.decode("invalid")).thenThrow(new JwtException("Invalid token"));

        mvc.perform(post("/api/auth/register-oauth")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/register-oauth").header(HttpHeaders.AUTHORIZATION, "Bearer invalid"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void refusesEmailSignInEvenWithALinkedGoogleIdentity() throws Exception {
        when(decoder.decode("email-session")).thenReturn(Jwt.withTokenValue("email-session")
                .header("alg", "ES256")
                .claim("email", "example@example.test")
                .claim("amr", List.of(Map.of("method", "password")))
                .claim("app_metadata", Map.of("provider", "google", "providers", List.of("google", "email")))
                .build());

        for (String route : List.of("/api/auth/register-oauth", "/api/auth/supabase")) {
            mvc.perform(post(route).header(HttpHeaders.AUTHORIZATION, "Bearer email-session"))
                    .andExpect(status().isForbidden());
        }
        mvc.perform(get("/api/users/me").header(HttpHeaders.AUTHORIZATION, "Bearer email-session"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void refusesOtherOAuthProviders() throws Exception {
        when(decoder.decode("other-oauth")).thenReturn(Jwt.withTokenValue("other-oauth")
                .header("alg", "ES256")
                .claim("email", "example@example.test")
                .claim("amr", List.of(Map.of("method", "oauth")))
                .claim("app_metadata", Map.of("provider", "google", "providers", List.of("google", "github")))
                .build());

        mvc.perform(post("/api/auth/register-oauth").header(HttpHeaders.AUTHORIZATION, "Bearer other-oauth"))
                .andExpect(status().isForbidden());
    }

    @Test
    void passwordEndpointsAreUnavailable() throws Exception {
        mvc.perform(post("/api/auth/login")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/register")).andExpect(status().isUnauthorized());
    }

    @Test
    void springGoogleLoginRoutesNoLongerRedirect() throws Exception {
        mvc.perform(get("/oauth2/authorization/google")).andExpect(status().isUnauthorized());
        mvc.perform(get("/login/oauth2/code/google")).andExpect(status().isUnauthorized());
    }

    @Test
    void refusesBlankAndShortSigningKeys() {
        assertThatThrownBy(() -> new JwtService(" ".repeat(32), 3600000))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new JwtService("too-short", 3600000))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
