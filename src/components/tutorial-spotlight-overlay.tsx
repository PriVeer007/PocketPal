import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, usePathname } from 'expo-router';
import Svg, { Path } from 'react-native-svg';
import { ActionButton, AppText, GlassBlurView, ProgressBar, usePalette, useThemeMode, useVisualStyle } from '@/components/app-ui';
import {
  clearTutorialTargets,
  ensureTutorialTargetVisible,
  getTutorialTargetShape,
  isTutorialTargetVisible,
  measureTutorialTarget,
  notifyTutorialRouteStable,
  refreshTutorialTargets,
  subscribeTutorialRouteStable,
  subscribeTutorialTargets,
  toOverlayRect,
  calculateTooltipPlacement,
  createSpotlightHolePath,
  createSpotlightMaskPath,
  type SpotlightRect,
} from '@/tutorial-spotlight.mjs';
import {
  getActiveTutorialStepIndex,
  getTutorialStep,
  getTutorialSteps,
  getTutorialTargetForRoute,
  isTutorialActionCompleted,
  isTutorialStepReady,
  markTutorialAction,
  setActiveTutorialStep,
  subscribeActiveTutorialStep,
  subscribeTutorialActions,
} from '@/tutorial-state-machine.mjs';
import { useFinance } from '@/store';

function isUsableRect(rect: SpotlightRect | null): rect is SpotlightRect {
  return Boolean(rect && rect.width > 0 && rect.height > 0);
}

function measureInWindow(node: React.ComponentRef<typeof View> | null) {
  return new Promise<SpotlightRect | null>((resolve) => {
    if (!node) {
      resolve(null);
      return;
    }
    node.measureInWindow((x, y, width, height) => {
      resolve(width > 0 && height > 0 ? { x, y, width, height } : null);
    });
  });
}

