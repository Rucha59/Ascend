package com.sprout.backend.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.DynamicUpdate;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@DynamicUpdate
@Table(name = "users", uniqueConstraints = {
        @UniqueConstraint(columnNames = "email"),
        @UniqueConstraint(columnNames = "username")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String name;

    @Column(nullable = false, unique = true)
    private String username;

    @Column(nullable = false, unique = true)
    private String email;

    @Column(name = "supabase_user_id", unique = true)
    private UUID supabaseUserId;

    @Column(name = "deletion_pending", nullable = false, updatable = false, columnDefinition = "boolean default false")
    private boolean deletionPending;

    /** BCrypt hash — never the raw password. */
    @Column(nullable = false)
    private String password;

    @Column(length = 500)
    private String bio;

    @Builder.Default
    @Column(nullable = false)
    private String timezone = "UTC";

    private LocalDate challengeStartDate;

    @Builder.Default
    @Column(name = "challenge_days")
    private Integer challengeDays = 75;

    @Builder.Default
    @Column(nullable = false)
    private Integer currentStreak = 0;

    @Builder.Default
    @Column(nullable = false)
    private Integer longestStreak = 0;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    @Column(nullable = false)
    private Instant updatedAt;

    public Integer getChallengeDays() {
        return challengeDays != null && challengeDays > 0 ? challengeDays : 75;
    }

    @PrePersist
    protected void onCreate() {
        Instant now = Instant.now();
        createdAt = now;
        updatedAt = now;
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = Instant.now();
    }
}
