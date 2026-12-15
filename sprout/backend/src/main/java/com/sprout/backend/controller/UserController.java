package com.sprout.backend.controller;

import com.sprout.backend.dto.request.ResetChallengeRequest;
import com.sprout.backend.dto.request.UpdateProfileRequest;
import com.sprout.backend.dto.response.UserResponse;
import com.sprout.backend.security.UserPrincipal;
import com.sprout.backend.service.AccountDeletionService;
import com.sprout.backend.service.UserService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/users")
@RequiredArgsConstructor
public class UserController {

    private final UserService userService;
    private final AccountDeletionService accountDeletionService;

    @GetMapping("/me")
    public ResponseEntity<UserResponse> me(@AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(userService.getCurrentUser(principal));
    }

    @PatchMapping("/me")
    public ResponseEntity<UserResponse> updateMe(@AuthenticationPrincipal UserPrincipal principal,
                                                  @Valid @RequestBody UpdateProfileRequest request) {
        return ResponseEntity.ok(userService.updateProfile(principal, request));
    }

    @PostMapping("/me/reset-challenge")
    public ResponseEntity<UserResponse> resetChallenge(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestBody(required = false) ResetChallengeRequest request) {
        return ResponseEntity.ok(userService.resetChallenge(principal, request));
    }

    @DeleteMapping("/me")
    public ResponseEntity<Void> deleteMe(@AuthenticationPrincipal UserPrincipal principal) {
        accountDeletionService.deleteAccount(principal.getId());
        return ResponseEntity.noContent().build();
    }
}
