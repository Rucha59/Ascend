package com.sprout.backend.service;

import com.sprout.backend.entity.Habit;
import com.sprout.backend.entity.HabitLog;
import com.sprout.backend.entity.HabitScheduleType;
import com.sprout.backend.entity.HabitStatus;
import com.sprout.backend.entity.User;
import com.sprout.backend.repository.HabitLogRepository;
import com.sprout.backend.repository.HabitRepository;
import com.sprout.backend.repository.JournalEntryRepository;
import com.sprout.backend.security.UserPrincipal;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class AnalyticsServiceTest {
    private final HabitLogRepository logs = mock(HabitLogRepository.class);
    private final HabitRepository habits = mock(HabitRepository.class);
    private final JournalEntryRepository journals = mock(JournalEntryRepository.class);
    private final AnalyticsService analytics = new AnalyticsService(logs, habits, journals, mock(ProjectService.class));
    private final LocalDate today = LocalDate.now();
    private final UserPrincipal principal = new UserPrincipal(User.builder().id(1L).build());

    @Test
    void countsUnloggedScheduledHabitsAndUsesTheSameDenominatorAcrossCharts() {
        var created = today.atStartOfDay(ZoneId.systemDefault()).toInstant();
        var daily = Habit.builder().id(1L).createdAt(created).build();
        var scheduledToday = Habit.builder().id(2L).createdAt(created)
                .scheduleType(HabitScheduleType.SPECIFIC_DAYS).scheduledDays(Set.of(today.getDayOfWeek())).build();
        var scheduledTomorrow = Habit.builder().id(3L).createdAt(created)
                .scheduleType(HabitScheduleType.SPECIFIC_DAYS).scheduledDays(Set.of(today.plusDays(1).getDayOfWeek())).build();
        when(habits.findByUserIdAndActiveTrueOrderByCreatedAtAsc(1L))
                .thenReturn(List.of(daily, scheduledToday, scheduledTomorrow));
        when(logs.findByUserIdBetween(1L, today.minusDays(364), today)).thenReturn(List.of(
                HabitLog.builder().habit(daily).logDate(today).status(HabitStatus.COMPLETED).build()
        ));
        when(journals.findFilledDatesThrough(1L, today)).thenReturn(List.of(today, today.minusDays(40)));

        var result = analytics.getAnalytics(principal);

        assertThat(result.allTimeCompletionPct()).isEqualTo(50);
        assertThat(result.last7DaysCompletionPct()).isEqualTo(50);
        assertThat(result.last30DaysCompletionPct()).isEqualTo(50);
        assertThat(result.streaks().totalCompletedDays()).isZero();
        assertThat(result.heatmap().get(364).totalHabits()).isEqualTo(2);
        assertThat(result.last7Days().get(6).completionPct()).isEqualTo(50);
        assertThat(result.habitBreakdown()).hasSize(2)
                .allSatisfy(habit -> assertThat(habit.totalDays()).isEqualTo(1));
        assertThat(result.journalEntriesLast30Days()).isEqualTo(1);
        assertThat(result.journalEntriesAllTime()).isEqualTo(2);
    }

    @Test
    void distinguishesNoHabitDataFromZeroCompletion() {
        var result = analytics.getAnalytics(principal);

        assertThat(result.last7DaysCompletionPct()).isNull();
        assertThat(result.last7Days().get(6).completionPct()).isNull();
        assertThat(result.heatmap().get(364).completionPct()).isEqualTo(-1);
    }
}
