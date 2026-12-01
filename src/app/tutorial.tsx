import React from 'react';
import { Screen, AppText, Surface, usePalette } from '@/components/app-ui';

export default function TutorialScreen() {
  const p = usePalette();

  return (
    <Screen title="PocketPal Guided Tour" eyebrow="Interactive Tutorial" hasBottomNav={false}>
      <Surface style={{ gap: 12, minHeight: 180, justifyContent: 'center', alignItems: 'center' }}>
        <AppText variant="headline" style={{ textAlign: 'center' }}>Welcome to PocketPal</AppText>
        <AppText variant="body" color={p.textSecondary} style={{ textAlign: 'center' }}>
          Learn budgeting, transactions, savings, reports and settings through PocketPal&apos;s real screens.
          Demonstration entries are isolated from your financial records.
        </AppText>
      </Surface>
    </Screen>
  );
}
