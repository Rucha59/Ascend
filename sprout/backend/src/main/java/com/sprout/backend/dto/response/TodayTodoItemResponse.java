package com.sprout.backend.dto.response;

import java.time.LocalDate;
import java.util.List;

/**
 * One row in the merged "today" view.
 * source = "TASK"      — user's own to-do (taskId set, completable)
 * source = "MILESTONE" — project milestone due today (milestoneId set, not completable from here)
 * source = "CHECKLIST" — individual checklist item whose milestone is due today (itemId set, toggleable)
 */
public record TodayTodoItemResponse(
        String source,
        Long taskId,        // TASK
        Long milestoneId,   // MILESTONE, CHECKLIST
        Long itemId,        // CHECKLIST only
        Long projectId,     // MILESTONE, CHECKLIST — needed for the toggle endpoint
        String title,
        String priority,    // TASK only
        List<String> tags,  // TASK only
        boolean completed,
        String notes,       // task notes or milestone context
        String projectName, // MILESTONE / CHECKLIST — shown as context label
        LocalDate dueDate   // TASK / MILESTONE
) {}
