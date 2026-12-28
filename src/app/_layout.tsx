import { DarkTheme, DefaultTheme, Redirect, router, Stack, ThemeProvider, usePathname, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, useColorScheme, View } from 'react-native';
import * as Notifications from 'expo-notifications';
import { ActionButton, AppText, GlassAtmosphere, Screen, Surface, usePalette } from '@/components/app-ui';
import { Colors, Spacing } from '@/constants/theme';
import { DatabaseProvider, useFinance } from '@/store';
import { BudgetAlertModal } from '@/components/budget-alert-modal';
import { configureNotificationChannels, handleNotificationNavigation, reconcileDailyCheckInNotification } from '@/notifications';
import { localDateKey } from '@/finance.mjs';
import { shouldAutoLaunchTutorial } from '@/tutorial-state.mjs';
import { getActiveTutorialStepIndex, getTutorialSteps } from '@/tutorial-state-machine.mjs';
import { TutorialSpotlightOverlay } from '@/components/tutorial-spotlight-overlay';
import { notifyTutorialRouteStable, refreshTutorialTargets } from '@/tutorial-spotlight.mjs';
import { playPocketPalSound } from '@/fx/sound-manager';

// Prevent splash screen from auto hiding before data is hydrated
void SplashScreen.preventAutoHideAsync().catch(() => undefined);

const budgetAlertUnsuitableRoutes = new Set([
  'onboarding',
  'add',
  'edit',
  'income-edit',
  'goal-create',
  'goal-add',
  'goal-edit',
  'goal-withdraw',
  'restore',
  'tutorial',
  'tutorial-selection',
  'profile-picture',
]);

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export default function RootLayout() {
  return (
    <Suspense fallback={<LoadingFallback />}>
      <DatabaseProvider>
        <RootNavigator />
      </DatabaseProvider>
    </Suspense>
  );
}

function LoadingFallback() {
  const scheme = useColorScheme();
  const dark = scheme === 'dark';
  const bg = Platform.OS === 'web'
    ? 'var(--pocketpal-loading-background)'
    : dark ? Colors.dark.background : Colors.light.background;
  const accent = Platform.OS === 'web'
    ? 'var(--pocketpal-loading-accent)'
    : dark ? Colors.dark.accent : Colors.light.accent;

  return (
    <View style={[styles.center, { backgroundColor: bg }]}>
      <ActivityIndicator color={accent} size="large" />
      <StatusBar style={Platform.OS === 'web' ? 'auto' : dark ? 'light' : 'dark'} />
    </View>
  );
}

