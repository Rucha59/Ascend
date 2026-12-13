package com.sprout.backend.service;

import com.sprout.backend.dto.request.ResetChallengeRequest;
import com.sprout.backend.dto.request.UpdateProfileRequest;
import com.sprout.backend.dto.response.UserResponse;
import com.sprout.backend.entity.User;
import com.sprout.backend.exception.ApiException;
import com.sprout.backend.repository.TodoRepository;
import com.sprout.backend.repository.UserRepository;
import com.sprout.backend.security.UserPrincipal;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;

@Service
@RequiredArgsConstructor
public class UserService {

    private final UserRepository userRepository;
    private final TodoRepository todoRepository;
    private final JournalService journalService;

    @PersistenceContext
    private EntityManager entityManager;

    public UserResponse getCurrentUser(UserPrincipal principal) {
        User user = userRepository.findById(principal.getId())
                .orElse(principal.getUser());
        return UserMapper.toResponse(user);
    }

    public UserResponse updateProfile(UserPrincipal principal, UpdateProfileRequest req) {
        User user = userRepository.findById(principal.getId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found"));

        if (req.name() != null && !req.name().isBlank()) user.setName(req.name());
        if (req.bio() != null) user.setBio(req.bio());
        if (req.timezone() != null && !req.timezone().isBlank()) user.setTimezone(req.timezone());
        if (req.challengeDays() != null && req.challengeDays() > 0 && req.challengeDays() <= 365) {
            user.setChallengeDays(req.challengeDays());
        }
        if (req.challengeStartDate() != null) {
            user.setChallengeStartDate(req.challengeStartDate());
        }

        return UserMapper.toResponse(userRepository.save(user));
    }

    public UserResponse resetChallenge(UserPrincipal principal, ResetChallengeRequest req) {
        User user = userRepository.findById(principal.getId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found"));

        user.setChallengeStartDate(LocalDate.now());

        if (req != null && req.challengeDays() != null && req.challengeDays() > 0 && req.challengeDays() <= 365) {
            user.setChallengeDays(req.challengeDays());
        }

        String mode = req != null && req.mode() != null ? req.mode() : "keep";
        if ("fresh".equalsIgnoreCase(mode)) {
            user.setCurrentStreak(0);
            user.setLongestStreak(0);
        }

        return UserMapper.toResponse(userRepository.save(user));
    }

    @Transactional
    public void deleteAccount(UserPrincipal principal) {
        Long userId = principal.getId();
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found"));

        // Delete child entities in dependency order to avoid FK violations
        entityManager.createQuery("DELETE FROM HabitEvidencePhoto p WHERE p.habitLog.id IN (SELECT l.id FROM HabitLog l WHERE l.user.id = :uid)")
                .setParameter("uid", userId).executeUpdate();
        entityManager.createQuery("DELETE FROM HabitEvidenceStat s WHERE s.habitLog.id IN (SELECT l.id FROM HabitLog l WHERE l.user.id = :uid)")
                .setParameter("uid", userId).executeUpdate();
        entityManager.createQuery("DELETE FROM HabitLog l WHERE l.user.id = :uid")
                .setParameter("uid", userId).executeUpdate();
        entityManager.createQuery("DELETE FROM Habit h WHERE h.user.id = :uid")
                .setParameter("uid", userId).executeUpdate();

        List<String> journalImages = entityManager.createQuery(
                        "SELECT i.storedFileName FROM JournalImage i WHERE i.journalEntry.user.id = :uid", String.class)
                .setParameter("uid", userId).getResultList();
        entityManager.createQuery("DELETE FROM JournalImage i WHERE i.journalEntry.id IN (SELECT j.id FROM JournalEntry j WHERE j.user.id = :uid)")
                .setParameter("uid", userId).executeUpdate();
        entityManager.createQuery("DELETE FROM JournalEntry j WHERE j.user.id = :uid")
                .setParameter("uid", userId).executeUpdate();

        entityManager.createQuery("DELETE FROM ChecklistItem c WHERE c.milestone.id IN (SELECT m.id FROM Milestone m WHERE m.project.user.id = :uid)")
                .setParameter("uid", userId).executeUpdate();
        entityManager.createQuery("DELETE FROM Milestone m WHERE m.project.id IN (SELECT p.id FROM Project p WHERE p.user.id = :uid)")
                .setParameter("uid", userId).executeUpdate();
        entityManager.createQuery("DELETE FROM Project p WHERE p.user.id = :uid")
                .setParameter("uid", userId).executeUpdate();

        todoRepository.deleteAll(todoRepository.findByUserId(userId));

        entityManager.flush();
        userRepository.delete(user);
        userRepository.flush();
        journalService.deleteStoredImages(userId, journalImages);
    }
}
