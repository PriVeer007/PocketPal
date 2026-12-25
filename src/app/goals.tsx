import { router } from 'expo-router';
import React from 'react';
import { Alert, Pressable, View } from 'react-native';
import {
  ActionButton,
  AppScaffold,
  AppText,
  EmptyState,
  ProgressBar,
  Screen,
  SectionTitle,
  Surface,
  ui,
  SpotlightTarget,
  usePalette,
} from '@/components/app-ui';
import { allowanceProgress, formatMoney, reconcileGoalBalances } from '@/finance.mjs';
import { Goal, useFinance } from '@/store';
import { playPocketPalSound } from '@/fx/sound-manager';
import { Spacing } from '@/constants/theme';
import { markTutorialAction } from '@/tutorial-state-machine.mjs';
import { LinearGradient } from 'expo-linear-gradient';
import { MotionEntrance } from '@/components/motion';

export default function GoalsScreen() {
  const p = usePalette();
  const { goals, goalTransactions, preferences, removeGoal, tutorialMode } = useFinance();
  const goalBalances = reconcileGoalBalances(goals, goalTransactions);

  const totalSaved = goals.reduce((sum, g) => sum + (goalBalances[g.id] ?? g.savedMinor), 0);
  const totalTarget = goals.reduce((sum, g) => sum + g.targetMinor, 0);
  const completedCount = goals.filter((g) => (goalBalances[g.id] ?? g.savedMinor) >= g.targetMinor).length;

  const confirmDelete = (goal: Goal) => {
    if (tutorialMode) {
      void removeGoal(goal.id).then(() => {
        markTutorialAction('delete-demo-goal');
      }).catch(() => {
        Alert.alert('Could Not Delete Goal', 'Please try again.');
      });
      return;
    }
    Alert.alert(
      'Remove This Goal?',
      `“${goal.name}” will be closed. Any remaining savings will be returned to your available budget, and its history will be kept.`,
      [
        { text: 'Keep Goal', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            void removeGoal(goal.id).then(() => {
              playPocketPalSound('delete', preferences.soundEffectsEnabled, preferences.soundVolume);
              if (tutorialMode) markTutorialAction('delete-demo-goal');
            }).catch(() => {
              Alert.alert('Could Not Remove Goal', 'Please try again.');
            });
          },
        },
      ]
    );
  };

  return (
    <AppScaffold>
      <Screen
        tutorialScrollRoute="/goals"
        eyebrow="For Something That Matters To You"
        title="Savings Goals"
        action={
          <SpotlightTarget targetId="goals-create">
          <Pressable
            onPress={() => {
              if (tutorialMode) markTutorialAction('open-goal-create');
              router.push('/goal-create');
            }}
            accessibilityRole="button"
            accessibilityLabel="Create A New Savings Goal"
            hitSlop={8}
            style={ui.textAction}
          >
            <AppText variant="bodyMedium" weight="600" color={p.accent}>
              + New Goal
            </AppText>
          </Pressable>
            </SpotlightTarget>
        }
      >
        {goals.length ? (
          <>
            {/* Overview Banner */}
            <MotionEntrance delay={0} disableAnimation={tutorialMode}>
            <LinearGradient
              colors={[p.accentSoft, p.backgroundElement]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                padding: Spacing.twenty,
                borderRadius: 18,
                borderWidth: 1,
                borderColor: p.accentSoft,
                gap: Spacing.eight,
              }}
            >
              <AppText variant="eyebrow" color={p.accent}>
                SAVINGS PROGRESS
              </AppText>
              <AppText variant="title" weight="700" tabular>
                {formatMoney(totalSaved, preferences.currency)} saved
              </AppText>
              <AppText variant="caption" color={p.textSecondary}>
                across {goals.length} {goals.length === 1 ? 'goal' : 'goals'} · {completedCount} reached
                {totalTarget > 0 ? ` of ${formatMoney(totalTarget, preferences.currency)} total targets` : ''}
              </AppText>
            </LinearGradient>
            </MotionEntrance>

            <SectionTitle title="Your Targets" detail="Small, steady contributions add up" />

            {goals.map((goal) => {
              const savedMinor = goalBalances[goal.id] ?? goal.savedMinor;
              const progress = allowanceProgress(savedMinor, goal.targetMinor);
              const isComplete = savedMinor >= goal.targetMinor;

              return (
                <MotionEntrance
                  key={goal.id}
                  delay={120 + (goals.indexOf(goal) % 4) * 120}
                  disableAnimation={tutorialMode}
                >
                <Surface style={{ gap: Spacing.twelve }}>
                  <View style={[ui.row, { justifyContent: 'space-between' }]}>
                    <View style={{ flex: 1, gap: Spacing.two }}>
                      <AppText variant="headline">{goal.name}</AppText>
                      <AppText variant="caption" color={p.textSecondary} tabular>
                        {formatMoney(savedMinor, preferences.currency)} of{' '}
                        {formatMoney(goal.targetMinor, preferences.currency)}
                      </AppText>
                    </View>
                    <AppText
                      variant="headline"
                      color={isComplete ? p.accent : p.text}
                      tabular
                    >
                      {Math.round(progress * 100)}%
                    </AppText>
                  </View>

                  <ProgressBar value={progress} color={isComplete ? p.accent : p.accent} height={8} />

                  <View style={[ui.row, { justifyContent: 'space-between', flexWrap: 'wrap', gap: Spacing.eight }]}>
                    <View style={[ui.row, { gap: Spacing.eight, flexWrap: 'wrap', flex: 1 }]}>
                      {isComplete ? (
                        <AppText variant="captionMedium" color={p.accent}>
                          Target reached. Nicely done!
                        </AppText>
                      ) : (
                        <SpotlightTarget targetId="goal-add">
                        <ActionButton
                          label="Add Savings"
                          variant="quiet"
                          onPress={() => {
                            if (tutorialMode) markTutorialAction('open-demo-goal-add');
                            router.push({
                              pathname: '/goal-add',
                              params: { id: goal.id.toString() },
                            })
                          }}
                        />
                        </SpotlightTarget>
                      )}

                      <SpotlightTarget targetId="goal-edit">
                        <ActionButton
                          label="Edit"
                          variant="quiet"
                          onPress={() => {
                            if (tutorialMode) markTutorialAction('open-demo-goal-edit');
                            router.push({
                              pathname: '/goal-edit',
                              params: { id: goal.id.toString() },
                            });
                          }}
                        />
                      </SpotlightTarget>

                      {savedMinor > 0 ? (
                        <SpotlightTarget targetId="goal-withdraw">
                        <ActionButton
                          label="Withdraw Savings"
                          variant="quiet"
                          onPress={() => {
                            if (tutorialMode) markTutorialAction('open-demo-goal-withdraw');
                            router.push({
                              pathname: '/goal-withdraw',
                              params: { id: goal.id.toString() },
                            })
                          }}
                        />
                        </SpotlightTarget>
                      ) : null}
                    </View>

                    <SpotlightTarget targetId="goal-delete">
                    <Pressable
                      onPress={() => confirmDelete(goal)}
                      accessibilityRole="button"
                      accessibilityLabel={`Delete goal ${goal.name}`}
                      hitSlop={8}
                      style={ui.textAction}
                    >
                      <AppText variant="caption" color={p.textSecondary}>
                        Delete
                      </AppText>
                    </Pressable>
                    </SpotlightTarget>
                  </View>
                </Surface>
                </MotionEntrance>
              );
            })}
          </>
        ) : (
          <EmptyState
            title="Give A Future Plan A Name"
            detail="A trip home, a laptop, a buffer for exam season. Saving can be small, steady, and entirely at your own pace."
            cta="Create Your First Goal"
            onPress={() => router.push('/goal-create')}
          />
        )}
      </Screen>
    </AppScaffold>
  );
}
