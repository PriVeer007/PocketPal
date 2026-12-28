import { router } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import {
  AppScaffold,
  AppText,
  CategoryMark,
  DailySpendTrendChart,
  ProgressBar,
  Screen,
  SectionTitle,
  SpotlightTarget,
  StreakCard,
  Surface,
  ui,
  usePalette,
  useThemeMode,
} from '@/components/app-ui';
import {
  allowanceProgress,
  calculateBudgetSummary,
  calculateCycleLedgerTotals,
  calculateDailyAverageMinor,
  elapsedCycleDays,
  calculateNoCycleSummary,
  buildActivityRecords,
  categoryColor,
  calendarWeeklySpendTrend,
  cycleStart,
  dailySpendTrend,
  formatMoney,
  getBudgetModeState,
  monthlySpendTrend,
  nextCycleStart,
  sumExpenses,
  weeklySpendTrend,
} from '@/finance.mjs';
import type { ActivityRecord } from '@/finance.mjs';
import { useFinance } from '@/store';
import { Spacing } from '@/constants/theme';
import { MoneyBurst, Motion, MotionEntrance, TactileHeroGlow } from '@/components/motion';
import { triggerHaptic } from '@/fx/haptics-manager';
import { ProfileAvatar } from '@/components/profile-avatar';
import {
  getActiveTutorialStepIndex,
  getTutorialStep,
  subscribeActiveTutorialStep,
} from '@/tutorial-state-machine.mjs';

function formatSignedMoney(minor: number, currency: string) {
  return minor < 0
    ? `−${formatMoney(Math.abs(minor), currency)}`
    : formatMoney(minor, currency);
}

function ActivityRow({ record, currency }: { record: ActivityRecord; currency: string }) {
  const p = usePalette();
  const date = new Date(record.occurredAt);
  const time = date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const isExpense = record.type === 'expense';
  const isIncome = record.type === 'income';
  const isAllocation = record.type === 'savingsAllocation';
  const isPositive = isIncome || record.type === 'savingsWithdrawal' || record.type === 'goalClosure';
  const title =
    isExpense || isIncome
      ? record.title
      : record.type === 'goalClosure'
      ? 'Goal Closed'
      : isAllocation
      ? 'Savings Allocation'
      : 'Savings Withdrawal';
  const incomeSource = record.description === 'Part-time work' ? 'Part-Time Work' : record.description;
  const detail = isExpense
    ? `${record.category} · ${time}`
    : isIncome
    ? `Income${incomeSource ? ` · ${incomeSource}` : ''} · ${time}`
    : `${record.goalName ?? 'Savings goal'} · ${time}`;

  return (
    <View style={[ui.row, { gap: Spacing.twelve }]}>
      {isExpense && record.category ? (
        <CategoryMark category={record.category} size={36} />
      ) : (
        <View style={[styles.activityIcon, { backgroundColor: isPositive ? p.accentSoft : p.backgroundSelected }]}>
          <SymbolView
            name={
              isIncome
                ? { ios: 'arrow.down.left', android: 'south_west', web: 'south_west' }
                : isAllocation
                ? { ios: 'arrow.up.right', android: 'north_east', web: 'north_east' }
                : { ios: 'arrow.uturn.backward', android: 'north_west', web: 'north_west' }
            }
            size={18}
            tintColor={isPositive ? p.accent : isAllocation ? p.warning : p.textSecondary}
          />
        </View>
      )}
      <View style={{ flex: 1, gap: Spacing.two }}>
        <AppText variant="bodyMedium" weight="600" numberOfLines={1}>
          {title}
        </AppText>
        <AppText variant="caption" color={p.textSecondary}>
          {detail}
          {record.reflection ? ` · ${record.reflection.toLowerCase()}` : ''}
        </AppText>
      </View>
      <AppText variant="bodyMedium" weight="600" color={isPositive ? p.accent : isAllocation ? p.warning : p.text} tabular>
        {isExpense || isAllocation ? '−' : '+'}{formatMoney(record.amountMinor, currency)}
      </AppText>
    </View>
  );
}

