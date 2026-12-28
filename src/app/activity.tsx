import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import type { SymbolViewProps } from 'expo-symbols';
import React, { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import {
  AppScaffold,
  AppText,
  CategoryMark,
  EmptyState,
  Screen,
  Surface,
  ui,
  useAccentForeground,
  usePalette,
  SpotlightTarget,
} from '@/components/app-ui';
import { buildActivityRecords, describeActivityRecord, formatMoney, incomeSourceFilterOptions, localDateKey } from '@/finance.mjs';
import type { ActivityRecord } from '@/finance.mjs';
import { CATEGORIES, Category, Expense, useFinance } from '@/store';
import { markTutorialAction } from '@/tutorial-state-machine.mjs';
import { sortActivityRecords } from '@/activity-sort.mjs';
import { playPocketPalSound } from '@/fx/sound-manager';
import { Spacing } from '@/constants/theme';
import { MotionEntrance } from '@/components/motion';

function formatDayHeader(isoString: string) {
  const date = new Date(isoString);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) return 'Today';

  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';

  return date.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
}

export default function ActivityScreen() {
  const p = usePalette();
  const onAccent = useAccentForeground();
  const { preferences, expenses, incomes, goalRecords, goalTransactions, removeExpense, removeIncome, tutorialMode } = useFinance();
  const [filter, setFilter] = useState<Category | 'All'>('All');
  const [typeFilter, setTypeFilter] = useState<'all' | 'expense' | 'income' | 'savings' | 'savingsAdditions' | 'savingsWithdrawals'>('all');
  const [incomeSourceFilter, setIncomeSourceFilter] = useState<string>('All');
  const [expenseSubcategoriesExpanded, setExpenseSubcategoriesExpanded] = useState(true);
  const [incomeSubcategoriesExpanded, setIncomeSubcategoriesExpanded] = useState(true);
  const [query, setQuery] = useState('');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest' | 'highest' | 'lowest'>('newest');

  const incomeSourceOptions = useMemo(
    () => incomeSourceFilterOptions(incomes),
    [incomes]
  );
  const effectiveIncomeSourceFilter =
    incomeSourceFilter === 'All' || incomeSourceOptions.includes(incomeSourceFilter)
      ? incomeSourceFilter
      : 'All';

  const records = useMemo(
    () => buildActivityRecords({ expenses, incomes, goals: goalRecords, goalTransactions }),
    [expenses, incomes, goalRecords, goalTransactions]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return records.filter((item) => {
      const isSavings = item.type === 'savingsAllocation' || item.type === 'savingsWithdrawal' || item.type === 'goalClosure';
      const matchType =
        typeFilter === 'all' ||
        item.type === typeFilter ||
        (typeFilter === 'savings' && isSavings) ||
        (typeFilter === 'savingsAdditions' && item.type === 'savingsAllocation') ||
        (typeFilter === 'savingsWithdrawals' && (item.type === 'savingsWithdrawal' || item.type === 'goalClosure'));
      const matchCat = filter === 'All' || (item.type === 'expense' && item.category === filter);
      const matchIncomeSource =
        effectiveIncomeSourceFilter === 'All' ||
        (item.type === 'income' && item.description === effectiveIncomeSourceFilter);
      const matchQuery =
        !q ||
        item.title.toLowerCase().includes(q) ||
        (item.category ?? '').toLowerCase().includes(q) ||
        (item.description ?? '').toLowerCase().includes(q) ||
        (item.goalName ?? '').toLowerCase().includes(q) ||
        item.type.toLowerCase().includes(q) ||
        (item.note ?? '').toLowerCase().includes(q);
      return matchType && matchCat && matchIncomeSource && matchQuery;
    });
  }, [records, filter, typeFilter, effectiveIncomeSourceFilter, query]);

  const sortedRecords: ActivityRecord[] = useMemo(
    () => sortActivityRecords(filtered, sortOrder),
    [filtered, sortOrder]
  );

  const grouped = useMemo(() => {
    const groups: { id: string; dayKey: string; items: ActivityRecord[] }[] = [];
    sortedRecords.forEach((item) => {
      const dayKey = localDateKey(item.occurredAt);
      let group = groups[groups.length - 1];
      if (!group || group.dayKey !== dayKey) {
        group = { id: `${dayKey}-${groups.length}`, dayKey, items: [] };
        groups.push(group);
      }
      group.items.push(item);
    });
    return groups;
  }, [sortedRecords]);

  const confirmDelete = (item: Expense) => {
    if (tutorialMode) {
      void removeExpense(item.id).then(() => {
        playPocketPalSound('delete', preferences.soundEffectsEnabled, preferences.soundVolume);
        markTutorialAction('delete-demo-expense');
      }).catch(() => {
        Alert.alert('Could Not Remove Spend', 'Please try again.');
      });
      return;
    }
    Alert.alert(
      'Remove This Spend?',
      `“${item.title}” (${formatMoney(item.amountMinor, preferences.currency)}) will be permanently deleted from this device.`,
      [
        { text: 'Keep It', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            void removeExpense(item.id).then(() => {
              playPocketPalSound('delete', preferences.soundEffectsEnabled, preferences.soundVolume);
              if (tutorialMode) markTutorialAction('delete-demo-expense');
            }).catch(() => {
              Alert.alert('Could Not Remove Spend', 'Please try again.');
            });
          },
        },
      ]
    );
  };

  const confirmIncomeDelete = (income: (typeof incomes)[number]) => {
    if (tutorialMode) {
      void removeIncome(income.id).then(() => {
        playPocketPalSound('delete', preferences.soundEffectsEnabled, preferences.soundVolume);
        markTutorialAction('delete-demo-income');
      }).catch(() => {
        Alert.alert('Could Not Delete Income', 'Please try again.');
      });
      return;
    }
    Alert.alert(
      'Delete Income?',
      `“${income.title}” (${formatMoney(income.amountMinor, preferences.currency)}) will be permanently deleted from this device.`,
      [
        { text: 'Keep It', style: 'cancel' },
        {
          text: 'Delete Income',
          style: 'destructive',
          onPress: () => {
            void removeIncome(income.id).then(() => {
              playPocketPalSound('delete', preferences.soundEffectsEnabled, preferences.soundVolume);
              if (tutorialMode) markTutorialAction('delete-demo-income');
            }).catch(() => {
              Alert.alert('Could Not Delete Income', 'Please try again.');
            });
          },
        },
      ]
    );
  };

  return (
    <AppScaffold showFloatingAdd={false}>
      <Screen tutorialScrollRoute="/activity" eyebrow="Your Records" title="Activity">
        {/* Search Bar */}
        <MotionEntrance delay={0} disableAnimation={tutorialMode}>
        <SpotlightTarget targetId="activity-list">
        <View style={[ui.row, { gap: Spacing.eight }]}>
          <View
            style={[
              styles.searchBar,
              {
                backgroundColor: p.backgroundElement,
                borderColor: p.border,
              },
            ]}
          >
            <SymbolView
              name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }}
              size={17}
              tintColor={p.textSecondary}
            />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search All Activity…"
              placeholderTextColor={p.textSecondary}
              style={[styles.searchInput, { color: p.text }]}
              accessibilityLabel="Search All Activity"
            />
          </View>
          {query || filter !== 'All' || typeFilter !== 'all' ? (
            <Pressable
              onPress={() => {
                setQuery('');
                setFilter('All');
                setTypeFilter('all');
                setIncomeSourceFilter('All');
              }}
              accessibilityRole="button"
              accessibilityLabel="Clear Search And Category Filter"
              hitSlop={8}
              style={ui.textAction}
            >
              <AppText variant="captionMedium" color={p.accent}>
                Reset
              </AppText>
            </Pressable>
          ) : null}
        </View>
        </SpotlightTarget>
        </MotionEntrance>

        <MotionEntrance delay={120} disableAnimation={tutorialMode}>
        <SpotlightTarget targetId="activity-filter">
        <View style={ui.wrapRow}>
          {([
            { id: 'all' as const, label: 'All Activity' },
            { id: 'expense' as const, label: 'Expenses' },
            { id: 'income' as const, label: 'Income' },
            { id: 'savings' as const, label: 'Savings' },
            { id: 'savingsAdditions' as const, label: 'Added Savings' },
            { id: 'savingsWithdrawals' as const, label: 'Withdrawals' },
          ] as const).map((option) => {
            const active = typeFilter === option.id;
            return (
              <Pressable
                key={option.id}
                onPress={() => {
                  setTypeFilter(option.id);
                  if (option.id !== 'all' && option.id !== 'expense') setFilter('All');
                  if (option.id !== 'income') setIncomeSourceFilter('All');
                  if (tutorialMode && option.id === 'all') markTutorialAction('use-activity-filter');
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[ui.chip, { backgroundColor: active ? p.accent : p.backgroundSelected }]}
              >
                <AppText variant="captionMedium" color={active ? onAccent : p.text}>
                  {option.label}
                </AppText>
              </Pressable>
            );
          })}
        </View>
        </SpotlightTarget>
        </MotionEntrance>

        <View style={{ gap: Spacing.eight }}>
          <AppText variant="captionMedium" color={p.textSecondary}>Sort by</AppText>
          <View style={ui.wrapRow}>
            {([
              { id: 'newest' as const, label: 'Newest First' },
              { id: 'oldest' as const, label: 'Oldest First' },
              { id: 'highest' as const, label: 'Highest Amount First' },
              { id: 'lowest' as const, label: 'Lowest Amount First' },
            ]).map((option) => {
              const active = sortOrder === option.id;
              return (
                <Pressable
                  key={option.id}
                  onPress={() => setSortOrder(option.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[ui.chip, { backgroundColor: active ? p.accent : p.backgroundSelected }]}
                >
                  <AppText variant="captionMedium" color={active ? onAccent : p.text}>
                    {option.label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Expense category filters */}
        {typeFilter === 'all' || typeFilter === 'expense' ? (
          <Animated.View layout={LinearTransition.duration(450)}>
            <Pressable
              onPress={() => setExpenseSubcategoriesExpanded((expanded) => !expanded)}
              accessibilityRole="button"
              accessibilityLabel="Expense subcategories"
              accessibilityState={{ expanded: expenseSubcategoriesExpanded }}
              style={styles.subcategoryHeader}
            >
              <AppText variant="captionMedium" color={p.textSecondary}>Expense categories</AppText>
              <SymbolView
                name={{ ios: expenseSubcategoriesExpanded ? 'chevron.up' : 'chevron.down', android: expenseSubcategoriesExpanded ? 'keyboard_arrow_up' : 'keyboard_arrow_down', web: expenseSubcategoriesExpanded ? 'keyboard_arrow_up' : 'keyboard_arrow_down' }}
                size={16}
                tintColor={p.textSecondary}
              />
            </Pressable>
            {expenseSubcategoriesExpanded ? (
              <Animated.View entering={FadeIn.duration(220)} exiting={FadeOut.duration(180)} style={ui.wrapRow}>
                {(['All', ...CATEGORIES] as const).map((cat) => {
                  const active = filter === cat;
                  return (
                    <Pressable
                      key={cat}
                      onPress={() => setFilter(cat)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      style={[
                        ui.chip,
                        {
                          backgroundColor: active ? p.accent : p.backgroundSelected,
                        },
                      ]}
                    >
                      <AppText variant="captionMedium" color={active ? onAccent : p.text}>
                        {cat}
                      </AppText>
                    </Pressable>
                  );
                })}
              </Animated.View>
            ) : null}
          </Animated.View>
        ) : null}

        {typeFilter === 'income' ? (
          <Animated.View layout={LinearTransition.duration(450)}>
            <Pressable
              onPress={() => setIncomeSubcategoriesExpanded((expanded) => !expanded)}
              accessibilityRole="button"
              accessibilityLabel="Income subcategories"
              accessibilityState={{ expanded: incomeSubcategoriesExpanded }}
              style={styles.subcategoryHeader}
            >
              <AppText variant="captionMedium" color={p.textSecondary}>Income sources</AppText>
              <SymbolView
                name={{ ios: incomeSubcategoriesExpanded ? 'chevron.up' : 'chevron.down', android: incomeSubcategoriesExpanded ? 'keyboard_arrow_up' : 'keyboard_arrow_down', web: incomeSubcategoriesExpanded ? 'keyboard_arrow_up' : 'keyboard_arrow_down' }}
                size={16}
                tintColor={p.textSecondary}
              />
            </Pressable>
            {incomeSubcategoriesExpanded ? (
              <Animated.View entering={FadeIn.duration(220)} exiting={FadeOut.duration(180)} style={ui.wrapRow}>
                {(['All', ...incomeSourceOptions] as const).map((source) => {
                  const active = effectiveIncomeSourceFilter === source;
                  return (
                    <Pressable
                      key={source}
                      onPress={() => setIncomeSourceFilter(source)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      style={[
                        ui.chip,
                        {
                          backgroundColor: active ? p.accent : p.backgroundSelected,
                        },
                      ]}
                    >
                      <AppText variant="captionMedium" color={active ? onAccent : p.text}>
                        {source === 'Part-time work' ? 'Part-Time Work' : source}
                      </AppText>
                    </Pressable>
                  );
                })}
              </Animated.View>
            ) : null}
          </Animated.View>
        ) : null}

        {/* Results Count & Summary */}
        <View style={[ui.row, { justifyContent: 'space-between' }]}>
          <AppText variant="caption" color={p.textSecondary}>
            {filtered.length} {filtered.length === 1 ? 'Record' : 'Records'} Found
          </AppText>
          <AppText variant="caption" color={p.textSecondary}>
            Sort: {sortOrder === 'newest' ? 'Newest First' : sortOrder === 'oldest' ? 'Oldest First' : sortOrder === 'highest' ? 'Highest Amount First' : 'Lowest Amount First'}
          </AppText>
        </View>

        {/* Grouped Activity List */}
        <MotionEntrance
          delay={240}
          disableAnimation={tutorialMode}
          style={{ gap: Spacing.sixteen }}
        >
        {grouped.length ? (
          grouped.map(({ id, items: dayItems }) => {
            return (
              <View key={id} style={{ gap: Spacing.eight }}>
                <AppText variant="captionMedium" color={p.textSecondary}>
                  {formatDayHeader(dayItems[0].occurredAt)}
                </AppText>
                <Surface style={{ gap: 0 }}>
                  {dayItems.map((item, idx) => {
                    const isExpense = item.type === 'expense';
                    const isIncome = item.type === 'income';
                    const isAllocation = item.type === 'savingsAllocation';
                    const isPositive = isIncome || item.type === 'savingsWithdrawal' || item.type === 'goalClosure';
                    const { title: displayTitle, subtitle: typeLabel, note: displayNote } = describeActivityRecord(item);
                    const iconName: SymbolViewProps['name'] = isIncome
                      ? { ios: 'arrow.down.left', android: 'south_west', web: 'south_west' }
                      : isAllocation
                      ? { ios: 'arrow.up.right', android: 'north_east', web: 'north_east' }
                      : { ios: 'arrow.uturn.backward', android: 'north_west', web: 'north_west' };
                    const prefix = isExpense || isAllocation ? '−' : '+';
                    const amountColor = isPositive ? p.accent : isAllocation ? p.warning : p.text;
                    const expense = isExpense ? expenses.find((entry) => entry.id === item.recordId) : undefined;
                    const income = isIncome ? incomes.find((entry) => entry.id === item.recordId) : undefined;

                    return (
                    <View key={item.key} style={{ paddingVertical: Spacing.eight, gap: Spacing.eight }}>
                      <View style={[ui.row, { gap: 12 }]}>
                        {isExpense && item.category ? (
                          <CategoryMark category={item.category} size={36} />
                        ) : (
                          <View style={[styles.activityIcon, { backgroundColor: isPositive ? p.accentSoft : p.backgroundSelected }]}>
                            <SymbolView
                              name={iconName}
                              size={18}
                              tintColor={isPositive ? p.accent : isAllocation ? p.warning : p.textSecondary}
                            />
                          </View>
                        )}
                        <View style={{ flex: 1, gap: 2 }}>
                          <AppText variant="bodyMedium" weight="600" numberOfLines={1}>
                            {displayTitle}
                          </AppText>
                          <AppText variant="caption" color={p.textSecondary}>
                            {typeLabel}
                            {isExpense && item.reflection ? ` · ${item.reflection.toLowerCase()}` : ''}
                          </AppText>
                        </View>
                        <AppText variant="bodyMedium" weight="600" color={amountColor} tabular>
                          {prefix}{formatMoney(item.amountMinor, preferences.currency)}
                        </AppText>
                      </View>

                      {displayNote ? (
                        <AppText variant="caption" color={p.textSecondary} style={{ marginLeft: 48 }}>
                          {displayNote}
                        </AppText>
                      ) : null}

                      {expense ? (
                        <View style={[ui.row, { justifyContent: 'flex-end', gap: Spacing.twelve, paddingTop: 2 }]}>
                          <SpotlightTarget targetId="activity-expense-edit">
                          <Pressable
                            onPress={() => {
                              if (tutorialMode) {
                                setTypeFilter('all');
                                markTutorialAction('open-demo-expense-edit');
                              }
                              router.push({ pathname: '/edit', params: { id: expense.id.toString() } });
                            }}
                            accessibilityRole="button"
                            accessibilityLabel={`Edit ${item.title}`}
                            hitSlop={8}
                          >
                            <AppText variant="captionMedium" color={p.accent}>Edit</AppText>
                          </Pressable>
                          </SpotlightTarget>
                          <SpotlightTarget targetId="activity-expense-delete">
                          <Pressable
                            onPress={() => {
                              confirmDelete(expense);
                            }}
                            accessibilityRole="button"
                            accessibilityLabel={`Delete ${item.title}`}
                            hitSlop={8}
                          >
                            <AppText variant="caption" color={p.textSecondary}>Remove</AppText>
                          </Pressable>
                          </SpotlightTarget>
                        </View>
                      ) : null}

                      {income ? (
                        <View style={[ui.row, { justifyContent: 'flex-end', gap: Spacing.twelve, paddingTop: 2 }]}>
                          <SpotlightTarget targetId="activity-income-edit">
                          <Pressable
                            onPress={() => {
                              if (tutorialMode) markTutorialAction('open-demo-income-edit');
                              router.push((`/income-edit?id=${income.id}`) as Href);
                            }}
                            accessibilityRole="button"
                            accessibilityLabel={`Edit Income ${income.title}`}
                            hitSlop={8}
                          >
                            <AppText variant="captionMedium" color={p.accent}>Edit Income</AppText>
                          </Pressable>
                          </SpotlightTarget>
                          <Pressable
                            onPress={() => confirmIncomeDelete(income)}
                            accessibilityRole="button"
                            accessibilityLabel={`Delete Income ${income.title}`}
                            hitSlop={8}
                          >
                            <AppText variant="caption" color={p.textSecondary}>Delete Income</AppText>
                          </Pressable>
                        </View>
                      ) : null}

                      {idx < dayItems.length - 1 ? (
                        <View style={[styles.divider, { backgroundColor: p.border }]} />
                      ) : null}
                    </View>
                    );
                  })}
                </Surface>
              </View>
            );
          })
        ) : (
          <EmptyState
            title={records.length ? 'No Matching Activity' : 'Your Activity Starts Here'}
            detail={
              records.length
                ? 'Try adjusting your search terms or selecting another category filter.'
                : 'Expenses, income, and savings updates will appear here as you record them.'
            }
          />
        )}
        </MotionEntrance>
      </Screen>
    </AppScaffold>
  );
}

const styles = StyleSheet.create({
  subcategoryHeader: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  searchBar: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: Spacing.twelve,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.eight,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 14,
    paddingVertical: 8,
  },
  activityIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginTop: Spacing.eight,
    marginLeft: 48,
  },
});
