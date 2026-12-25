import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { ActionButton, AppText, Screen, SpotlightTarget, Surface, ui, usePalette } from '@/components/app-ui';
import { currencyDigits, formatMoney, reconcileGoalBalances, toMinorUnits } from '@/finance.mjs';
import { useFinance } from '@/store';
import { markTutorialAction } from '@/tutorial-state-machine.mjs';

export default function EditGoalScreen() {
  const p = usePalette();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { preferences, goals, goalTransactions, updateGoal, tutorialMode } = useFinance();
  const goal = goals.find((item) => item.id === Number(id));
  const goalBalances = reconcileGoalBalances(goals, goalTransactions);
  const [name, setName] = useState(goal?.name ?? '');
  const [amount, setAmount] = useState(() =>
    goal ? (goal.targetMinor / 10 ** currencyDigits(preferences.currency)).toString() : ''
  );
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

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

  const submit = async () => {
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setError('Give your goal a short descriptive name.');
      return;
    }

    const num = Number(amount.replace(/,/g, ''));
    const target = toMinorUnits(num, preferences.currency);
    if (!target) {
      setError('Set a target amount greater than zero.');
      return;
    }

    setSaving(true);
    try {
      await updateGoal(goal.id, trimmed.slice(0, 50), target);
      if (tutorialMode) markTutorialAction('edit-demo-goal');
      router.back();
    } catch {
      setError('Your goal could not be updated. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen
      tutorialScrollRoute="/goal-edit"
      hasBottomNav={false}
      title="Edit Goal"
      action={
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Cancel Goal Edit"
          hitSlop={8}
          style={ui.textAction}
        >
          <AppText variant="bodyMedium" color={p.accent} weight="600">
            Cancel
          </AppText>
        </Pressable>
      }
    >
      <SpotlightTarget targetId="goal-edit-name">
      <View style={{ gap: 8 }}>
        <AppText variant="captionMedium">What Are You Saving For?</AppText>
        <TextInput
          value={name}
          onChangeText={(v) => {
            setName(v);
            setError('');
            if (tutorialMode && v.trim().length >= 2) markTutorialAction('change-demo-goal');
          }}
          placeholder="New laptop, winter trip, security buffer…"
          placeholderTextColor={p.textSecondary}
          maxLength={50}
          style={[
            ui.input,
            {
              color: p.text,
              backgroundColor: p.backgroundElement,
              borderColor: p.border,
            },
          ]}
        />
      </View>
      </SpotlightTarget>

      <SpotlightTarget targetId="goal-edit-target">
      <Surface style={{ gap: 12 }}>
        <AppText variant="captionMedium">Updated Target Amount ({preferences.currency})</AppText>
        <TextInput
          value={amount}
          onChangeText={(value) => {
            setAmount(value.replace(/[^0-9.]/g, ''));
            setError('');
            if (tutorialMode && Number(value) > 0) markTutorialAction('change-demo-goal');
          }}
          keyboardType="decimal-pad"
          placeholder="0"
          placeholderTextColor={p.textSecondary}
          style={[styles.amountInput, { color: p.text, borderBottomColor: p.border }]}
          accessibilityLabel="Updated Target Savings Amount"
        />
        <AppText variant="caption" color={p.textSecondary} tabular>
          Current Progress: {formatMoney(savedMinor, preferences.currency)} already saved
        </AppText>
      </Surface>
      </SpotlightTarget>

      {error ? (
        <AppText variant="body" color={p.warning}>
          {error}
        </AppText>
      ) : null}

      <SpotlightTarget targetId="goal-edit-submit">
        <ActionButton
          label={saving ? 'Updating…' : 'Save changes'}
          onPress={() => {
            void submit();
          }}
          disabled={saving}
        />
      </SpotlightTarget>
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