const CATEGORIES_FOR_DASHBOARD = ['Food', 'Transport', 'Study', 'Social', 'Shopping', 'Other'] as const;

export default function Dashboard() {
  const p = usePalette();
  const { preferences, expenses, incomes, goalRecords, goalTransactions, budgets, zeroSpendDays, tutorialMode } = useFinance();
  const [tutorialStepIndex, setTutorialStepIndex] = useState(getActiveTutorialStepIndex());
  const [now, setNow] = useState(() => new Date());
  const [budgetBreakdownExpanded, setBudgetBreakdownExpanded] = useState(false);
  const [moneyEffect, setMoneyEffect] = useState<'incoming' | 'outgoing' | null>(null);
  const previousRemainingRef = useRef<number | null>(null);
  useEffect(() => subscribeActiveTutorialStep(setTutorialStepIndex), []);
  useEffect(() => {
    const nextDay = new Date();
    nextDay.setHours(24, 0, 0, 0);
    const timeout = setTimeout(() => setNow(new Date()), nextDay.getTime() - Date.now() + 1);
    return () => clearTimeout(timeout);
  }, [now]);
  const mode = useThemeMode();
  const onDark = mode === 'dark';
  const budgetModeState = getBudgetModeState(preferences, now);
  const isNoCycleView = budgetModeState.activeMode === 'no_cycle';
  const scheduledMonthlyDate =
    budgetModeState.scheduledMode === 'monthly_cycle'
      ? budgetModeState.effectiveAt
      : null;

  const { start, next } = useMemo(() => {
    const s = cycleStart(now, preferences.cycleStartDay);
    const n = nextCycleStart(now, preferences.cycleStartDay);
    return { start: s, next: n };
  }, [now, preferences.cycleStartDay]);

  const rollingStart = useMemo(() => {
    const date = new Date(now);
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - 29);
    return date;
  }, [now]);
  const displayStart = isNoCycleView ? rollingStart : start;
  const spent = useMemo(() => sumExpenses(expenses, displayStart, now), [expenses, displayStart, now]);
  const cycleSpent = useMemo(() => sumExpenses(expenses, start, now), [expenses, start, now]);
  const cycleLedger = useMemo(
    () => calculateCycleLedgerTotals({
      cycleStartDate: start,
      cycleEndDate: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1),
      expenses,
      incomes,
      goalTransactions,
    }),
    [start, now, expenses, incomes, goalTransactions]
  );
  const daysLeft = useMemo(
    () => Math.max(1, Math.ceil((next.getTime() - now.getTime()) / 86400000)),
    [next, now]
  );
  const totalCycleDays = useMemo(
    () => Math.max(1, Math.round((next.getTime() - start.getTime()) / 86400000)),
    [next, start]
  );
  const budgetSummary = useMemo(
    () =>
      calculateBudgetSummary({
        allowanceMinor: preferences.allowanceMinor,
        rolloverMinor: preferences.monthlyRolloverMinor,
        incomes,
        cycleStartDate: start,
        cycleThroughDate: now,
        expenseMinor: cycleLedger.expenseMinor,
        savingsActivityMinor: cycleLedger.savingsActivityMinor,
        totalCycleDays,
        daysLeft,
        pacingMode: preferences.pacingMode,
        zeroSpendDays,
      }),
    [preferences.allowanceMinor, preferences.monthlyRolloverMinor, incomes, start, now, cycleLedger, totalCycleDays, daysLeft, preferences.pacingMode, zeroSpendDays]
  );
  const noCycleSummary = useMemo(
    () =>
      calculateNoCycleSummary({
        openingBalanceMinor: preferences.noCycleOpeningBalanceMinor,
        expensesThroughId: preferences.noCycleExpensesThroughId,
        incomesThroughId: preferences.noCycleIncomesThroughId,
        goalTransactionsThroughId: preferences.noCycleGoalTransactionsThroughId,
        expenses,
        incomes,
        goalTransactions,
      }),
    [
      preferences.noCycleOpeningBalanceMinor,
      preferences.noCycleExpensesThroughId,
      preferences.noCycleIncomesThroughId,
      preferences.noCycleGoalTransactionsThroughId,
      expenses,
      incomes,
      goalTransactions,
    ]
  );
  const remaining = isNoCycleView ? noCycleSummary.availableMinor : budgetSummary.availableMinor;
  const cycleProgress = allowanceProgress(cycleSpent, budgetSummary.adjustedCycleBudgetMinor);
  useEffect(() => {
    if (tutorialMode) return;
    const previous = previousRemainingRef.current;
    previousRemainingRef.current = remaining;
    if (previous === null || previous === remaining) return;
    setMoneyEffect(remaining > previous ? 'incoming' : 'outgoing');
    void triggerHaptic('success', preferences.hapticsEnabled);
    const timeout = setTimeout(() => setMoneyEffect(null), 900);
    return () => clearTimeout(timeout);
  }, [remaining, tutorialMode, preferences.hapticsEnabled]);
  const daysElapsed = useMemo(
    () => elapsedCycleDays(start, now),
    [now, start]
  );

  const displayDailyRoom = isNoCycleView ? null : budgetSummary.dailyRoomMinor;
  const showBudgetBreakdown =
    !isNoCycleView &&
    (!tutorialMode || getTutorialStep(tutorialStepIndex).id === 'dashboard-breakdown');

  const dailyPace = calculateDailyAverageMinor(spent, isNoCycleView ? 30 : daysElapsed);

  const [granularity, setGranularity] = useState<'daily' | 'weekly' | 'monthly'>('daily');

  const cycleTrend = useMemo(() => {
    if (granularity === 'weekly') {
      return isNoCycleView
        ? calendarWeeklySpendTrend(expenses, displayStart, now)
        : weeklySpendTrend(expenses, displayStart, now);
    }
    if (granularity === 'monthly') {
      return monthlySpendTrend(expenses, displayStart, now);
    }
    return dailySpendTrend(expenses, displayStart, now);
  }, [expenses, displayStart, now, granularity, isNoCycleView]);

  const recent = useMemo(
    () => buildActivityRecords({ expenses, incomes, goals: goalRecords, goalTransactions }).slice(0, 3),
    [expenses, incomes, goalRecords, goalTransactions]
  );
  const hasBudget = useMemo(() => Object.values(budgets).some((amount) => amount > 0), [budgets]);

  const heroBg = onDark ? '#19221D' : p.accent;
  const heroBorder = onDark ? '#283830' : p.accent;
  const heroFg = onDark ? '#E5ECE7' : '#FFFFFF';
  const heroSub = onDark ? '#8A9990' : '#DDEBE4';

  return (
    <AppScaffold>
      <Screen
        tutorialScrollRoute="/"
        tutorialHeaderTarget="dashboard-mode"
        eyebrow={isNoCycleView ? 'No Fixed Cycle' : 'Allowance Cycle'}
        title={preferences.name ? `Hello, ${preferences.name}!` : 'Hello!'}
        action={
          <Pressable
            onPress={() => router.push('/profile')}
            accessibilityRole="button"
            accessibilityLabel="Open Settings And Profile"
          >
            <View style={[styles.avatar, { backgroundColor: p.accentSoft, borderColor: p.border }]}>
              <ProfileAvatar
                selection={preferences.profilePicture}
                size={40}
              />
            </View>
          </Pressable>
        }
      >
        {/* Main Balance Hero Card */}
        <MotionEntrance delay={0} disableAnimation={tutorialMode}>
        <View style={{ position: 'relative' }}>
        {moneyEffect ? <MoneyBurst kind={moneyEffect} /> : null}
        <TactileHeroGlow style={{ position: 'relative' }}>
        <SpotlightTarget targetId="dashboard-balance">
        <Surface style={[styles.heroCard, { backgroundColor: heroBg, borderColor: heroBorder }]}>
          <View style={[ui.row, { justifyContent: 'space-between' }]}>
            <AppText variant="eyebrow" color={heroSub}>
              {isNoCycleView ? 'CURRENT AVAILABLE BALANCE' : 'AVAILABLE THIS CYCLE'}
            </AppText>
            {!isNoCycleView ? (
              <AppText variant="caption" color={heroSub}>
                Resets {next.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
              </AppText>
            ) : null}
          </View>

          <AppText variant="display" color={heroFg} tabular>
            {formatSignedMoney(remaining, preferences.currency)}
          </AppText>

          {!isNoCycleView ? (
            <>
              <SpotlightTarget targetId="dashboard-progress">
              <ProgressBar
                value={cycleProgress}
                color={onDark ? p.accent : '#FFFFFF'}
                trackColor={onDark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.3)'}
                state={cycleProgress >= 1 ? 'exhausted' : cycleProgress >= 0.9 ? 'warning' : 'normal'}
              />
              </SpotlightTarget>

              <View style={[ui.row, { justifyContent: 'space-between' }]}>
                <AppText variant="captionMedium" color={heroSub} tabular>
                  {formatMoney(cycleSpent, preferences.currency)} spent of {formatMoney(budgetSummary.adjustedCycleBudgetMinor, preferences.currency)}
                </AppText>
                <AppText variant="captionMedium" color={heroSub}>
                  {daysLeft} {daysLeft === 1 ? 'day' : 'days'} left
                </AppText>
              </View>
            </>
          ) : (
            <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: heroSub, paddingTop: Spacing.eight, gap: Spacing.four }}>
              <View style={[ui.row, { justifyContent: 'space-between' }]}>
                <AppText variant="caption" color={heroSub}>Opening Balance</AppText>
                <AppText variant="captionMedium" color={heroFg} tabular>
                  {formatSignedMoney(noCycleSummary.openingBalanceMinor, preferences.currency)}
                </AppText>
              </View>
              <View style={[ui.row, { justifyContent: 'space-between' }]}>
                <AppText variant="caption" color={heroSub}>Total Income</AppText>
                <AppText variant="captionMedium" color={heroFg} tabular>
                  +{formatMoney(noCycleSummary.incomeMinor, preferences.currency)}
                </AppText>
              </View>
              <View style={[ui.row, { justifyContent: 'space-between' }]}>
                <AppText variant="caption" color={heroSub}>Total Expenses</AppText>
                <AppText variant="captionMedium" color={heroFg} tabular>
                  −{formatMoney(noCycleSummary.expenseMinor, preferences.currency)}
                </AppText>
              </View>
              <View style={[ui.row, { justifyContent: 'space-between' }]}>
                <AppText variant="caption" color={heroSub}>Savings Allocated</AppText>
                <AppText variant="captionMedium" color={heroFg} tabular>
                  −{formatMoney(noCycleSummary.savingsAllocatedMinor, preferences.currency)}
                </AppText>
              </View>
              <View style={[ui.row, { justifyContent: 'space-between' }]}>
                <AppText variant="caption" color={heroSub}>Savings Withdrawals</AppText>
                <AppText variant="captionMedium" color={heroFg} tabular>
                  +{formatMoney(noCycleSummary.savingsWithdrawnMinor, preferences.currency)}
                </AppText>
              </View>
            </View>
          )}
        </Surface>
        </SpotlightTarget>
        </TactileHeroGlow>
        </View>
        </MotionEntrance>

        {showBudgetBreakdown ? (
          <MotionEntrance delay={120} disableAnimation={tutorialMode}>
          <SpotlightTarget targetId="dashboard-budget-breakdown">
          <Animated.View
            layout={LinearTransition.duration(Motion.durations.collapsible)}
            style={[
              styles.budgetBreakdownCard,
              { backgroundColor: p.backgroundElement, borderColor: p.border },
            ]}
          >
            <Pressable
              onPress={() => setBudgetBreakdownExpanded((expanded) => !expanded)}
              accessibilityRole="button"
              accessibilityLabel="Budget breakdown"
              accessibilityHint={budgetBreakdownExpanded ? 'Collapse budget breakdown' : 'Expand budget breakdown'}
              accessibilityState={{ expanded: budgetBreakdownExpanded }}
              style={styles.budgetBreakdownHeader}
            >
              <AppText variant="bodyMedium" weight="600" color={p.text}>
                Budget breakdown
              </AppText>
              <SymbolView
                name={{
                  ios: budgetBreakdownExpanded ? 'chevron.up' : 'chevron.down',
                  android: budgetBreakdownExpanded ? 'keyboard_arrow_up' : 'keyboard_arrow_down',
                  web: budgetBreakdownExpanded ? 'keyboard_arrow_up' : 'keyboard_arrow_down',
                }}
                size={16}
                tintColor={p.textSecondary}
              />
            </Pressable>
            {budgetBreakdownExpanded ? (
              <Animated.View
                entering={FadeIn.duration(Motion.durations.collapsible)}
                exiting={FadeOut.duration(Motion.durations.small)}
                style={styles.budgetBreakdownContent}
              >
                <View style={styles.budgetFundGroup}>
                  <AppText variant="caption" color={p.textSecondary}>
                    Fund additions
                  </AppText>
                  <View style={styles.budgetFundRow}>
                    <AppText variant="caption" color={p.textSecondary}>Monthly Allowance</AppText>
                    <AppText variant="captionMedium" color={p.text} tabular>
                      {formatMoney(budgetSummary.allowanceMinor, preferences.currency)}
                    </AppText>
                  </View>
                  <View style={styles.budgetFundRow}>
                    <View style={styles.budgetFundLabel}>
                      {budgetSummary.rolloverMinor > 0 ? (
                        <SymbolView name={{ ios: 'plus', android: 'add', web: 'add' }} size={12} tintColor={p.accent} />
                      ) : null}
                      <AppText
                        variant="caption"
                        color={budgetSummary.rolloverMinor > 0 ? p.accent : p.textSecondary}
                      >
                        Previous Rollover
                      </AppText>
                    </View>
                    <AppText
                      variant="captionMedium"
                      color={budgetSummary.rolloverMinor > 0 ? p.accent : p.text}
                      tabular
                    >
                      {budgetSummary.rolloverMinor > 0
                        ? `+ ${formatMoney(budgetSummary.rolloverMinor, preferences.currency)}`
                        : formatSignedMoney(budgetSummary.rolloverMinor, preferences.currency)}
                    </AppText>
                  </View>
                  <View style={styles.budgetFundRow}>
                    <View style={styles.budgetFundLabel}>
                      {budgetSummary.incomeTopUpMinor > 0 ? (
                        <SymbolView name={{ ios: 'plus', android: 'add', web: 'add' }} size={12} tintColor={p.accent} />
                      ) : null}
                      <AppText
                        variant="caption"
                        color={budgetSummary.incomeTopUpMinor > 0 ? p.accent : p.textSecondary}
                      >
                        Extra Income
                      </AppText>
                    </View>
                    <AppText
                      variant="captionMedium"
                      color={budgetSummary.incomeTopUpMinor > 0 ? p.accent : p.text}
                      tabular
                    >
                      {budgetSummary.incomeTopUpMinor > 0
                        ? `+ ${formatMoney(budgetSummary.incomeTopUpMinor, preferences.currency)}`
                        : formatMoney(budgetSummary.incomeTopUpMinor, preferences.currency)}
                    </AppText>
                  </View>
                </View>
                <View style={[styles.openingFundsRow, { borderTopColor: p.border }]}>
                  <AppText variant="bodyMedium" weight="600" color={p.text}>
                    Opening Funds
                  </AppText>
                  <AppText variant="bodyMedium" weight="700" color={p.text} tabular>
                    {formatSignedMoney(budgetSummary.adjustedCycleBudgetMinor, preferences.currency)}
                  </AppText>
                </View>
                <View style={styles.budgetFundRow}>
                  <AppText variant="caption" color={p.textSecondary}>Reserved for Savings</AppText>
                  <AppText variant="captionMedium" color={p.text} tabular>
                    {formatMoney(budgetSummary.savingsReservedMinor, preferences.currency)}
                  </AppText>
                </View>
              </Animated.View>
            ) : null}
          </Animated.View>
          </SpotlightTarget>
          </MotionEntrance>
        ) : null}

        {scheduledMonthlyDate ? (
          <Surface style={{ gap: Spacing.four, backgroundColor: p.accentSoft }}>
            <AppText variant="bodyMedium" weight="700" color={p.accent}>
              Monthly Cycle Scheduled
            </AppText>
            <AppText variant="caption" color={p.textSecondary}>
              Your existing Monthly Cycle activates on{' '}
              {scheduledMonthlyDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}.
              {' '}No Fixed Cycle remains active until then.
            </AppText>
          </Surface>
        ) : null}

        {/* Pace & Room Metrics */}
        <MotionEntrance delay={240} disableAnimation={tutorialMode}>
        <View style={styles.metricRow}>
          <SpotlightTarget targetId="dashboard-room" style={styles.metricCard}>
          <Surface
            style={styles.metricCard}
            onPress={() => router.push('/settings/budget-spending-mode')}
            accessibilityLabel="Open Daily Budget Pacing Settings"
          >
            <AppText variant="caption" color={p.textSecondary}>
              {isNoCycleView
                ? 'Adaptive Room'
                : preferences.pacingMode === 'adaptive' ? 'Adaptive Room' : 'Daily Target'}
            </AppText>
            <AppText variant="title" weight="700" tabular>
              {displayDailyRoom === null ? '—' : formatMoney(displayDailyRoom, preferences.currency)}
            </AppText>
            <AppText variant="caption" color={p.textSecondary}>
              {isNoCycleView
                ? 'Unavailable without a fixed cycle'
                : preferences.pacingMode === 'adaptive' ? 'with zero-spend rollover' : 'steady benchmark'}
            </AppText>
          </Surface>
          </SpotlightTarget>

          <Surface style={styles.metricCard}>
            <AppText variant="caption" color={p.textSecondary}>
              Daily Average
            </AppText>
            <AppText variant="title" weight="700" tabular>
              {formatMoney(dailyPace, preferences.currency)}
            </AppText>
            <AppText variant="caption" color={p.textSecondary}>
              {isNoCycleView ? 'past 30 days' : 'spent this cycle'}
            </AppText>
          </Surface>
        </View>
        </MotionEntrance>

        {/* Daily Logging Streak */}
        <MotionEntrance delay={360} disableAnimation={tutorialMode}>
          <StreakCard expenses={expenses} />
        </MotionEntrance>

        {/* Spending Trend Graph */}
        <MotionEntrance delay={480} disableAnimation={tutorialMode}>
        <View style={{ gap: Spacing.twelve }}>
          <SectionTitle
            title="Spending Trend"
            detail={isNoCycleView ? 'Daily spending over the past 30 days' : 'Daily spending recorded this cycle'}
            actionLabel="Insights"
            onPress={() => router.push('/insights')}
          />
          <DailySpendTrendChart
            trend={cycleTrend}
            currency={preferences.currency}
            height={130}
            granularity={granularity}
            onGranularityChange={setGranularity}
          />
        </View>
        </MotionEntrance>

        {/* Category Guardrails */}
        <View style={{ gap: Spacing.twelve }}>
          <SpotlightTarget targetId="dashboard-category">
            <SectionTitle
              title="Category Budgets"
              detail="Limits to keep spending in perspective"
              actionLabel="Adjust"
              onPress={() => router.push('/settings/budget-spending-mode')}
            />
          </SpotlightTarget>
          {hasBudget ? (
            CATEGORIES_FOR_DASHBOARD.map((category) => {
              const cap = budgets[category] ?? 0;
              if (!cap) return null;
              const value = expenses
                .filter(
                  (item) =>
                    item.category === category &&
                    item.occurredAt >= displayStart.toISOString() &&
                    item.occurredAt <= now.toISOString()
                )
                .reduce((total, item) => total + item.amountMinor, 0);

              const progress = allowanceProgress(value, cap);
              const warning = progress >= 0.9;
              const progressState = progress >= 1 ? 'exhausted' : warning ? 'warning' : 'normal';

              return (
                <Surface key={category}>
                  <View style={[ui.row, { gap: Spacing.twelve }]}>
                    <CategoryMark category={category} size={36} />
                    <View style={{ flex: 1, gap: Spacing.eight }}>
                      <View style={[ui.row, { justifyContent: 'space-between' }]}>
                        <AppText variant="bodyMedium" weight="600">
                          {category}
                        </AppText>
                        <AppText variant="captionMedium" color={warning ? p.warning : p.textSecondary} tabular>
                          {formatMoney(value, preferences.currency)} / {formatMoney(cap, preferences.currency)}
                        </AppText>
                      </View>
                      <ProgressBar
                        value={progress}
                        color={categoryColor(category)}
                        height={6}
                        state={progressState}
                      />
                    </View>
                  </View>
                </Surface>
              );
            })
          ) : (
            <Surface style={{ backgroundColor: p.accentSoft, borderColor: p.accentSoft, gap: Spacing.eight }}>
              <AppText variant="headline">Set Your First Category Limit</AppText>
              <AppText variant="body" color={p.textSecondary}>
                Choose a category like Food or Social to set a boundary that leaves room to live.
              </AppText>
              <Pressable
                onPress={() => router.push('/settings/budget-spending-mode')}
                accessibilityRole="button"
                accessibilityLabel="Set Category Budgets"
                hitSlop={8}
              >
                <AppText variant="bodyMedium" weight="600" color={p.accent}>
                  Set A Category Budget →
                </AppText>
              </Pressable>
            </Surface>
          )}
        </View>

        {/* Recent Activity */}
        <View style={{ gap: Spacing.twelve }}>
          <SectionTitle
            title="Recent Activity"
            actionLabel={recent.length ? 'See All' : undefined}
            onPress={() => router.push('/activity')}
          />
          {recent.length ? (
            <Surface>
              {recent.map((record, idx) => (
                <View key={record.key}>
                  <ActivityRow record={record} currency={preferences.currency} />
                  {idx < recent.length - 1 ? (
                    <View style={[styles.divider, { backgroundColor: p.border }]} />
                  ) : null}
                </View>
              ))}
            </Surface>
          ) : (
            <Surface style={{ gap: Spacing.eight }}>
              <AppText variant="headline">No Activity Recorded Yet</AppText>
              <AppText variant="body" color={p.textSecondary}>
                Your expenses, income, and savings updates will appear here.
              </AppText>
            </Surface>
          )}
        </View>
      </Screen>
    </AppScaffold>
  );
}

const styles = StyleSheet.create({
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCard: {
    padding: Spacing.twenty,
    borderRadius: 18,
    gap: Spacing.sixteen,
  },
  budgetBreakdownCard: {
    paddingHorizontal: Spacing.sixteen,
    paddingVertical: Spacing.four,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  budgetBreakdownHeader: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  budgetBreakdownContent: {
    gap: Spacing.twelve,
    paddingBottom: Spacing.twelve,
  },
  budgetFundGroup: {
    gap: Spacing.eight,
  },
  budgetFundRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.eight,
  },
  budgetFundLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.four,
  },
  openingFundsRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.twelve,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.eight,
  },
  metricRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: Spacing.twelve,
  },
  metricCard: {
    flex: 1,
    flexBasis: 0,
    minWidth: 0,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: Spacing.twelve,
    marginLeft: 48,
  },
  activityIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