export function TutorialSpotlightOverlay() {
  const p = usePalette();
  const mode = useThemeMode();
  const glass = useVisualStyle() === 'glass';
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const pathname = usePathname();
  const { finishTutorial, setTutorialStep } = useFinance();
  const rootRef = useRef<React.ComponentRef<typeof View>>(null);
  const pathnameRef = useRef(pathname);
  const [overlayFrame, setOverlayFrame] = useState<SpotlightRect | null>(null);
  const [stepIndex, setStepIndex] = useState(getActiveTutorialStepIndex());
  const [stableRoute, setStableRoute] = useState(pathname);
  const [target, setTarget] = useState<SpotlightRect | null>(null);
  const [targetMissing, setTargetMissing] = useState(false);
  const [panelHeight, setPanelHeight] = useState(0);
  const [actionRevision, setActionRevision] = useState(0);
  const [finishError, setFinishError] = useState('');
  const transitionLock = useRef(false);
  const finishing = useRef(false);
  const targetReady = useRef(false);
  const targetSyncing = useRef<string | null>(null);
  const tutorialSteps = getTutorialSteps();
  const step = getTutorialStep(stepIndex);
  const targetId = getTutorialTargetForRoute(step, pathname);
  const routeStable = stableRoute === pathname;

  const measureOverlay = useCallback(() => {
    void measureInWindow(rootRef.current).then((frame) => {
      if (frame) setOverlayFrame(frame);
    });
  }, []);

  useLayoutEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);
  useEffect(() => subscribeActiveTutorialStep(setStepIndex), []);
  useEffect(() => subscribeTutorialRouteStable((route) => {
    if (route === pathnameRef.current) setStableRoute(route);
  }), []);
  useEffect(() => {
    if (step.route !== pathname && step.expectedRoute !== pathname) return;
    const frame = requestAnimationFrame(() => setStableRoute(pathname));
    return () => cancelAnimationFrame(frame);
  }, [pathname, step.expectedRoute, step.route]);
  useEffect(() => {
    transitionLock.current = false;
  }, [stepIndex]);
  useEffect(() => subscribeTutorialActions(() => setActionRevision((value) => value + 1)), []);
  useEffect(() => {
    const frame = requestAnimationFrame(measureOverlay);
    return () => cancelAnimationFrame(frame);
  }, [measureOverlay, windowWidth, windowHeight]);

  const syncTarget = useCallback(async (currentTargetId: string | null) => {
    if (stableRoute !== pathname) {
      targetReady.current = false;
      setTarget(null);
      setTargetMissing(false);
      return;
    }
    if (!currentTargetId || !overlayFrame) {
      targetReady.current = false;
      setTarget(null);
      setTargetMissing(false);
      return;
    }

    const syncKey = `${stepIndex}:${pathname}:${currentTargetId}`;
    if (targetSyncing.current === syncKey) return;
    targetSyncing.current = syncKey;
    targetReady.current = false;
    setTarget(null);
    setTargetMissing(false);
    try {
      await ensureTutorialTargetVisible(pathname, currentTargetId);
      const measured = await measureTutorialTarget(currentTargetId, pathname);
      if (
        stepIndex !== getActiveTutorialStepIndex() ||
        getTutorialTargetForRoute(getTutorialStep(stepIndex), pathname) !== currentTargetId
      ) return;
      const usable = isUsableRect(measured) && isTutorialTargetVisible(measured, {
        x: overlayFrame.x,
        y: overlayFrame.y,
        width: overlayFrame.width,
        height: overlayFrame.height,
      });
      targetReady.current = usable;
      setTarget(usable ? measured : null);
      setTargetMissing(!usable);
    } catch (error: unknown) {
      targetReady.current = false;
      setTarget(null);
      setTargetMissing(true);
      console.error('Could not position the PocketPal tutorial spotlight.', error);
    } finally {
      if (targetSyncing.current === syncKey) targetSyncing.current = null;
    }
  }, [overlayFrame, pathname, stableRoute, stepIndex]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      void syncTarget(targetId);
    });
    const unsubscribe = subscribeTutorialTargets((changedId, rect) => {
      if (changedId !== targetId) return;
      if (targetReady.current) {
        if (isUsableRect(rect)) {
          setTarget(rect);
          setTargetMissing(!toOverlayRect(rect, overlayFrame));
        } else {
          setTarget(null);
          setTargetMissing(true);
          targetReady.current = false;
        }
      } else if (rect && targetSyncing.current !== `${stepIndex}:${pathname}:${targetId}`) {
        void syncTarget(targetId);
      }
    });
    return () => {
      cancelAnimationFrame(frame);
      unsubscribe();
    };
  }, [overlayFrame, step, stepIndex, targetId, pathname, stableRoute, syncTarget]);

  useEffect(() => {
    if (
      targetMissing &&
      step.action === 'delete-demo-goal' &&
      pathname === '/goals'
    ) {
      markTutorialAction('delete-demo-goal');
    }
  }, [pathname, step.action, targetMissing]);

  const transitionTo = useCallback((nextIndex: number) => {
    if (transitionLock.current || finishing.current) return;
    const bounded = Math.max(0, Math.min(tutorialSteps.length - 1, nextIndex));
    if (bounded === stepIndex) return;
    transitionLock.current = true;
    const next = getTutorialStep(bounded);
    setActiveTutorialStep(bounded);
    void setTutorialStep(bounded + 1).catch((error: unknown) => {
      console.error('Could not save PocketPal tutorial progress.', error);
    });
    if (next.route !== pathname) {
      const modalRoutes = new Set(['/add', '/edit', '/income-edit', '/goal-create', '/goal-add', '/goal-withdraw']);
      if (modalRoutes.has(next.route)) router.push(next.route as never);
      else router.replace(next.route as never);
    }
  }, [pathname, setTutorialStep, stepIndex, tutorialSteps.length]);

  useEffect(() => {
    if (!step.expectedRoute) return;
    const ready = isTutorialStepReady(step, step.action ? isTutorialActionCompleted(step.action) : false, pathname);
    if (!ready || stepIndex >= tutorialSteps.length - 1) return;
    if (stableRoute !== pathname && step.expectedRoute !== pathname) return;
    transitionTo(stepIndex + 1);
  }, [actionRevision, pathname, stableRoute, step, stepIndex, transitionTo, tutorialSteps.length]);

  const finish = useCallback((status: 'completed' | 'skipped') => {
    if (finishing.current) return;
    finishing.current = true;
    setFinishError('');
    void finishTutorial(status).then(() => {
      clearTutorialTargets();
      router.replace('/');
    }).catch((error: unknown) => {
      finishing.current = false;
      setFinishError(error instanceof Error ? error.message : 'Please try finishing the tutorial again.');
      console.error('Could not finish the PocketPal tutorial.', error);
    });
  }, [finishTutorial]);

  const back = useCallback(() => {
    if (stableRoute !== pathname) return;
    if (stepIndex <= 0) {
      finish('skipped');
      return;
    }
    transitionTo(stepIndex - 1);
  }, [finish, pathname, stableRoute, stepIndex, transitionTo]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      back();
      return true;
    });
    return () => subscription.remove();
  }, [back]);

  const retryTarget = useCallback(() => {
    if (stableRoute !== pathname) {
      const stepRoutes = [step.route, step.expectedRoute, ...(step.targetRoutes ?? []).map((targetRoute) => targetRoute.route)];
      if (!stepRoutes.includes(pathname)) {
        router.replace(step.route as never);
        return;
      }
      notifyTutorialRouteStable(pathname);
      refreshTutorialTargets(pathname, targetId);
      if (targetId) void syncTarget(targetId);
      return;
    }
    if (!targetId) {
      router.replace(step.route as never);
      return;
    }
    refreshTutorialTargets(pathname, targetId);
    void syncTarget(targetId);
  }, [pathname, stableRoute, step, syncTarget, targetId]);

  const visibleTarget = useMemo(
    () => target && overlayFrame ? toOverlayRect(target, overlayFrame) : null,
    [overlayFrame, target]
  );
  const shape = targetId ? getTutorialTargetShape(targetId, pathname) : null;
  const overlayWidth = overlayFrame?.width ?? windowWidth;
  const overlayHeight = overlayFrame?.height ?? windowHeight;
  const bounds = {
    left: Math.max(8, insets.left - (overlayFrame?.x ?? 0)),
    right: Math.max(8, overlayWidth - insets.right - (overlayFrame?.x ?? 0)),
    top: Math.max(8, insets.top - (overlayFrame?.y ?? 0)),
    bottom: Math.max(8, overlayHeight - insets.bottom - (overlayFrame?.y ?? 0)),
  };
  const panelWidth = Math.max(0, Math.min(560, overlayWidth - 24));
  const fallbackTarget: SpotlightRect = {
    x: bounds.left,
    y: bounds.top + (bounds.bottom - bounds.top) * 0.4,
    width: 0,
    height: 0,
  };
  const placement = calculateTooltipPlacement(
    visibleTarget ?? fallbackTarget,
    panelWidth,
    panelHeight || Math.min(210, (bounds.bottom - bounds.top) * 0.32),
    bounds,
    12
  );

  const actionCompleted = step.action ? isTutorialActionCompleted(step.action) : false;
  const stepReady = isTutorialStepReady(step, actionCompleted, pathname);
  const stepTargetReady = (!step.target && !step.targetRoutes?.length) || Boolean(visibleTarget);
  const canContinue = routeStable && stepTargetReady &&
    (step.type === 'informational' || (stepReady && !step.expectedRoute));
  const showRecovery = !routeStable || targetMissing || (Boolean(step.target || step.targetRoutes?.length) && !targetId);

  const continueTour = () => {
    if (!canContinue) return;
    if (stepIndex >= tutorialSteps.length - 1) {
      finish('completed');
      return;
    }
    transitionTo(stepIndex + 1);
  };

  const holePath = visibleTarget
    ? createSpotlightHolePath(visibleTarget, shape?.shape, shape?.radius)
    : '';
  const maskPath = createSpotlightMaskPath(
    visibleTarget,
    overlayWidth,
    overlayHeight,
    shape?.shape,
    shape?.radius
  );

  return (
    <View
      ref={rootRef}
      collapsable={false}
      pointerEvents="box-none"
      onLayout={measureOverlay}
      style={[
        StyleSheet.absoluteFill,
        Platform.OS === 'web' ? ({ position: 'fixed' } as ViewStyle) : null,
      ]}
    >
      <Svg
        width={overlayWidth}
        height={overlayHeight}
        viewBox={`0 0 ${overlayWidth} ${overlayHeight}`}
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
      >
        <Path d={maskPath} fill="rgba(8,12,10,0.58)" fillRule="evenodd" />
        {holePath ? (
          <Path
            d={holePath}
            fill="none"
            stroke={p.accent}
            strokeWidth={2}
          />
        ) : null}
      </Svg>

      {visibleTarget ? (
        <>
          <View pointerEvents="auto" style={[styles.touchBlocker, { left: 0, right: 0, top: 0, height: visibleTarget.y }]} />
          <View pointerEvents="auto" style={[styles.touchBlocker, {
            left: 0,
            right: 0,
            top: visibleTarget.y + visibleTarget.height,
            bottom: 0,
          }]} />
          <View pointerEvents="auto" style={[styles.touchBlocker, {
            left: 0,
            top: visibleTarget.y,
            width: visibleTarget.x,
            height: visibleTarget.height,
          }]} />
          <View pointerEvents="auto" style={[styles.touchBlocker, {
            left: visibleTarget.x + visibleTarget.width,
            right: 0,
            top: visibleTarget.y,
            height: visibleTarget.height,
          }]} />
        </>
      ) : (
        <View pointerEvents="auto" style={[styles.touchBlocker, StyleSheet.absoluteFill]} />
      )}

      <View
        onLayout={(event) => {
          const nextHeight = event.nativeEvent.layout.height;
          if (Math.abs(nextHeight - panelHeight) > 1) setPanelHeight(nextHeight);
        }}
        pointerEvents="auto"
        style={[styles.panel, {
          left: placement.left,
          top: placement.top,
          width: panelWidth,
          maxHeight: placement.maxHeight,
          backgroundColor: p.backgroundElement,
          borderColor: p.border,
          overflow: glass ? 'hidden' : 'visible',
        }]}
      >
        {glass ? (
          <GlassBlurView
            pointerEvents="none"
            intensity={22}
            tint={mode === 'dark' ? 'dark' : 'light'}
            style={StyleSheet.absoluteFill}
          />
        ) : null}
        <View style={styles.progressHeader}>
          <AppText variant="caption" color={p.accent}>{stepIndex + 1} / {tutorialSteps.length}</AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Skip Tutorial"
            hitSlop={8}
            onPress={() => finish('skipped')}
          >
            <AppText variant="captionMedium" color={p.textSecondary}>Skip Tour</AppText>
          </Pressable>
        </View>
        <ProgressBar value={(stepIndex + 1) / tutorialSteps.length} height={5} />
        <ScrollView
          bounces={false}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.panelText}
          nestedScrollEnabled
          style={styles.panelScroll}
        >
          <AppText variant="headline">{step.title}</AppText>
          <AppText variant="caption" color={p.textSecondary}>{step.instruction}</AppText>
          {finishError ? <AppText variant="caption" color={p.warning}>{finishError}</AppText> : null}
          {step.expectedRoute && !stepReady ? (
            <AppText variant="caption" color={p.textSecondary}>
              Complete the highlighted action and wait for the destination screen to open.
            </AppText>
          ) : null}
          {showRecovery ? (
            <Pressable accessibilityRole="button" onPress={retryTarget} style={styles.recovery}>
              <AppText variant="captionMedium" color={p.accent}>
                {!routeStable ? 'Retry screen positioning' : targetId ? 'Retry spotlight measurement' : 'Return to this tutorial screen'}
              </AppText>
            </Pressable>
          ) : null}
        </ScrollView>
        <View style={styles.actions}>
          <View style={{ flex: 1 }}>
            <ActionButton label="Back" variant="quiet" disabled={stepIndex === 0 || !routeStable} onPress={back} />
          </View>
          <View style={{ flex: 1 }}>
            <ActionButton
              label={stepIndex === tutorialSteps.length - 1 ? 'Finish Tutorial' : step.expectedRoute ? 'Opening…' : step.type === 'informational' ? 'Next' : 'Continue'}
              onPress={continueTour}
              disabled={!canContinue}
            />
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  touchBlocker: { position: 'absolute', backgroundColor: 'transparent' },
  panel: {
    position: 'absolute',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 18,
    padding: 12,
    gap: 8,
  },
  progressHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  panelText: { gap: 6, paddingBottom: 2 },
  panelScroll: { flexShrink: 1 },
  actions: { flexDirection: 'row', gap: 8 },
  recovery: { minHeight: 36, justifyContent: 'center' },
});
