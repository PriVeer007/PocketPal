import React, { useEffect, useState } from 'react';
import { Animated, Modal, Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { AppText, Surface, ui, useAccentForeground, usePalette } from '@/components/app-ui';
import { formatMoney } from '@/finance.mjs';
import type { BudgetAlert } from '@/store';
import { Spacing } from '@/constants/theme';

export function BudgetAlertModal({
  alert,
  onDismiss,
  onReview,
}: {
  alert: BudgetAlert | null;
  onDismiss: () => void;
  onReview: () => void;
}) {
  const p = usePalette();
  const onAccent = useAccentForeground();
  const [entrance] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!alert) return;
    entrance.setValue(0);
    Animated.timing(entrance, {
      toValue: 1,
      duration: 220,
      useNativeDriver: true,
    }).start();
  }, [alert, entrance]);

  if (!alert) return null;
  const exhausted = alert.threshold === 'exhausted';
  const critical = alert.threshold === 'critical';
  const title = exhausted
    ? 'You have exhausted your budget'
    : critical
    ? 'Budget running critically low'
    : 'Your budget is running low';
  const message = exhausted
    ? 'Your available budget has reached zero or gone below zero. Review your spending before making further purchases.'
    : critical
    ? `Only ${formatMoney(Math.max(0, alert.balanceMinor), alert.currency)} remains available. Consider reviewing your recent spending.`
    : `You have used most of your available budget. ${formatMoney(Math.max(0, alert.balanceMinor), alert.currency)} remains.`;
  const accent = exhausted ? p.warning : critical ? '#EA580C' : '#D97706';

  return (
    <Modal visible transparent animationType="none" onRequestClose={onDismiss}>
      <View style={styles.backdrop}>
        <Animated.View
          style={{
            opacity: entrance,
            transform: [{ scale: entrance.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }],
          }}
        >
          <Surface style={[styles.modal, { borderColor: accent }]}>
            <View style={[styles.icon, { backgroundColor: accent + '22' }]}>
              <SymbolView
                name={{ ios: 'exclamationmark.triangle.fill', android: 'warning', web: 'warning' }}
                size={26}
                tintColor={accent}
              />
            </View>
            <View style={{ gap: Spacing.four }}>
              <AppText variant="headline" weight="700">{title}</AppText>
              <AppText variant="captionMedium" color={p.textSecondary}>{alert.mode} · {alert.periodLabel}</AppText>
            </View>
            <AppText variant="body" color={p.textSecondary} style={{ lineHeight: 21 }}>{message}</AppText>
            <AppText variant="headline" weight="700" color={accent} tabular>
              {alert.balanceMinor < 0
                ? `−${formatMoney(Math.abs(alert.balanceMinor), alert.currency)}`
                : formatMoney(alert.balanceMinor, alert.currency)}
            </AppText>
            <View style={[ui.row, { gap: Spacing.twelve }]}>
              <Pressable
                onPress={onDismiss}
                accessibilityRole="button"
                style={[styles.action, { backgroundColor: p.backgroundSelected, borderColor: p.border }]}
              >
                <AppText variant="bodyMedium" weight="700" color={p.text}>Dismiss</AppText>
              </Pressable>
              <Pressable
                onPress={onReview}
                accessibilityRole="button"
                style={[styles.action, { backgroundColor: p.accent, borderColor: p.accent }]}
              >
                <AppText variant="bodyMedium" weight="700" color={onAccent}>Review Budget</AppText>
              </Pressable>
            </View>
          </Surface>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: Spacing.twenty,
    backgroundColor: 'rgba(10, 24, 20, 0.58)',
  },
  modal: {
    borderWidth: 1,
    gap: Spacing.sixteen,
  },
  icon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  action: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
