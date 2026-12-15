package com.sprout.backend.dto.request;

import java.util.UUID;

public record RegisterOAuthRequest(
        UUID supabaseUserId,
        String email,
        String name,
        String username
) {}
