import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText, Screen, Surface, usePalette } from '@/components/app-ui';
import { Spacing } from '@/constants/theme';
import { useFinance } from '@/store';
import { getTutorialSteps, type TutorialSequence } from '@/tutorial-state-machine.mjs';

export default function TutorialSelectionScreen() {
  const p = usePalette();
  const { startTutorial } = useFinance();
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false);

  const launch = async (sequence: TutorialSequence) => {
    if (starting) return;
    setStarting(true);
    setError('');
    try {
      await startTutorial(sequence);
      router.replace(getTutorialSteps(sequence)[0].route as never);
    } catch (launchError) {
      setError(launchError instanceof Error ? launchError.message : 'Could not start the tutorial.');
      setStarting(false);
    }
  };

  return (
    <Screen
      title="Choose your tutorial"
      eyebrow="LEARN POCKETPAL"
      hasBottomNav={false}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back to Settings"
        onPress={() => router.back()}
        style={styles.backButton}
      >
        <SymbolView name={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }} size={18} tintColor={p.accent} />
        <AppText variant="captionMedium" color={p.accent}>Back to Settings</AppText>
      </Pressable>

      <AppText variant="body" color={p.textSecondary} style={styles.intro}>
        Pick the kind of introduction that works for you.
      </AppText>

      <Surface
        onPress={() => { void launch('quick'); }}
        accessibilityLabel="Quick and Brief. Recommended. 6 essential steps."
        style={[styles.option, styles.quickOption, { borderColor: p.accent }]}
      >
        <View style={styles.optionHeader}>
          <View style={[styles.iconWrap, { backgroundColor: p.accentSoft }]}>
            <SymbolView name={{ ios: 'sparkles', android: 'auto_awesome', web: 'auto_awesome' }} size={22} tintColor={p.accent} />
          </View>
          <View style={[styles.recommended, { backgroundColor: p.accentSoft }]}>
            <AppText variant="eyebrow" color={p.accent}>RECOMMENDED</AppText>
          </View>
        </View>
        <View style={styles.textStack}>
          <AppText variant="title">Quick and Brief</AppText>
          <AppText variant="captionMedium" color={p.accent}>
            6 essential steps. Get familiar with PocketPal and then explore on your own.
          </AppText>
          <AppText variant="body" color={p.textSecondary}>
            A short introduction to the most important parts of the app, without explaining every feature.
          </AppText>
        </View>
        <View style={styles.cardFooter}>
          <AppText variant="captionMedium" color={p.accent}>Start quick introduction</AppText>
          <SymbolView name={{ ios: 'arrow.right', android: 'arrow_forward', web: 'arrow_forward' }} size={18} tintColor={p.accent} />
        </View>
      </Surface>

      <Surface
        onPress={() => { void launch('full'); }}
        accessibilityLabel="In-depth and Complete Walkthrough. All 65 steps."
        style={styles.option}
      >
        <View style={styles.optionHeader}>
          <View style={[styles.iconWrap, { backgroundColor: p.backgroundSelected }]}>
            <SymbolView name={{ ios: 'book.closed.fill', android: 'menu_book', web: 'menu_book' }} size={22} tintColor={p.textSecondary} />
          </View>
          <AppText variant="eyebrow" color={p.textSecondary}>FULL WALKTHROUGH</AppText>
        </View>
        <View style={styles.textStack}>
          <AppText variant="title">In-depth and Complete Walkthrough</AppText>
          <AppText variant="captionMedium" color={p.textSecondary}>
            All 65 steps. Every feature, explained in detail.
          </AppText>
          <AppText variant="body" color={p.textSecondary}>
            A complete guided experience covering PocketPal&apos;s features, interactions, settings and customisation.
          </AppText>
        </View>
        <View style={styles.cardFooter}>
          <AppText variant="captionMedium" color={p.accent}>Start full walkthrough</AppText>
          <SymbolView name={{ ios: 'arrow.right', android: 'arrow_forward', web: 'arrow_forward' }} size={18} tintColor={p.accent} />
        </View>
      </Surface>

      {error ? <AppText variant="caption" color={p.warning}>{error}</AppText> : null}
      {starting ? (
        <AppText variant="caption" color={p.textSecondary}>Preparing your private demo…</AppText>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  backButton: {
    alignSelf: 'flex-start',
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.eight,
  },
  intro: {
    marginTop: -Spacing.eight,
  },
  option: {
    gap: Spacing.sixteen,
    padding: Spacing.sixteen,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
  },
  quickOption: {
    borderWidth: 1.5,
  },
  optionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.twelve,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recommended: {
    paddingHorizontal: Spacing.twelve,
    paddingVertical: Spacing.eight,
    borderRadius: 99,
  },
  textStack: {
    gap: Spacing.eight,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Spacing.twelve,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(128,128,128,0.25)',
  },
});
