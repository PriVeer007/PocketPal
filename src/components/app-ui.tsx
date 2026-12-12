import { router, usePathname } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import type { SymbolViewProps } from 'expo-symbols';
import React, { createContext, forwardRef, PropsWithChildren, useCallback, useContext, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import {
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  ScrollViewProps,
  StyleSheet,
  Text,
  TextStyle,
  useColorScheme,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import Animated, {
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { ColorPalette, Colors, Fonts, Spacing, ThemeMode, Typography } from '@/constants/theme';
import { calculateLoggingStreak, categoryColor, currencyDigits, formatMoney, monthCalendarData } from '@/finance.mjs';
import { Category, Expense, useFinance } from '@/store';
import { Motion, MotionBar, MotionEntrance, MotionPressable, MotionProgress, MotionSelectedView, ScreenMotion } from '@/components/motion';
import {
  calculateTutorialScrollOffset,
  createTutorialTargetRegistration,
  isTutorialTargetVisible,
  measureTutorialTarget,
  notifyTutorialRouteStable,
  refreshTutorialTargets,
} from '@/tutorial-spotlight.mjs';
import type { SpotlightRect } from '@/tutorial-spotlight.mjs';
import {
  getActiveTutorialStepIndex,
  getTutorialStep,
  getTutorialTargetForRoute,
  markTutorialAction,
  subscribeActiveTutorialStep,
} from '@/tutorial-state-machine.mjs';

const BOTTOM_NAV_HEIGHT = 64;
const FLOATING_ADD_SIZE = 52;
const FLOATING_ADD_GAP = Spacing.eight;
const ScaffoldFloatingAddContext = createContext(false);
const TutorialScreenRouteContext = createContext<string | undefined>(undefined);
const TutorialScrollContext = createContext<((targetId: string) => Promise<boolean>) | undefined>(undefined);

function useActiveTutorialStep() {
  const [stepIndex, setStepIndex] = useState(getActiveTutorialStepIndex());
  useEffect(() => subscribeActiveTutorialStep(setStepIndex), []);
  return getTutorialStep(stepIndex);
}

function measureTutorialView(
  node: React.ComponentRef<typeof View> | null,
  registration: ReturnType<typeof createTutorialTargetRegistration> | null,
  complete?: (rect: SpotlightRect | null) => void
) {
  if (!node || !registration) {
    complete?.(null);
    return;
  }
  node.measureInWindow((x, y, width, height) => {
    const rect = width > 0 && height > 0 ? { x, y, width, height } : null;
    registration.update(
      rect,
      (callback) => measureTutorialView(node, registration, callback)
    );
    complete?.(rect);
  });
}

export function useThemeMode(): ThemeMode {
  const { preferences } = useFinance();
  const scheme = useColorScheme();
  return preferences.themeMode === 'system' ? (scheme === 'dark' ? 'dark' : 'light') : preferences.themeMode;
}

export function usePalette(): ColorPalette {
  const mode = useThemeMode();
  return Colors[mode];
}

export function useAccentForeground(): string {
  const mode = useThemeMode();
  return mode === 'dark' ? '#111613' : '#FFFFFF';
}

export function SpotlightTarget({
  targetId,
  children,
  style,
  route,
  spotlightShape = 'rounded',
  spotlightRadius = 14,
}: PropsWithChildren<{
  targetId: string;
  style?: ViewStyle | ViewStyle[];
  route?: string;
  spotlightShape?: 'rounded' | 'rect' | 'circle';
  spotlightRadius?: number;
}>) {
  const ref = useRef<React.ComponentRef<typeof View>>(null);
  const registrationRef = useRef<ReturnType<typeof createTutorialTargetRegistration> | null>(null);
  const { width, height } = useWindowDimensions();
  const screenRoute = useContext(TutorialScreenRouteContext);
  const ensureVisible = useContext(TutorialScrollContext);
  const targetRoute = route ?? screenRoute;

  const measure = useCallback(
    (complete?: (rect: SpotlightRect | null) => void) => {
      measureTutorialView(ref.current, registrationRef.current, complete);
    },
    []
  );

  useEffect(() => {
    const registration = createTutorialTargetRegistration(
      targetId,
      targetRoute,
      ensureVisible,
      spotlightShape,
      spotlightRadius
    );
    registrationRef.current = registration;
    const frame = requestAnimationFrame(() => measure());
    const show = Keyboard.addListener('keyboardDidShow', () => requestAnimationFrame(() => measure()));
    const hide = Keyboard.addListener('keyboardDidHide', () => requestAnimationFrame(() => measure()));
    return () => {
      cancelAnimationFrame(frame);
      show.remove();
      hide.remove();
      registrationRef.current = null;
      registration.unregister();
    };
  }, [width, height, targetId, targetRoute, ensureVisible, spotlightShape, spotlightRadius, measure]);

  return (
    <View
      ref={ref}
      collapsable={false}
      onLayout={() => measure()}
      style={style}
    >
      {children}
    </View>
  );
}

type TutorialScrollViewProps = ScrollViewProps & {
  tutorialScrollRoute?: string;
  viewportStyle?: ViewStyle;
};

export const TutorialScrollView = forwardRef<ScrollViewInstance, PropsWithChildren<TutorialScrollViewProps>>(
  function TutorialScrollView({ tutorialScrollRoute, viewportStyle, onScroll, children, ...scrollProps }, forwardedRef) {
    const { tutorialMode } = useFinance();
    const pathname = usePathname();
    const viewportRef = useRef<React.ComponentRef<typeof View>>(null);
    const scrollRef = useRef<ScrollViewInstance>(null);
    const scrollOffset = useRef(0);
    const pending = useRef<{
      targetId: string;
      offset: number;
      resolve: (visible: boolean) => void;
      timeout: ReturnType<typeof setTimeout>;
    } | null>(null);

    useImperativeHandle(forwardedRef, () => scrollRef.current!, []);

    const measureViewport = useCallback(() => new Promise<SpotlightRect | null>((resolve) => {
      const node = viewportRef.current;
      if (!node) {
        resolve(null);
        return;
      }
      node.measureInWindow((x, y, width, height) => {
        resolve(width > 0 && height > 0 ? { x, y, width, height } : null);
      });
    }), []);

    const finishPendingScroll = useCallback((offset?: number) => {
      const request = pending.current;
      if (!request) return;
      if (offset !== undefined && Math.abs(offset - request.offset) > 1) return;
      pending.current = null;
      clearTimeout(request.timeout);
      requestAnimationFrame(() => {
      void Promise.all([measureTutorialTarget(request.targetId), measureViewport()]).then(([target, viewport]) => {
          request.resolve(isTutorialTargetVisible(target, viewport));
      }).catch((error: unknown) => {
        console.error('Could not measure the tutorial scroll target.', error);
        request.resolve(false);
      });
      });
    }, [measureViewport]);

    const ensureVisible = useCallback(async (targetId: string) => {
      const [target, viewport] = await Promise.all([
        measureTutorialTarget(targetId, tutorialScrollRoute),
        measureViewport(),
      ]);
      if (!target || !viewport || !scrollRef.current) return false;

      const nextOffset = calculateTutorialScrollOffset(target, viewport, scrollOffset.current);
      if (Math.abs(nextOffset - scrollOffset.current) < 1) {
        return isTutorialTargetVisible(target, viewport);
      }

      pending.current?.resolve(false);
      clearTimeout(pending.current?.timeout);
      return new Promise<boolean>((resolve) => {
        const timeout = setTimeout(() => finishPendingScroll(), 1000);
        pending.current = { targetId, offset: nextOffset, resolve, timeout };
        scrollRef.current?.scrollTo({ y: nextOffset, animated: false });
      });
    }, [finishPendingScroll, measureViewport, tutorialScrollRoute]);

    useEffect(() => () => {
      if (!pending.current) return;
      clearTimeout(pending.current.timeout);
      pending.current.resolve(false);
      pending.current = null;
    }, []);

    return (
      <TutorialScrollContext.Provider value={ensureVisible}>
        <View ref={viewportRef} collapsable={false} style={[{ flex: 1 }, viewportStyle]}>
          <ScrollView
            {...scrollProps}
            ref={scrollRef}
            scrollEnabled={tutorialMode ? true : scrollProps.scrollEnabled}
            style={[{ flex: 1 }, scrollProps.style]}
            onScroll={(event) => {
              const offset = event.nativeEvent.contentOffset.y;
              scrollOffset.current = offset;
              onScroll?.(event);
              if (tutorialMode && tutorialScrollRoute) {
                const step = getTutorialStep(getActiveTutorialStepIndex());
                const activeTarget = getTutorialTargetForRoute(step, pathname);
                if (activeTarget) refreshTutorialTargets(tutorialScrollRoute, activeTarget);
              }
              finishPendingScroll(offset);
            }}
          >
            {children}
          </ScrollView>
        </View>
      </TutorialScrollContext.Provider>
    );
  }
);

export type TextVariant = keyof typeof Typography;

export function AppText({
  children,
  variant = 'body',
  size,
  weight,
  color,
  style,
  numberOfLines,
  tabular = false,
}: PropsWithChildren<{
  variant?: TextVariant;
  size?: number;
  weight?: TextStyle['fontWeight'];
  color?: string;
  style?: TextStyle | TextStyle[];
  numberOfLines?: number;
  tabular?: boolean;
}>) {
  const palette = usePalette();
  const baseStyle = Typography[variant];

  return (
    <Text
      numberOfLines={numberOfLines}
      style={[
        {
          fontFamily: Fonts.sans,
          color: color ?? palette.text,
          fontSize: size ?? baseStyle.fontSize,
          lineHeight: size ? Math.round(size * 1.35) : baseStyle.lineHeight,
          fontWeight: weight ?? baseStyle.fontWeight,
          letterSpacing: baseStyle.letterSpacing,
          ...(tabular ? { fontVariant: ['tabular-nums'] as TextStyle['fontVariant'] } : {}),
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

export function Screen({
  children,
  title,
  eyebrow,
  action,
  scroll = true,
  hasBottomNav = true,
  tutorialScrollRoute,
}: PropsWithChildren<{
  title?: string;
  eyebrow?: string;
  action?: React.ReactNode;
  scroll?: boolean;
  hasBottomNav?: boolean;
  tutorialScrollRoute?: string;
}>) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const { tutorialMode } = useFinance();
  const showFloatingAdd = useContext(ScaffoldFloatingAddContext);
  const bottomClearance = hasBottomNav
    ? Math.max(Spacing.eight, insets.bottom) +
      BOTTOM_NAV_HEIGHT +
      Spacing.twelve +
      (showFloatingAdd ? FLOATING_ADD_GAP + FLOATING_ADD_SIZE : 0)
    : 0;
  const bottomPadding = hasBottomNav
    ? Spacing.sixteen
    : Math.max(Spacing.sixteen, insets.bottom) + Spacing.sixteen;
  const scrollContentBottomPadding = bottomPadding + bottomClearance;
  const notifyScreenLayout = useCallback(() => {
    if (!tutorialMode) return;
    requestAnimationFrame(() => notifyTutorialRouteStable(pathname));
  }, [pathname, tutorialMode]);

  useEffect(() => {
    if (!tutorialScrollRoute || pathname !== tutorialScrollRoute) return;
    const frame = requestAnimationFrame(() => refreshTutorialTargets(tutorialScrollRoute));
    return () => cancelAnimationFrame(frame);
  }, [pathname, tutorialScrollRoute]);

  const content = (
    <View style={[styles.screenContent, !scroll && styles.screenContentFill]}>
      {title ? (
        <ScreenMotion
          style={styles.header}
          disableAnimation={tutorialMode}
          delay={0}
        >
          <View style={{ flex: 1, gap: 4 }}>
            {eyebrow ? (
              <AppText variant="eyebrow" color={p.accent} style={styles.eyebrow}>
                {eyebrow.toUpperCase()}
              </AppText>
            ) : null}
            <AppText variant="titleLarge" size={Platform.OS === 'web' ? 28 : 25}>
              {title}
            </AppText>
          </View>
          {action}
        </ScreenMotion>
      ) : null}
      <ScreenMotion
        style={[styles.screenBody, !scroll && styles.screenBodyFill]}
        disableAnimation={tutorialMode}
        delay={120}
      >
        {children}
      </ScreenMotion>
    </View>
  );

  return (
    <TutorialScreenRouteContext.Provider value={tutorialScrollRoute}>
      <SafeAreaView
        edges={['top']}
        onLayout={notifyScreenLayout}
        style={[styles.safe, { backgroundColor: p.background }]}
      >
        {scroll ? (
          <TutorialScrollView
            tutorialScrollRoute={tutorialScrollRoute}
            scrollEnabled={!tutorialMode}
            contentContainerStyle={{ paddingBottom: scrollContentBottomPadding }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {content}
          </TutorialScrollView>
        ) : (
          content
        )}
      </SafeAreaView>
    </TutorialScreenRouteContext.Provider>
  );
}

export function Surface({
  children,
  style,
  onPress,
  accessibilityLabel,
}: PropsWithChildren<{
  style?: ViewStyle | ViewStyle[];
  onPress?: () => void;
  accessibilityLabel?: string;
}>) {
  const p = usePalette();
  const surfaceStyle = [
    styles.surface,
    {
      backgroundColor: p.backgroundElement,
      borderColor: p.border,
    },
    style,
  ];

  return onPress ? (
    <MotionPressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={surfaceStyle}
    >
      {children}
    </MotionPressable>
  ) : (
    <View style={surfaceStyle}>{children}</View>
  );
}

export function ActionButton({
  label,
  onPress,
  variant = 'primary',
  disabled,
  icon,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'quiet' | 'danger';
  disabled?: boolean;
  icon?: SymbolViewProps['name'];
}) {
  const p = usePalette();
  const mode = useThemeMode();
  const onAccent = useAccentForeground();

  let bg: string = p.accent;
  let fg: string = onAccent;

  if (variant === 'quiet') {
    bg = p.accentSoft;
    fg = p.accent;
  } else if (variant === 'danger') {
    bg = mode === 'dark' ? '#381D17' : '#F7E7E2';
    fg = p.warning;
  }

  return (
    <MotionPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.button,
        {
          backgroundColor: bg,
          opacity: disabled ? 0.45 : 1,
        },
      ]}
    >
      {icon ? <SymbolView name={icon} size={16} tintColor={fg} /> : null}
      <AppText variant="bodyMedium" weight="600" color={fg}>
        {label}
      </AppText>
    </MotionPressable>
  );
}

export function SectionTitle({
  title,
  detail,
  onPress,
  actionLabel,
}: {
  title: string;
  detail?: string;
  onPress?: () => void;
  actionLabel?: string;
}) {
  const p = usePalette();
  return (
    <View style={styles.sectionTitle}>
      <View style={{ gap: 2, flex: 1 }}>
        <AppText variant="headline">{title}</AppText>
        {detail ? (
          <AppText variant="caption" color={p.textSecondary}>
            {detail}
          </AppText>
        ) : null}
      </View>
      {actionLabel && onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          onPress={onPress}
          hitSlop={8}
          style={ui.textAction}
        >
          <AppText variant="captionMedium" color={p.accent}>
            {actionLabel}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

export function ProgressBar({
  value,
  color,
  trackColor,
  height = 8,
}: {
  value: number;
  color?: string;
  trackColor?: string;
  height?: number;
}) {
  const p = usePalette();
  const bounded = Math.min(100, Math.max(0, value * 100));

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(bounded) }}
      style={[
        styles.progressTrack,
        {
          height,
          backgroundColor: trackColor ?? p.backgroundSelected,
        },
      ]}
    >
      <MotionProgress
        value={bounded / 100}
        style={[
          styles.progressFill,
          {
            width: '100%',
            backgroundColor: color ?? p.accent,
            transformOrigin: 'left',
          },
        ]}
      />
    </View>
  );
}

const categorySymbols: Record<Category, SymbolViewProps['name']> = {
  Food: { ios: 'fork.knife', android: 'restaurant', web: 'restaurant' },
  Transport: { ios: 'tram.fill', android: 'directions_railway', web: 'directions_railway' },
  Study: { ios: 'book.closed.fill', android: 'menu_book', web: 'menu_book' },
  Social: { ios: 'person.2.fill', android: 'groups', web: 'groups' },
  Shopping: { ios: 'bag.fill', android: 'shopping_bag', web: 'shopping_bag' },
  Other: { ios: 'circle.grid.2x2.fill', android: 'grid_view', web: 'grid_view' },
};

export function CategoryMark({ category, size = 36 }: { category: string; size?: number }) {
  const glyph = category in categorySymbols ? categorySymbols[category as Category] : categorySymbols.Other;
  const color = categoryColor(category);

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.32),
        backgroundColor: `${color}22`,
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      <SymbolView name={glyph} size={Math.round(size * 0.48)} tintColor={color} />
    </View>
  );
}

const tabs = [
  { path: '/', label: 'Today', icon: { ios: 'house.fill', android: 'home', web: 'home' } },
  { path: '/activity', label: 'Activity', icon: { ios: 'list.bullet', android: 'receipt_long', web: 'receipt_long' } },
  { path: '/insights', label: 'Insights', icon: { ios: 'chart.bar.fill', android: 'bar_chart', web: 'bar_chart' } },
  { path: '/goals', label: 'Goals', icon: { ios: 'target', android: 'track_changes', web: 'track_changes' } },
  { path: '/profile', label: 'You', icon: { ios: 'person.crop.circle', android: 'account_circle', web: 'account_circle' } },
] as const;

export function BottomNav() {
  const p = usePalette();
  const path = usePathname();
  const insets = useSafeAreaInsets();
  const { tutorialMode } = useFinance();
  const tutorialStep = useActiveTutorialStep();
  const bottomOffset = Math.max(Spacing.eight, insets.bottom);

  return (
    <View
      style={[
        styles.bottomNav,
        {
          bottom: bottomOffset,
          backgroundColor: p.backgroundElement,
          borderColor: p.border,
        },
      ]}
    >
      {tabs.map((tab) => {
        const active = tab.path === '/' ? path === '/' : path.startsWith(tab.path);
        const tabContent = (
          <MotionPressable
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={tab.label}
            onPress={() => {
              if (tutorialMode) {
                const allowed =
                  (tab.path === '/activity' && tutorialStep.action === 'open-activity') ||
                  (tab.path === '/insights' && tutorialStep.action === 'open-insights') ||
                  (tab.path === '/goals' && tutorialStep.action === 'open-goals') ||
                  (tab.path === '/profile' && tutorialStep.action === 'open-profile');
                if (!allowed) return;
                if (tab.path === '/activity') markTutorialAction('open-activity');
                if (tab.path === '/insights') markTutorialAction('open-insights');
                if (tab.path === '/goals') markTutorialAction('open-goals');
                if (tab.path === '/profile') markTutorialAction('open-profile');
              }
              if (!active) {
                router.replace(tab.path as never);
              }
            }}
            style={styles.tab}
            hitSlop={6}
          >
            <MotionSelectedView
              active={active}
              style={[
                styles.tabIconBadge,
                active ? { backgroundColor: p.accentSoft } : { backgroundColor: 'transparent' },
              ]}
            >
              <SymbolView
                name={tab.icon}
                size={20}
                tintColor={active ? p.accent : p.textSecondary}
              />
            </MotionSelectedView>
            <AppText
              variant="caption"
              weight={active ? '600' : '400'}
              color={active ? p.accent : p.textSecondary}
              size={11}
            >
              {tab.label}
            </AppText>
          </MotionPressable>
        );
        return (
          <View key={tab.path} style={styles.tabSlot}>
            {tab.path === '/activity' || tab.path === '/goals'
              ? <SpotlightTarget
                  targetId={tab.path === '/activity' ? 'activity-tab' : 'goals-tab'}
                  route="/"
                  style={styles.tabSlot}
                >
                  {tabContent}
                </SpotlightTarget>
              : tabContent}
          </View>
        );
      })}
    </View>
  );
}

export function FloatingAdd() {
  const p = usePalette();
  const onAccent = useAccentForeground();
  const insets = useSafeAreaInsets();
  const bottomOffset = Math.max(Spacing.eight, insets.bottom) + BOTTOM_NAV_HEIGHT + FLOATING_ADD_GAP;
  const { tutorialMode } = useFinance();
  const tutorialStep = useActiveTutorialStep();

  return (
    <SpotlightTarget
      targetId="dashboard-add"
      route="/"
      spotlightShape="circle"
      style={[styles.fabContainer, { bottom: bottomOffset }]}
    >
      <MotionPressable
        accessibilityRole="button"
        accessibilityLabel="Add New Spend"
        onPress={() => {
          if (tutorialMode && tutorialStep.action !== 'open-add') return;
          if (tutorialMode) markTutorialAction('open-add');
          router.push('/add');
        }}
        style={[
          styles.fab,
          { backgroundColor: p.accent },
        ]}
      >
        <SymbolView name={{ ios: 'plus', android: 'add', web: 'add' }} size={24} tintColor={onAccent} />
      </MotionPressable>
    </SpotlightTarget>
  );
}

export function AppScaffold({
  children,
  showFloatingAdd = true,
}: PropsWithChildren<{ showFloatingAdd?: boolean }>) {
  return (
    <ScaffoldFloatingAddContext.Provider value={showFloatingAdd}>
      <View style={{ flex: 1, backgroundColor: 'transparent' }}>
        {children}
        {showFloatingAdd ? <FloatingAdd /> : null}
        <BottomNav />
      </View>
    </ScaffoldFloatingAddContext.Provider>
  );
}

export function EmptyState({
  title,
  detail,
  cta,
  onPress,
}: {
  title: string;
  detail: string;
  cta?: string;
  onPress?: () => void;
}) {
  const p = usePalette();
  return (
    <View style={[styles.emptyState, { borderColor: p.border, backgroundColor: p.backgroundElement }]}>
      <View
        style={{
          width: 44,
          height: 44,
          borderRadius: 14,
          backgroundColor: p.accentSoft,
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 0,
        }}
      >
        <SymbolView
          name={{ ios: 'sparkle', android: 'auto_awesome', web: 'auto_awesome' }}
          size={20}
          tintColor={p.accent}
        />
      </View>
      <AppText variant="headline" style={{ textAlign: 'center' }}>
        {title}
      </AppText>
      <AppText variant="body" color={p.textSecondary} style={{ textAlign: 'center', maxWidth: 280 }}>
        {detail}
      </AppText>
      {cta && onPress ? (
        <View style={{ marginTop: Spacing.eight }}>
          <ActionButton label={cta} onPress={onPress} variant="quiet" />
        </View>
      ) : null}
    </View>
  );
}

function formatYTick(minor: number, currency: string) {
  const digits = currencyDigits(currency);
  const major = minor / 10 ** digits;
  if (major >= 1000) {
    return `${(major / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  }
  return Math.round(major).toString();
}

/**
 * Clean, accessible spending trend bar chart with Y-axis scale, peak/selected tooltips,
 * and optional Daily / Weekly / Monthly granularity tabs.
 */
export function DailySpendTrendChart({
  trend,
  currency,
  height = 150,
  granularity,
  onGranularityChange,
}: {
  trend: { dateKey: string; label: string; dayNumber: number; amountMinor: number }[];
  currency: string;
  height?: number;
  granularity?: 'daily' | 'weekly' | 'monthly';
  onGranularityChange?: (g: 'daily' | 'weekly' | 'monthly') => void;
}) {
  const p = usePalette();
  const onAccent = useAccentForeground();
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const maxAmount = useMemo(() => {
    const highest = Math.max(...trend.map((t) => t.amountMinor), 0);
    return highest > 0 ? highest : 1000;
  }, [trend]);

  const peakDay = useMemo(() => {
    if (!trend.length) return null;
    return trend.reduce((prev, curr) => (curr.amountMinor > prev.amountMinor ? curr : prev), trend[0]);
  }, [trend]);

  const totalSpent = useMemo(() => trend.reduce((s, t) => s + t.amountMinor, 0), [trend]);

  const activeDay = useMemo(() => {
    if (selectedKey) {
      return trend.find((t) => t.dateKey === selectedKey) ?? peakDay;
    }
    return peakDay;
  }, [selectedKey, trend, peakDay]);

  if (!trend.length || totalSpent === 0) {
    return (
      <View
        style={[styles.chartContainer, { height: height + 20, borderColor: p.border, backgroundColor: p.backgroundElement }]}
        accessibilityRole="image"
        accessibilityLabel="Empty Spending Trend Chart"
      >
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.eight, paddingHorizontal: Spacing.sixteen }}>
          <AppText variant="captionMedium" color={p.textSecondary}>
            No spending recorded in this period
          </AppText>
          <AppText variant="caption" color={p.textSecondary} style={{ textAlign: 'center' }}>
            Spending bars will appear here as you log your expenses.
          </AppText>
        </View>
      </View>
    );
  }

  const yTicks = [
    { label: formatYTick(maxAmount, currency), minor: maxAmount },
    { label: formatYTick(maxAmount * 0.75, currency), minor: maxAmount * 0.75 },
    { label: formatYTick(maxAmount * 0.5, currency), minor: maxAmount * 0.5 },
    { label: formatYTick(maxAmount * 0.25, currency), minor: maxAmount * 0.25 },
    { label: '0', minor: 0 },
  ];

  const labelInterval = Math.max(1, Math.ceil(trend.length / 6));

  return (
    <View
      style={[styles.chartContainer, { borderColor: p.border, backgroundColor: p.backgroundElement }]}
      accessibilityRole="image"
      accessibilityLabel={`Spending chart for ${trend.length} bars, total ${formatMoney(totalSpent, currency)}`}
    >
      {/* Optional Granularity Tabs */}
      {onGranularityChange && granularity ? (
        <View style={styles.chartPeriodRow}>
          {(['daily', 'weekly', 'monthly'] as const).map((g) => {
            const active = granularity === g;
            return (
              <Pressable
                key={g}
                onPress={() => onGranularityChange(g)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[
                  styles.chartPeriodBtn,
                  {
                    backgroundColor: active ? p.accent : p.backgroundSelected,
                  },
                ]}
              >
                <AppText
                  variant="captionMedium"
                  color={active ? onAccent : p.textSecondary}
                  size={12}
                >
                  {g[0].toUpperCase() + g.slice(1)}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {/* Header with active selection/peak tooltip */}
      <View style={[ui.row, { justifyContent: 'space-between', marginBottom: 8 }]}>
        <AppText variant="eyebrow" color={p.textSecondary}>
          {granularity ? `${granularity[0].toUpperCase()}${granularity.slice(1)} Spend` : 'Spending Pattern'}
        </AppText>
        {activeDay && activeDay.amountMinor > 0 ? (
          <View style={[styles.peakBadge, { backgroundColor: p.backgroundSelected, borderColor: p.border }]}>
            <AppText variant="captionMedium" color={p.accent} size={11} tabular>
              {activeDay === peakDay && !selectedKey ? 'Peak: ' : `${activeDay.label}: `}
              {formatMoney(activeDay.amountMinor, currency)}
            </AppText>
          </View>
        ) : null}
      </View>

      {/* Chart Canvas with Y-axis & Gridlines */}
      <View style={{ height, flexDirection: 'row', alignItems: 'stretch' }}>
        {/* Y-axis Ticks */}
        <View style={styles.yAxisColumn}>
          {yTicks.map((tick, idx) => (
            <View key={idx} style={styles.yTickContainer}>
              <AppText variant="caption" size={10} color={p.textSecondary} tabular>
                {tick.label}
              </AppText>
            </View>
          ))}
        </View>

        {/* Bars Container */}
        <View style={{ flex: 1, position: 'relative' }}>
          {/* Horizontal grid lines */}
          <View style={StyleSheet.absoluteFill}>
            {yTicks.map((_, idx) => (
              <View
                key={idx}
                style={[
                  styles.gridLine,
                  {
                    top: `${(idx / (yTicks.length - 1)) * 100}%`,
                    borderColor: p.border,
                  },
                ]}
              />
            ))}
          </View>

          {/* Bar Columns */}
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.four, paddingBottom: Spacing.twentyFour }}>
            {trend.map((day, idx) => {
              const isSelected = selectedKey === day.dateKey;
              const isPeak = day.dateKey === peakDay?.dateKey;
              const barHeight = Math.max(3, Math.round((day.amountMinor / maxAmount) * (height - 40)));
              const isNonZero = day.amountMinor > 0;

              return (
                <Pressable
                  key={day.dateKey}
                  onPress={() => setSelectedKey(isSelected ? null : day.dateKey)}
                  accessibilityRole="button"
                  accessibilityLabel={`${day.label}: ${formatMoney(day.amountMinor, currency)}`}
                  style={styles.barColumn}
                >
                  <MotionBar
                    height={barHeight}
                    animateFromZero
                    style={[
                      styles.bar,
                      {
                        backgroundColor: isSelected
                          ? p.accent
                          : isPeak
                          ? (p === Colors.dark ? '#52C29A' : p.accent)
                          : isNonZero
                          ? p.chartBar
                          : p.backgroundSelected,
                        opacity: isNonZero ? 1 : 0.4,
                      },
                    ]}
                  />

                  {/* X-axis Label */}
                  <View style={styles.barLabelContainer}>
                    {idx % labelInterval === 0 || idx === trend.length - 1 ? (
                      <AppText
                        variant="caption"
                        size={10}
                        color={isSelected ? p.accent : p.textSecondary}
                        weight={isSelected ? '700' : '400'}
                        numberOfLines={1}
                      >
                        {day.dayNumber}
                      </AppText>
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </View>
  );
}

/**
 * Category breakdown list with visual proportional indicators.
 */
export function CategoryBreakdownList({
  breakdown,
  currency,
}: {
  breakdown: { category: string; totalMinor: number; count: number; percentage: number }[];
  currency: string;
}) {
  const p = usePalette();

  if (!breakdown.length) {
    return null;
  }

  return (
    <Surface style={{ gap: Spacing.sixteen }}>
      {breakdown.map((item) => (
        <View key={item.category} style={{ gap: Spacing.eight }}>
          <View style={[ui.row, { gap: Spacing.twelve }]}>
            <CategoryMark category={item.category} size={34} />
            <View style={{ flex: 1, gap: Spacing.two }}>
              <AppText variant="bodyMedium" weight="600">
                {item.category}
              </AppText>
              <AppText variant="caption" color={p.textSecondary}>
                {item.count} {item.count === 1 ? 'spend' : 'spends'} · {Math.round(item.percentage)}%
              </AppText>
            </View>
            <AppText variant="bodyMedium" weight="600" tabular>
              {formatMoney(item.totalMinor, currency)}
            </AppText>
          </View>
          <ProgressBar value={item.percentage / 100} height={6} color={categoryColor(item.category)} />
        </View>
      ))}
    </Surface>
  );
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

function AnimatedDonutSegment({
  segment,
  size,
  radius,
  circumference,
  totalSweepLength,
  reveal,
}: {
  segment: { category: string; segmentLength: number; startLength: number };
  size: number;
  radius: number;
  circumference: number;
  totalSweepLength: number;
  reveal: SharedValue<number>;
}) {
  const animatedProps = useAnimatedProps(() => {
    const revealedLength = Math.min(
      segment.segmentLength,
      Math.max(0, reveal.value * totalSweepLength - segment.startLength)
    );
    return {
      strokeDasharray: `${revealedLength} ${circumference - revealedLength}`,
    };
  });

  return (
    <AnimatedCircle
      cx={size / 2}
      cy={size / 2}
      r={radius}
      fill="none"
      stroke={categoryColor(segment.category)}
      strokeWidth={Math.max(8, Math.round(size * 0.09))}
      strokeDashoffset={-segment.startLength}
      transform={`rotate(-90 ${size / 2} ${size / 2})`}
      animatedProps={animatedProps}
    />
  );
}

export function CategoryDonut({
  segments,
  size = 110,
  children,
}: PropsWithChildren<{
  segments: { category: string; percentage: number }[];
  size?: number;
}>) {
  const p = usePalette();
  const reducedMotion = useReducedMotion();
  const strokeWidth = Math.max(8, Math.round(size * 0.09));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const reveal = useSharedValue(reducedMotion ? 1 : 0);
  const totalSegmentLength = segments.reduce(
    (total, segment) =>
      total + circumference * Math.min(100, Math.max(0, segment.percentage)) / 100,
    0
  );
  const chartDataSignature = segments
    .map((segment) => `${segment.category}:${segment.percentage}`)
    .join('|');
  useEffect(() => {
    if (reducedMotion) {
      reveal.value = 1;
      return;
    }
    reveal.value = 0;
    reveal.value = withTiming(1, {
      duration: Motion.durations.chart,
      easing: Motion.easing.in,
    });
  }, [chartDataSignature, reducedMotion, reveal]);

  const renderedSegments = segments.map((segment, index) => {
    const precedingPercentage = segments
      .slice(0, index)
      .reduce((total, previous) => total + Math.min(100, Math.max(0, previous.percentage)), 0);
    const segmentLength = circumference * Math.min(100, Math.max(0, segment.percentage)) / 100;
    return {
      ...segment,
      segmentLength,
      startLength: circumference * precedingPercentage / 100,
    };
  });

  return (
    <MotionEntrance distance={4} style={{ width: size, height: size }}>
      <View
        style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
        accessibilityRole="image"
        accessibilityLabel={`Spending category chart with ${segments.length} categories`}
      >
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={StyleSheet.absoluteFill}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={p.backgroundSelected}
          strokeWidth={strokeWidth}
        />
        {renderedSegments.map((segment) => (
          <AnimatedDonutSegment
            key={`${segment.category}:${segment.percentage}`}
            segment={segment}
            size={size}
            radius={radius}
            circumference={circumference}
            totalSweepLength={totalSegmentLength}
            reveal={reveal}
          />
        ))}
      </Svg>
      <View style={{ alignItems: 'center', justifyContent: 'center', paddingHorizontal: strokeWidth + 4 }}>
        {children}
      </View>
      </View>
    </MotionEntrance>
  );
}

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export function StreakCard({ expenses }: { expenses: Expense[] }) {
  const p = usePalette();
  const { zeroSpendDays } = useFinance();
  const streak = useMemo(() => calculateLoggingStreak(expenses, new Date(), zeroSpendDays), [expenses, zeroSpendDays]);

  return (
    <Surface style={{ borderColor: p.border }}>
      <View style={[ui.row, { gap: Spacing.twelve }]}>
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: 14,
            backgroundColor: p.accentSoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <SymbolView
            name={{ ios: 'flame.fill', android: 'local_fire_department', web: 'local_fire_department' }}
            size={22}
            tintColor={p.accent}
          />
        </View>
        <View style={{ flex: 1, gap: Spacing.two }}>
          <View style={[ui.row, { gap: Spacing.eight }]}>
            <AppText variant="headline">
              {streak.currentStreak} {streak.currentStreak === 1 ? 'Day' : 'Days'} Streak
            </AppText>
            {streak.loggedToday ? (
              <View
                style={{
                  backgroundColor: p.accentSoft,
                  paddingHorizontal: Spacing.eight,
                  paddingVertical: 2,
                  borderRadius: 10,
                }}
              >
                <AppText variant="captionMedium" color={p.accent} size={11}>
                  Logged Today
                </AppText>
              </View>
            ) : null}
          </View>
          <AppText variant="caption" color={p.textSecondary}>
            {streak.currentStreak > 0
              ? `Best: ${streak.longestStreak} ${streak.longestStreak === 1 ? 'day' : 'days'}. Mindful daily tracking.`
              : 'Log your everyday spends to start your consistency streak.'}
          </AppText>
        </View>
      </View>
    </Surface>
  );
}

export function ExpenseCalendarHeatmap({
  expenses,
  currency,
}: {
  expenses: Expense[];
  currency: string;
}) {
  const p = usePalette();
  const now = useMemo(() => new Date(), []);
  const [currentYear, setCurrentYear] = useState(now.getFullYear());
  const [currentMonth, setCurrentMonth] = useState(now.getMonth());
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);

  const { zeroSpendDays } = useFinance();

  const calData = useMemo(
    () => monthCalendarData(expenses, currentYear, currentMonth, now, zeroSpendDays),
    [expenses, currentYear, currentMonth, now, zeroSpendDays]
  );

  const prevMonth = () => {
    if (currentMonth === 0) {
      setCurrentYear((y) => y - 1);
      setCurrentMonth(11);
    } else {
      setCurrentMonth((m) => m - 1);
    }
    setSelectedDateKey(null);
  };

  const nextMonth = () => {
    if (currentMonth === 11) {
      setCurrentYear((y) => y + 1);
      setCurrentMonth(0);
    } else {
      setCurrentMonth((m) => m + 1);
    }
    setSelectedDateKey(null);
  };

  const monthTitle = useMemo(() => {
    const d = new Date(currentYear, currentMonth, 1);
    return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  }, [currentYear, currentMonth]);

  const selectedDay = useMemo(() => {
    if (!selectedDateKey) return null;
    return calData.days.find((d) => d.dateKey === selectedDateKey) ?? null;
  }, [calData.days, selectedDateKey]);

  return (
    <Surface style={{ gap: Spacing.twelve }}>
      {/* Month Navigator */}
      <View style={[ui.row, { justifyContent: 'space-between' }]}>
        <Pressable
          onPress={prevMonth}
          accessibilityRole="button"
          accessibilityLabel="Previous Month"
          hitSlop={10}
          style={styles.calNavBtn}
        >
          <AppText variant="bodyMedium" weight="700" color={p.accent}>
            ‹
          </AppText>
        </Pressable>

        <AppText variant="headline">{monthTitle}</AppText>

        <Pressable
          onPress={nextMonth}
          accessibilityRole="button"
          accessibilityLabel="Next Month"
          hitSlop={10}
          style={styles.calNavBtn}
        >
          <AppText variant="bodyMedium" weight="700" color={p.accent}>
            ›
          </AppText>
        </Pressable>
      </View>

      {/* Summary strip: zero spend days vs active days */}
      <View style={[ui.row, { gap: Spacing.eight, flexWrap: 'wrap' }]}>
        <View style={[styles.calPill, { backgroundColor: p.accentSoft }]}>
          <AppText variant="captionMedium" color={p.accent}>
            {calData.zeroSpendDays} {calData.zeroSpendDays === 1 ? 'zero-spend day' : 'zero-spend days'}
          </AppText>
        </View>
        <View style={[styles.calPill, { backgroundColor: p.backgroundSelected }]}>
          <AppText variant="captionMedium" color={p.textSecondary}>
            {calData.activeSpendDays} active {calData.activeSpendDays === 1 ? 'day' : 'days'}
          </AppText>
        </View>
        <View style={[styles.calPill, { backgroundColor: p.backgroundSelected, marginLeft: 'auto' }]}>
          <AppText variant="captionMedium" color={p.text} tabular>
            {formatMoney(calData.totalSpentMinor, currency)}
          </AppText>
        </View>
      </View>

      {/* Heatmap Color Legend */}
      <View style={[ui.row, { justifyContent: 'space-between', paddingHorizontal: Spacing.four, marginVertical: Spacing.two }]}>
        <View style={[ui.row, { gap: Spacing.eight }]}>
          <View style={[styles.legendDot, { backgroundColor: '#22C55E' }]} />
          <AppText variant="caption" color={p.textSecondary} size={11}>
            Zero / Low
          </AppText>
        </View>
        <View style={[ui.row, { gap: Spacing.eight }]}>
          <View style={[styles.legendDot, { backgroundColor: '#F59E0B' }]} />
          <AppText variant="caption" color={p.textSecondary} size={11}>
            Moderate
          </AppText>
        </View>
        <View style={[ui.row, { gap: Spacing.eight }]}>
          <View style={[styles.legendDot, { backgroundColor: '#EF4444' }]} />
          <AppText variant="caption" color={p.textSecondary} size={11}>
            High spend
          </AppText>
        </View>
      </View>

      {/* Day of Week Headers */}
      <View style={styles.calWeekRow}>
        {WEEKDAYS.map((w, idx) => (
          <View key={idx} style={styles.calHeaderCell}>
            <AppText variant="caption" color={p.textSecondary} size={11}>
              {w}
            </AppText>
          </View>
        ))}
      </View>

      {/* Calendar Grid */}
      <View style={styles.calGrid}>
        {/* Leading empty offset cells */}
        {Array.from({ length: calData.startOffset }).map((_, idx) => (
          <View key={`empty-${idx}`} style={styles.calCell} />
        ))}

        {/* Day Cells */}
        {calData.days.map((day) => {
          const isSelected = selectedDateKey === day.dateKey;
          const ratio = calData.maxDailyMinor > 0 ? day.amountMinor / calData.maxDailyMinor : 0;
          const isDark = p === Colors.dark;

          let cellBg = isDark ? '#1F2521' : p.backgroundSelected;
          let textColor = p.text;
          let cellBorder = 'transparent';

          if (day.isFuture) {
            cellBg = 'transparent';
            textColor = p.textSecondary;
          } else if (day.isZeroSpend) {
            // Zero-spend day: green tint indicating discipline & saved allowance
            cellBg = isDark ? '#143322' : '#E8F5E9';
            textColor = isDark ? '#4ADE80' : '#15803D';
            cellBorder = isDark ? '#1E4C32' : '#C8E6C9';
          } else if (ratio > 0.7) {
            // High spend day: Red
            cellBg = isDark ? '#451A1A' : '#FEE2E2';
            textColor = isDark ? '#FCA5A5' : '#DC2626';
            cellBorder = isDark ? '#7F1D1D' : '#FCA5A5';
          } else if (ratio > 0.35) {
            // Moderate spend day: Yellow / Amber
            cellBg = isDark ? '#3D2F0E' : '#FEF3C7';
            textColor = isDark ? '#FCD34D' : '#D97706';
            cellBorder = isDark ? '#78350F' : '#FDE68A';
          } else {
            // Low spend day: Green
            cellBg = isDark ? '#163824' : '#DCFCE7';
            textColor = isDark ? '#86EFAC' : '#16A34A';
            cellBorder = isDark ? '#225438' : '#BBF7D0';
          }

          return (
            <MotionPressable
              key={day.dateKey}
              disabled={day.isFuture}
              hoverScale={1.04}
              onPress={() => setSelectedDateKey(isSelected ? null : day.dateKey)}
              accessibilityRole="button"
              accessibilityLabel={`${day.dateKey}: ${day.amountMinor > 0 ? formatMoney(day.amountMinor, currency) : 'Zero spend'}`}
              style={[
                styles.calCell,
                {
                  backgroundColor: cellBg,
                  borderColor: isSelected
                    ? p.accent
                    : day.isToday
                    ? p.accent
                    : cellBorder,
                  borderWidth: isSelected ? 2 : day.isToday ? 1.5 : 1,
                  opacity: day.isFuture ? 0.3 : 1,
                },
              ]}
            >
              <View style={styles.calDayNumber}>
                <AppText
                  variant="caption"
                  size={11}
                  weight={day.isToday || isSelected ? '700' : '500'}
                  color={textColor}
                  style={{ textAlign: 'center' }}
                >
                  {day.dayNumber}
                </AppText>
              </View>
              {day.isZeroSpend ? (
                <View style={[styles.zeroDot, { backgroundColor: '#22C55E' }]} />
              ) : null}
            </MotionPressable>
          );
        })}
      </View>

      {/* Selected Day Breakdown Panel */}
      {selectedDay ? (
        <Surface
          style={{
            padding: Spacing.sixteen,
            backgroundColor: selectedDay.isZeroSpend ? p.accentSoft : p.backgroundElement,
            borderColor: selectedDay.isZeroSpend ? p.accentSoft : p.border,
            gap: Spacing.twelve,
          }}
        >
          <View style={[ui.row, { justifyContent: 'space-between' }]}>
            <AppText variant="captionMedium" color={selectedDay.isZeroSpend ? p.accent : p.text}>
              {new Date(selectedDay.dateKey + 'T00:00:00').toLocaleDateString(undefined, {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
              })}
            </AppText>
            <AppText variant="captionMedium" color={selectedDay.isZeroSpend ? p.accent : p.text} tabular>
              {selectedDay.isZeroSpend ? 'Zero-Spend Day' : formatMoney(selectedDay.amountMinor, currency)}
            </AppText>
          </View>

          {selectedDay.isZeroSpend ? (
            <AppText variant="caption" color={p.textSecondary}>
              Zero expenses logged on this day. Great discipline leaving room in your allowance!
            </AppText>
          ) : (
            <View style={{ gap: Spacing.eight }}>
              {selectedDay.items.map((item) => (
                <View key={item.id} style={[ui.row, { gap: Spacing.eight }]}>
                  <CategoryMark category={item.category} size={26} />
                  <AppText variant="captionMedium" style={{ flex: 1 }} numberOfLines={1}>
                    {item.title}
                  </AppText>
                  <AppText variant="caption" tabular>
                    {formatMoney(item.amountMinor, currency)}
                  </AppText>
                </View>
              ))}
            </View>
          )}
        </Surface>
      ) : null}
    </Surface>
  );
}

export const ui = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  gap8: { gap: Spacing.eight },
  gap12: { gap: Spacing.twelve },
  gap16: { gap: Spacing.sixteen },
  column: { gap: Spacing.twelve },
  wrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    gap: Spacing.eight,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: Spacing.twelve,
    paddingVertical: Spacing.eight,
    fontSize: 15,
  },
  chip: {
    height: 36,
    flexShrink: 0,
    paddingHorizontal: Spacing.twelve,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textAction: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
  },
});

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  screenContent: {
    width: '100%',
    maxWidth: 580,
    alignSelf: 'center',
    paddingHorizontal: Spacing.twenty,
    paddingTop: Spacing.sixteen,
    gap: Spacing.twenty,
  },
  screenContentFill: {
    flex: 1,
  },
  screenBody: {
    width: '100%',
    flexDirection: 'column',
    gap: Spacing.sixteen,
  },
  screenBodyFill: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    gap: Spacing.twelve,
  },
  eyebrow: {
    letterSpacing: 1.4,
  },
  surface: {
    padding: Spacing.sixteen,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 18,
    gap: Spacing.twelve,
  },
  button: {
    minHeight: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.sixteen,
    flexDirection: 'row',
    gap: Spacing.eight,
  },
  sectionTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.twelve,
  },
  progressTrack: {
    width: '100%',
    borderRadius: 12,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 12,
  },
  bottomNav: {
    position: 'absolute',
    left: Spacing.sixteen,
    right: Spacing.sixteen,
    height: BOTTOM_NAV_HEIGHT,
    paddingHorizontal: 8,
    flexDirection: 'row',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 22,
    justifyContent: 'flex-start',
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
    elevation: 8,
  },
  tabSlot: {
    flex: 1,
    minWidth: 0,
    height: '100%',
  },
  tab: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    minWidth: 0,
    minHeight: 50,
  },
  tabIconBadge: {
    width: 38,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabContainer: {
    position: 'absolute',
    right: Spacing.twenty,
    width: FLOATING_ADD_SIZE,
    height: FLOATING_ADD_SIZE,
  },
  fab: {
    width: FLOATING_ADD_SIZE,
    height: FLOATING_ADD_SIZE,
    alignSelf: 'flex-end',
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 20,
    elevation: 6,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
  },
  emptyState: {
    paddingHorizontal: Spacing.twenty,
    paddingVertical: Spacing.twentyFour,
    alignItems: 'center',
    gap: Spacing.eight,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 18,
  },
  chartContainer: {
    padding: Spacing.sixteen,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    gap: Spacing.eight,
  },
  barColumn: {
    flex: 1,
    height: '100%',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  bar: {
    width: '100%',
    maxWidth: 14,
    borderRadius: 4,
  },
  barLabelContainer: {
    height: 18,
    marginTop: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calNavBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calPill: {
    minHeight: 36,
    paddingHorizontal: Spacing.eight,
    paddingVertical: Spacing.eight,
    justifyContent: 'center',
    borderRadius: 12,
  },
  calWeekRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  calHeaderCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 2,
  },
  calGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.four,
  },
  calCell: {
    width: '12.8%',
    aspectRatio: 1,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    flexShrink: 0,
  },
  calDayNumber: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  zeroDot: {
    position: 'absolute',
    bottom: 2,
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  chartPeriodRow: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    borderRadius: 14,
    padding: 2,
    gap: 4,
    marginBottom: Spacing.eight,
  },
  chartPeriodBtn: {
    minHeight: 36,
    paddingHorizontal: Spacing.twelve,
    borderRadius: 10,
    justifyContent: 'center',
  },
  peakBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  yAxisColumn: {
    width: 38,
    justifyContent: 'space-between',
    paddingBottom: Spacing.twentyFour,
    paddingRight: 6,
    alignItems: 'flex-end',
  },
  yTickContainer: {
    height: 14,
    justifyContent: 'center',
  },
  gridLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
    opacity: 0.5,
  },
});
