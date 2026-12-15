package com.sprout.backend.service;

import com.sprout.backend.exception.ApiException;
import com.sprout.backend.repository.TodoRepository;
import com.sprout.backend.repository.UserRepository;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.io.IOException;
import java.nio.file.FileVisitResult;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.SimpleFileVisitor;
import java.nio.file.attribute.BasicFileAttributes;

@Service
@RequiredArgsConstructor
@Slf4j
public class AccountDeletionService {

    private final UserRepository users;
    private final TodoRepository todos;
    private final EntityManager entityManager;
    private final TransactionTemplate transactions;
    private final JournalImageStorage journalStorage;
    private final SupabaseAccountAdmin accountAdmin;

    @Value("${sprout.uploads.dir:./uploads}")
    private String uploadsDir;

    public void deleteAccount(Long userId) {
        if (!accountAdmin.isConfigured()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Account deletion is temporarily unavailable.");
        }

        // Commit this first so the user's other sessions cannot act during cleanup or after a partial failure.
        transactions.executeWithoutResult(status -> users.lockById(userId).ifPresent(user -> {
            if (user.getSupabaseUserId() == null) {
                throw new ApiException(HttpStatus.CONFLICT, "Sign out and sign in with Google before deleting your account.");
            }
            if (!user.isDeletionPending()) {
                accountAdmin.userExists(user.getSupabaseUserId());
                users.markDeletionPending(userId);
            }
        }));

        finishDeletion(userId);
    }

    // A restart or a failed remote request must not lose the pending deletion.
    @Scheduled(fixedDelay = 60_000, initialDelay = 60_000)
    public void retryPendingDeletions() {
        if (!accountAdmin.isConfigured()) return;
        for (Long userId : users.findPendingDeletionIds()) {
            try {
                finishDeletion(userId);
            } catch (RuntimeException ex) {
                log.warn("An account deletion is still pending ({}).", ex.getClass().getSimpleName());
            }
        }
    }

    private void finishDeletion(Long userId) {
        transactions.executeWithoutResult(status -> users.lockById(userId).ifPresent(user -> {
            if (!user.isDeletionPending()) return;

            deleteRows("DELETE FROM HabitEvidencePhoto p WHERE p.habitLog.user.id = :uid", userId);
            deleteRows("DELETE FROM HabitEvidenceStat s WHERE s.habitLog.user.id = :uid", userId);
            deleteRows("DELETE FROM HabitLog l WHERE l.user.id = :uid", userId);
            deleteRows("DELETE FROM Habit h WHERE h.user.id = :uid", userId);
            deleteRows("DELETE FROM JournalImage i WHERE i.journalEntry.user.id = :uid", userId);
            deleteRows("DELETE FROM JournalEntry j WHERE j.user.id = :uid", userId);
            deleteRows("DELETE FROM ChecklistItem c WHERE c.milestone.project.user.id = :uid", userId);
            deleteRows("DELETE FROM Milestone m WHERE m.project.user.id = :uid", userId);
            deleteRows("DELETE FROM Project p WHERE p.user.id = :uid", userId);
            todos.deleteAll(todos.findByUserId(userId));
            if (Boolean.TRUE.equals(entityManager.createNativeQuery(
                    "SELECT to_regclass('public.google_calendar_connections') IS NOT NULL").getSingleResult())) {
                entityManager.createNativeQuery("DELETE FROM public.google_calendar_connections WHERE user_id = :uid")
                        .setParameter("uid", userId).executeUpdate();
            }
            entityManager.flush();
            users.delete(user);
            users.flush();

            deleteLocalImages("habit-evidence", userId);
            deleteLocalImages("journal", userId);
            journalStorage.deleteAccountImages(userId, accountAdmin.storage());
            accountAdmin.deleteUser(user.getSupabaseUserId());
        }));
    }

    private void deleteRows(String query, Long userId) {
        entityManager.createQuery(query).setParameter("uid", userId).executeUpdate();
    }

    private void deleteLocalImages(String area, Long userId) {
        Path parent = Path.of(uploadsDir, area);
        Path directory = parent.resolve(userId.toString());
        try {
            if (Files.isSymbolicLink(parent)) throw new IOException("Unexpected upload directory link");
            if (Files.notExists(directory, LinkOption.NOFOLLOW_LINKS)) return;
            Files.walkFileTree(directory, new SimpleFileVisitor<>() {
                @Override
                public FileVisitResult visitFile(Path file, BasicFileAttributes attrs) throws IOException {
                    Files.deleteIfExists(file);
                    return FileVisitResult.CONTINUE;
                }

                @Override
                public FileVisitResult postVisitDirectory(Path dir, IOException failure) throws IOException {
                    if (failure != null) throw failure;
                    Files.deleteIfExists(dir);
                    return FileVisitResult.CONTINUE;
                }
            });
        } catch (IOException ex) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Could not finish removing account photos.");
        }
    }
}
