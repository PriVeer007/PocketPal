import { DarkTheme, DefaultTheme, Redirect, router, Stack, ThemeProvider, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import React, { Suspense, useEffect, useMemo } from 'react';
import { ActivityIndicator, Platform, StyleSheet, useColorScheme, View } from 'react-native';
import * as Notifications from 'expo-notifications';
import { ActionButton, AppText, Screen, Surface, usePalette } from '@/components/app-ui';
import { Colors, Spacing } from '@/constants/theme';
import { DatabaseProvider, useFinance } from '@/store';
import { BudgetAlertModal } from '@/components/budget-alert-modal';
import { configureNotificationChannels, handleNotificationNavigation, reconcileDailyCheckInNotification } from '@/notifications';
import { localDateKey } from '@/finance.mjs';

// Prevent splash screen from auto hiding before data is hydrated
void SplashScreen.preventAutoHideAsync().catch(() => undefined);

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
    expenses,
    zeroSpendDays,
    budgetAlert,
    markBudgetAlertPresented,
    dismissBudgetAlert,
  } = useFinance();
  const segments = useSegments();
  const systemScheme = useColorScheme();
  const dark = preferences.themeMode === 'system' ? systemScheme === 'dark' : preferences.themeMode === 'dark';
  const palette = usePalette();

  useEffect(() => {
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
    if (!ready) return;
    const today = localDateKey(new Date());
    const hasExpenseToday = expenses.some((expense) => localDateKey(expense.occurredAt) === today);
    const hasZeroSpendToday = zeroSpendDays.includes(today);
    void reconcileDailyCheckInNotification(
      preferences.dailyCheckInEnabled,
      preferences.dailyCheckInHour,
      preferences.dailyCheckInMinute,
      hasExpenseToday || hasZeroSpendToday
    ).catch(() => undefined);
  }, [ready, preferences.dailyCheckInEnabled, preferences.dailyCheckInHour, preferences.dailyCheckInMinute, expenses, zeroSpendDays]);

  useEffect(() => {
    if (!ready || !budgetAlert || !preferences.inAppBudgetAlertsEnabled) return;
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
    ]);
    if (unsuitable.has(currentRoute ?? '')) return;
    void markBudgetAlertPresented(budgetAlert.eventId).catch((markError) => {
      console.error('Could not persist budget alert presentation state.', markError);
    });
  }, [ready, segments, budgetAlert, preferences.inAppBudgetAlertsEnabled, markBudgetAlertPresented]);

  useEffect(() => {
    if (ready) {
      void SplashScreen.hideAsync().catch(() => undefined);
      void SystemUI.setBackgroundColorAsync(palette.background).catch(() => undefined);
    }
  }, [ready, palette.background]);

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

  const unsuitableAlertRoutes = new Set([
    'onboarding',
    'add',
    'edit',
    'income-edit',
    'goal-create',
    'goal-add',
    'goal-edit',
    'goal-withdraw',
    'restore',
  ]);
  const canShowBudgetAlert =
    preferences.inAppBudgetAlertsEnabled &&
    !unsuitableAlertRoutes.has(currentRoute ?? '');

  return (
    <ThemeProvider value={navigationTheme}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: palette.background },
          animation: 'slide_from_right',
          animationDuration: 220,
          gestureEnabled: true,
          fullScreenGestureEnabled: true,
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="activity" />
        <Stack.Screen name="insights" />
        <Stack.Screen name="goals" />
        <Stack.Screen name="profile" />
        <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
        <Stack.Screen
          name="add"
          options={{
            presentation: 'modal',
            animation: 'slide_from_bottom',
            animationDuration: 220,
          }}
        />
        <Stack.Screen
          name="edit"
          options={{
            presentation: 'modal',
            animation: 'slide_from_bottom',
            animationDuration: 220,
          }}
        />
        <Stack.Screen
          name="income-edit"
          options={{
            presentation: 'modal',
            animation: 'slide_from_bottom',
            animationDuration: 220,
          }}
        />
        <Stack.Screen
          name="goal-create"
          options={{
            presentation: 'modal',
            animation: 'slide_from_bottom',
            animationDuration: 220,
          }}
        />
        <Stack.Screen
          name="goal-add"
          options={{
            presentation: 'modal',
            animation: 'slide_from_bottom',
            animationDuration: 220,
          }}
        />
        <Stack.Screen
          name="goal-edit"
          options={{
            presentation: 'modal',
            animation: 'slide_from_bottom',
            animationDuration: 220,
          }}
        />
        <Stack.Screen
          name="goal-withdraw"
          options={{
            presentation: 'modal',
            animation: 'slide_from_bottom',
            animationDuration: 220,
          }}
        />
        <Stack.Screen
          name="restore"
          options={{
            presentation: 'modal',
            animation: 'slide_from_bottom',
            animationDuration: 220,
          }}
        />
      </Stack>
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