function RootNavigator() {
  const {
    ready,
    error,
    retry,
    preferences,
    startTutorial,
    tutorialMode,
    expenses,
    zeroSpendDays,
    budgetAlert,
    markBudgetAlertPresented,
    dismissBudgetAlert,
  } = useFinance();
  const segments = useSegments();
  const pathname = usePathname();
  const [checkInDate, setCheckInDate] = useState(() => localDateKey(new Date()));
  const systemScheme = useColorScheme();
  const dark = preferences.themeMode === 'system' ? systemScheme === 'dark' : preferences.themeMode === 'dark';
  const palette = usePalette();
  const autoTutorialLaunchHandled = useRef(false);
  const lastBudgetSoundEvent = useRef<string | null>(null);
  const refreshTutorialTargetsAfterTransition = (route: string) => ({
    transitionEnd: () => {
      const actualRoute = route === '/settings/[category]' ? pathname : route;
      refreshTutorialTargets(actualRoute);
      notifyTutorialRouteStable(actualRoute);
    },
  });

  useEffect(() => {
    if (Platform.OS === 'web') return;
    void configureNotificationChannels().catch(() => undefined);
    const initial = Notifications.getLastNotificationResponse();
    if (initial?.notification) {
      handleNotificationNavigation(initial.notification.request.content.data);
      void Notifications.clearLastNotificationResponse();
    }
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      handleNotificationNavigation(response.notification.request.content.data);
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    const tomorrow = new Date();
    tomorrow.setHours(24, 0, 0, 0);
    const timeout = setTimeout(
      () => setCheckInDate(localDateKey(new Date())),
      Math.max(1, tomorrow.getTime() - Date.now() + 100)
    );
    return () => clearTimeout(timeout);
  }, [checkInDate]);

  useEffect(() => {
    if (!ready || tutorialMode) return;
    const today = checkInDate;
    const hasExpenseToday = expenses.some((expense) => localDateKey(expense.occurredAt) === today);
    const hasZeroSpendToday = zeroSpendDays.includes(today);
    void reconcileDailyCheckInNotification(
      preferences.dailyCheckInEnabled,
      preferences.dailyCheckInHour,
      preferences.dailyCheckInMinute,
      hasExpenseToday || hasZeroSpendToday
    ).catch((notificationError) => {
      console.error('Daily check-in reminder could not be synchronized.', notificationError);
    });
  }, [ready, tutorialMode, checkInDate, preferences.dailyCheckInEnabled, preferences.dailyCheckInHour, preferences.dailyCheckInMinute, expenses, zeroSpendDays]);

  useEffect(() => {
    if (!ready || !preferences.onboarded) {
      autoTutorialLaunchHandled.current = false;
      return;
    }

    const currentRoute = segments[0] as string | undefined;
    if (
      autoTutorialLaunchHandled.current ||
      !shouldAutoLaunchTutorial(preferences, currentRoute)
    ) {
      return;
    }

    autoTutorialLaunchHandled.current = true;
    void (async () => {
      const sequence = preferences.tutorialVersion === 3 ? 'quick' : 'full';
      await startTutorial(sequence, true);
      router.replace(getTutorialSteps(sequence)[getActiveTutorialStepIndex()].route as never);
    })().catch((tutorialError: unknown) => {
      autoTutorialLaunchHandled.current = false;
      console.error('Could not launch the PocketPal tutorial.', tutorialError);
    });
  }, [ready, preferences, segments, startTutorial]);

  useEffect(() => {
    if (!ready || tutorialMode || !budgetAlert || !preferences.inAppBudgetAlertsEnabled) return;
    const currentRoute = segments[0] as string | undefined;
    const unsuitable = new Set([
      'onboarding',
      'add',
      'edit',
      'income-edit',
      'goal-create',
      'goal-add',
      'goal-edit',
      'goal-withdraw',
      'restore',
      'tutorial',
      'tutorial-selection',
      'profile-picture',
    ]);
    if (unsuitable.has(currentRoute ?? '')) return;
    void markBudgetAlertPresented(budgetAlert.eventId).catch((markError) => {
      console.error('Could not persist budget alert presentation state.', markError);
    });
  }, [ready, segments, budgetAlert, preferences.inAppBudgetAlertsEnabled, markBudgetAlertPresented, tutorialMode]);

  useEffect(() => {
    if (
      !ready ||
      tutorialMode ||
      !budgetAlert ||
      !preferences.inAppBudgetAlertsEnabled ||
      !preferences.soundEffectsEnabled ||
      budgetAlertUnsuitableRoutes.has(segments[0] ?? '') ||
      lastBudgetSoundEvent.current === budgetAlert.eventId
    ) {
      return;
    }

    lastBudgetSoundEvent.current = budgetAlert.eventId;
    playPocketPalSound(
      budgetAlert.threshold === 'exhausted' ? 'budget_exhausted' : 'budget_warning',
      preferences.soundEffectsEnabled,
      preferences.soundVolume,
    );
  }, [
    ready,
    tutorialMode,
    budgetAlert,
    preferences.inAppBudgetAlertsEnabled,
    preferences.soundEffectsEnabled,
    preferences.soundVolume,
    segments,
  ]);

  useEffect(() => {
    if (ready) {
      void SplashScreen.hideAsync().catch(() => undefined);
      void SystemUI.setBackgroundColorAsync(
        preferences.visualStyle === 'glass'
          ? dark ? '#020403' : '#BBDAC5'
          : palette.background
      ).catch(() => undefined);
    }
  }, [ready, palette.background, preferences.visualStyle, dark]);

  const navigationTheme = useMemo(() => {
    const base = dark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        background: palette.background,
        card: palette.backgroundElement,
        text: palette.text,
        border: palette.border,
        primary: palette.accent,
        notification: palette.warning,
      },
    };
  }, [dark, palette]);

  if (!ready) {
    return <LoadingFallback />;
  }

  if (error) {
    return (
      <Screen title="Your Data Needs A Moment" hasBottomNav={false}>
        <Surface style={{ gap: Spacing.twelve }}>
          <AppText size={14} color={palette.textSecondary}>
            {error}
          </AppText>
          <ActionButton
            label="Try Again"
            onPress={() => {
              void retry().catch(() => undefined);
            }}
          />
        </Surface>
      </Screen>
    );
  }

  const currentRoute = segments[0] as string | undefined;

  if (!preferences.onboarded && currentRoute !== 'onboarding') {
    return <Redirect href="/onboarding" />;
  }
  if (preferences.onboarded && currentRoute === 'onboarding') {
    return <Redirect href="/" />;
  }

  const canShowBudgetAlert =
    !tutorialMode &&
    preferences.inAppBudgetAlertsEnabled &&
    !budgetAlertUnsuitableRoutes.has(currentRoute ?? '');

  return (
    <ThemeProvider value={navigationTheme}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <GlassAtmosphere />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: {
            backgroundColor: preferences.visualStyle === 'glass'
              ? 'transparent'
              : palette.background,
          },
          animation: preferences.animationMode === 'off' ? 'none' : 'fade',
          animationDuration: preferences.animationMode === 'reduced' ? 180 : preferences.animationMode === 'off' ? 1 : 520,
          gestureEnabled: true,
          fullScreenGestureEnabled: true,
        }}
      >
        <Stack.Screen name="index" listeners={refreshTutorialTargetsAfterTransition('/')} />
        <Stack.Screen name="activity" listeners={refreshTutorialTargetsAfterTransition('/activity')} />
        <Stack.Screen name="insights" listeners={refreshTutorialTargetsAfterTransition('/insights')} />
        <Stack.Screen name="goals" listeners={refreshTutorialTargetsAfterTransition('/goals')} />
        <Stack.Screen name="profile" listeners={refreshTutorialTargetsAfterTransition('/profile')} />
        <Stack.Screen name="profile-picture" />
        <Stack.Screen name="settings/[category]" listeners={refreshTutorialTargetsAfterTransition('/settings/[category]')} />
        <Stack.Screen name="tutorial-selection" />
        <Stack.Screen name="tutorial" listeners={refreshTutorialTargetsAfterTransition('/tutorial')} />
        <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
        <Stack.Screen
          name="add"
          listeners={refreshTutorialTargetsAfterTransition('/add')}
          options={{
            presentation: 'modal',
            animation: 'slide_from_bottom',
            animationDuration: 420,
          }}
        />
        <Stack.Screen
          name="edit"
          listeners={refreshTutorialTargetsAfterTransition('/edit')}
          options={{
            presentation: 'modal',
            animation: 'slide_from_bottom',
            animationDuration: 420,
          }}
        />
        <Stack.Screen
          name="income-edit"
          listeners={refreshTutorialTargetsAfterTransition('/income-edit')}
          options={{
            presentation: 'modal',
            animation: 'slide_from_bottom',
            animationDuration: 420,
          }}
        />
        <Stack.Screen
          name="goal-create"
          listeners={refreshTutorialTargetsAfterTransition('/goal-create')}
          options={{
            presentation: 'modal',
            animation: 'slide_from_bottom',
            animationDuration: 420,
          }}
        />
        <Stack.Screen
          name="goal-add"
          listeners={refreshTutorialTargetsAfterTransition('/goal-add')}
          options={{
            presentation: 'modal',
            animation: 'slide_from_bottom',
            animationDuration: 420,
          }}
        />
        <Stack.Screen
          name="goal-edit"
          listeners={refreshTutorialTargetsAfterTransition('/goal-edit')}
          options={{
            presentation: 'modal',
            animation: 'slide_from_bottom',
            animationDuration: 420,
          }}
        />
        <Stack.Screen
          name="goal-withdraw"
          listeners={refreshTutorialTargetsAfterTransition('/goal-withdraw')}
          options={{
            presentation: 'modal',
            animation: 'slide_from_bottom',
            animationDuration: 420,
          }}
        />
        <Stack.Screen
          name="restore"
          options={{
            presentation: 'modal',
            animation: 'slide_from_bottom',
            animationDuration: 420,
          }}
        />
      </Stack>
      {tutorialMode ? <TutorialSpotlightOverlay /> : null}
      {canShowBudgetAlert && budgetAlert ? (
        <BudgetAlertModal
          alert={budgetAlert}
          onDismiss={() => {
            void dismissBudgetAlert();
          }}
          onReview={() => {
            void dismissBudgetAlert();
            router.push('/');
          }}
        />
      ) : null}
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
