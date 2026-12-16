import { router, useLocalSearchParams } from 'expo-router';
import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { ActionButton, AppText, Screen, SpotlightTarget, Surface, ui, usePalette } from '@/components/app-ui';
import { formatMoney, reconcileGoalBalances, toMinorUnits } from '@/finance.mjs';
import { useFinance } from '@/store';
import { markTutorialAction } from '@/tutorial-state-machine.mjs';
import { playPocketPalSound } from '@/fx/sound-manager';
import { triggerHaptic } from '@/fx/haptics-manager';

export default function AddToGoalScreen() {
  const p = usePalette();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { preferences, goals, goalTransactions, addToGoal, tutorialMode } = useFinance();
  const goal = goals.find((item) => item.id === Number(id));
  const goalBalances = reconcileGoalBalances(goals, goalTransactions);
  const [amount, setAmount] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const submitLock = useRef(false);

  if (!goal) {
    return (
      <Screen title="Goal Not Found" hasBottomNav={false}>
        <AppText variant="body" color={p.textSecondary}>
          This savings goal may have been removed.
        </AppText>
        <ActionButton label="Back To Goals" onPress={() => router.back()} />
      </Screen>
    );
  }

  const savedMinor = goalBalances[goal.id] ?? goal.savedMinor;
  const remainingToGoal = Math.max(0, goal.targetMinor - savedMinor);

  const submit = async () => {
    const num = Number(amount.replace(/,/g, ''));
    const minor = toMinorUnits(num, preferences.currency);
    if (!minor) {
      setError('Enter a contribution amount greater than zero.');
      return;
    }

    const savedMinor = goalBalances[goal.id] ?? goal.savedMinor;
    if (minor > Math.max(0, goal.targetMinor - savedMinor)) {
      setError('This contribution would exceed the target for this goal.');
      return;
    }

    if (submitLock.current) return;
    submitLock.current = true;
    setSaving(true);
    try {
      await addToGoal(goal.id, minor);
      const completing = savedMinor + minor >= goal.targetMinor;
      const milestoneReached =
        !completing &&
        [0.25, 0.5, 0.75].some(
          (milestone) =>
            savedMinor < goal.targetMinor * milestone &&
            savedMinor + minor >= goal.targetMinor * milestone,
        );
      playPocketPalSound(
        completing ? 'goal_complete' : milestoneReached ? 'goal_milestone' : 'savings_allocate',
        preferences.soundEffectsEnabled,
        preferences.soundVolume
      );
      void triggerHaptic(completing ? 'success' : 'selection', preferences.hapticsEnabled);
      if (tutorialMode) markTutorialAction('allocate-demo-savings');
      router.back();
    } catch {
      setError('Your contribution could not be saved. Please try again.');
    } finally {
      submitLock.current = false;
      setSaving(false);
    }
  };

  return (
    <Screen
      tutorialScrollRoute="/goal-add"
      hasBottomNav={false}
      title="Add To Goal"
      action={
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Cancel Adding Savings"
          hitSlop={8}
          style={ui.textAction}
        >
          <AppText variant="bodyMedium" color={p.accent} weight="600">
            Cancel
          </AppText>
        </Pressable>
      }
    >
      <View style={{ gap: 4 }}>
        <AppText variant="title" weight="700">
          {goal.name}
        </AppText>
        <AppText variant="caption" color={p.textSecondary} tabular>
          Currently Saved: {formatMoney(savedMinor, preferences.currency)} of{' '}
          {formatMoney(goal.targetMinor, preferences.currency)}
        </AppText>
      </View>

      <View style={{ gap: 16 }}>
          <Surface style={{ gap: 12 }}>
            <AppText variant="captionMedium">Amount To Add ({preferences.currency})</AppText>
            <SpotlightTarget targetId="goal-add-amount">
              <TextInput
                value={amount}
                onChangeText={(value) => {
                  const nextAmount = value.replace(/[^0-9.]/g, '');
                  setAmount(nextAmount);
                  setError('');
                  const parsedAmount = Number(nextAmount);
                  if (tutorialMode && Number.isFinite(parsedAmount) && parsedAmount > 0) {
                    markTutorialAction('enter-demo-goal-add-amount');
                  }
                }}
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor={p.textSecondary}
                style={[styles.amountInput, { color: p.text, borderBottomColor: p.border }]}
                accessibilityLabel="Savings Contribution Amount"
              />
            </SpotlightTarget>
            <AppText variant="caption" color={p.textSecondary} tabular>
              {remainingToGoal > 0
                ? `${formatMoney(remainingToGoal, preferences.currency)} Left To Reach Your Target`
                : 'This goal has already reached its full target.'}
            </AppText>
          </Surface>
          {error ? (
            <AppText variant="body" color={p.warning}>
              {error}
            </AppText>
          ) : null}
          <SpotlightTarget targetId="goal-add-submit">
            <ActionButton
              label={saving ? 'Updating…' : 'Record Contribution'}
              onPress={() => {
                void submit();
              }}
              disabled={saving}
            />
          </SpotlightTarget>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  amountInput: {
    fontSize: 32,
    fontWeight: '700',
    borderBottomWidth: 1,
    paddingVertical: 6,
  },
});
