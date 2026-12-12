import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { ActionButton, AppText, Screen, SpotlightTarget, Surface, ui, usePalette } from '@/components/app-ui';
import { toMinorUnits } from '@/finance.mjs';
import { useFinance } from '@/store';
import { markTutorialAction } from '@/tutorial-state-machine.mjs';
import { hapticFinancialSuccess } from '@/components/motion';

export default function CreateGoalScreen() {
  const p = usePalette();
  const { preferences, saveGoal, tutorialMode } = useFinance();
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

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
      await saveGoal(trimmed.slice(0, 50), target);
      if (!tutorialMode) void hapticFinancialSuccess('goal');
      if (tutorialMode) markTutorialAction('submit-demo-goal');
      router.back();
    } catch {
      setError('Your goal could not be saved. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen
      tutorialScrollRoute="/goal-create"
      hasBottomNav={false}
      title="New Savings Goal"
      action={
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Cancel Goal Creation"
          hitSlop={8}
          style={ui.textAction}
        >
          <AppText variant="bodyMedium" color={p.accent} weight="600">
            Cancel
          </AppText>
        </Pressable>
      }
    >
      <View style={{ gap: 16 }}>
          <AppText variant="body" color={p.textSecondary}>
            A clear name makes a future milestone easier to keep in mind without stress.
          </AppText>
          <View style={{ gap: 8 }}>
            <AppText variant="captionMedium">What Are You Saving For?</AppText>
            <SpotlightTarget targetId="goal-create-name">
              <TextInput
                value={name}
                onChangeText={(v) => {
                  setName(v);
                  setError('');
                  if (tutorialMode && v.trim().length >= 2) markTutorialAction('enter-demo-goal-name');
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
            </SpotlightTarget>
          </View>
          <Surface style={{ gap: 12 }}>
            <AppText variant="captionMedium">Target Amount ({preferences.currency})</AppText>
            <SpotlightTarget targetId="goal-create-amount">
              <TextInput
                value={amount}
                onChangeText={(value) => {
                  const nextAmount = value.replace(/[^0-9.]/g, '');
                  setAmount(nextAmount);
                  setError('');
                  const parsedAmount = Number(nextAmount);
                  if (tutorialMode && Number.isFinite(parsedAmount) && parsedAmount > 0) {
                    markTutorialAction('enter-demo-goal-amount');
                  }
                }}
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor={p.textSecondary}
                style={[styles.amountInput, { color: p.text, borderBottomColor: p.border }]}
                accessibilityLabel="Target Savings Amount"
              />
            </SpotlightTarget>
            <AppText variant="caption" color={p.textSecondary}>
              There is no deadline or required schedule. You contribute whenever you have room.
            </AppText>
          </Surface>
          {error ? (
            <AppText variant="body" color={p.warning}>
              {error}
            </AppText>
          ) : null}
          <SpotlightTarget targetId="goal-create-submit">
            <ActionButton
              label={saving ? 'Saving…' : 'Create Goal'}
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
