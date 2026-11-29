package com.sprout.backend.dto.request;

import jakarta.validation.constraints.NotNull;

public record MoveChecklistItemRequest(
        @NotNull(message = "toMilestoneId is required")
        Long toMilestoneId,
        Integer position
) {}
