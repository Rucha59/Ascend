package com.sprout.backend.service;

import com.sprout.backend.dto.response.*;
import com.sprout.backend.entity.Habit;
import com.sprout.backend.entity.HabitLog;
import com.sprout.backend.entity.HabitScheduleType;
import com.sprout.backend.entity.HabitStatus;
import com.sprout.backend.entity.User;
import com.sprout.backend.repository.*;
import com.sprout.backend.security.UserPrincipal;
import com.sprout.backend.util.ChallengeDayCalculator;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.TextStyle;
import java.util.*;

/**
 * All analytics are computed on the fly from existing tables — nothing is pre-aggregated.
 * This is fine at the scale of one user's data (a year of daily habits is ~365 × n_habits rows).
 * If it ever becomes slow, the heatmap query is the one to materialise first.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AnalyticsService {

    private final HabitLogRepository habitLogRepository;
    private final HabitRepository habitRepository;
    private final JournalEntryRepository journalEntryRepository;
    private final ProjectService projectService;

    @Value("${sprout.challenge.total-days:75}")
    private int totalChallengeDays;

    public AnalyticsResponse getAnalytics(UserPrincipal principal) {
        User user = principal.getUser();
        Long userId = user.getId();
        LocalDate today = LocalDate.now();
        LocalDate heatmapStart = today.minusDays(364); // 365 days ending today

        List<Habit> activeHabits = habitRepository.findByUserIdAndActiveTrueOrderByCreatedAtAsc(userId);
        List<HabitLog> logs = habitLogRepository.findByUserIdBetween(userId, heatmapStart, today);
        Set<LocalDate> journalDates = new HashSet<>(journalEntryRepository.findFilledDatesThrough(userId, today));

        Map<LocalDate, Map<Long, Boolean>> activity = new HashMap<>();
        Map<Long, Habit> habitsById = new HashMap<>();
        ZoneId zone = ZoneId.systemDefault();
        for (Habit habit : activeHabits) {
            habitsById.put(habit.getId(), habit);
            LocalDate created = habit.getCreatedAt().atZone(zone).toLocalDate();
            LocalDate firstDay = created.isAfter(heatmapStart) ? created : heatmapStart;
            for (LocalDate date = firstDay; !date.isAfter(today); date = date.plusDays(1)) {
                if (habit.getScheduleType() == HabitScheduleType.EVERY_DAY
                        || habit.getScheduledDays().contains(date.getDayOfWeek())) {
                    activity.computeIfAbsent(date, ignored -> new HashMap<>()).put(habit.getId(), false);
                }
            }
        }
        // Keep actual records, including archived habits and dates outside today's schedule.
        for (HabitLog log : logs) {
            Habit habit = log.getHabit();
            habitsById.putIfAbsent(habit.getId(), habit);
            activity.computeIfAbsent(log.getLogDate(), ignored -> new HashMap<>())
                    .put(habit.getId(), log.getStatus() == HabitStatus.COMPLETED);
        }

        List<HeatmapDayResponse> heatmap = new ArrayList<>();
        Set<LocalDate> completedDates = new TreeSet<>();
        Map<Long, CompletionCount> habitCounts = new HashMap<>();
        for (LocalDate date = heatmapStart; !date.isAfter(today); date = date.plusDays(1)) {
            Map<Long, Boolean> day = activity.getOrDefault(date, Map.of());
            int completed = 0;
            for (var entry : day.entrySet()) {
                boolean done = entry.getValue();
                habitCounts.computeIfAbsent(entry.getKey(), ignored -> new CompletionCount()).add(done);
                if (done) completed++;
            }
            int total = day.size();
            Integer pct = completionPct(completed, total);
            heatmap.add(new HeatmapDayResponse(date, completed, total, pct == null ? -1 : pct, journalDates.contains(date)));
            if (total > 0 && completed == total) completedDates.add(date);
        }

        StreakResult streaks = computeStreaks(completedDates, today);
        List<HeatmapDayResponse> week = heatmap.subList(heatmap.size() - 7, heatmap.size());
        List<HeatmapDayResponse> month = heatmap.subList(heatmap.size() - 30, heatmap.size());

        List<HabitBreakdownResponse> breakdown = habitCounts.entrySet().stream()
                .map(entry -> {
                    Habit habit = habitsById.get(entry.getKey());
                    CompletionCount count = entry.getValue();
                    return new HabitBreakdownResponse(habit.getId(), habit.getTitle(), habit.getColor(),
                            count.completed, count.total, completionPct(count.completed, count.total));
                })
                .sorted(Comparator.comparingLong(HabitBreakdownResponse::completedDays).reversed()
                        .thenComparingLong(HabitBreakdownResponse::habitId))
                .toList();

        long journalLast30 = month.stream().filter(HeatmapDayResponse::hasJournalEntry).count();

        // ── Challenge day ─────────────────────────────────────────────────
        int challengeDay = ChallengeDayCalculator.dayNumberFor(user.getChallengeStartDate(), today);
        int effectiveTotalDays = user.getChallengeDays() != null && user.getChallengeDays() > 0 ? user.getChallengeDays() : totalChallengeDays;

        StreakResponse streakResp = new StreakResponse(
                streaks.current(), streaks.longest(), completedDates.size(), challengeDay, effectiveTotalDays);

        return new AnalyticsResponse(
                streakResp, completionPct(heatmap), completionPct(week), completionPct(month),
                journalLast30, journalDates.size(),
                heatmap, buildDailyBars(week, true), buildDailyBars(month, false), breakdown,
                projectService.listProjects(principal));
    }

    // ── Private helpers ───────────────────────────────────────────────────

    private record StreakResult(int current, int longest) {}

    private StreakResult computeStreaks(Set<LocalDate> completedDates, LocalDate today) {
        if (completedDates.isEmpty()) return new StreakResult(0, 0);

        // Current streak: count backwards from today (include today if completed)
        int current = 0;
        LocalDate check = today;
        while (completedDates.contains(check)) {
            current++;
            check = check.minusDays(1);
        }
        // If today isn't complete, check if yesterday starts the streak
        if (current == 0) {
            check = today.minusDays(1);
            while (completedDates.contains(check)) {
                current++;
                check = check.minusDays(1);
            }
        }

        // Longest streak: scan through sorted dates
        List<LocalDate> sorted = new ArrayList<>(completedDates);
        int longest = 0, run = 0;
        LocalDate prev = null;
        for (LocalDate d : sorted) {
            if (prev != null && d.equals(prev.plusDays(1))) {
                run++;
            } else {
                run = 1;
            }
            if (run > longest) longest = run;
            prev = d;
        }

        return new StreakResult(current, Math.max(current, longest));
    }

    private static final class CompletionCount {
        private int completed;
        private int total;

        void add(boolean done) {
            total++;
            if (done) completed++;
        }
    }

    private List<WeeklyBarResponse> buildDailyBars(List<HeatmapDayResponse> days, boolean shortLabel) {
        return days.stream().map(day -> {
            LocalDate date = day.date();
            String label = shortLabel
                    ? date.getDayOfWeek().getDisplayName(TextStyle.SHORT, Locale.ENGLISH)
                    : date.getMonthValue() + "/" + date.getDayOfMonth();
            return new WeeklyBarResponse(label, day.completedHabits(), day.totalHabits(),
                    day.totalHabits() == 0 ? null : day.completionPct(), day.hasJournalEntry());
        }).toList();
    }

    private Integer completionPct(List<HeatmapDayResponse> days) {
        long completed = days.stream().mapToLong(HeatmapDayResponse::completedHabits).sum();
        long total = days.stream().mapToLong(HeatmapDayResponse::totalHabits).sum();
        return completionPct(completed, total);
    }

    private Integer completionPct(long completed, long total) {
        if (total == 0) return null;
        if (completed == total) return 100;
        return Math.min(99, (int) Math.round(completed * 100.0 / total));
    }
}
