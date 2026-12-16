import React, { PropsWithChildren, useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  withDelay,
} from 'react-native-reanimated';
import { Canvas, Circle } from '@shopify/react-native-skia';
import { usePocketPalMotion } from '@/fx/motion-settings';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export const Motion = {
  durations: {
    micro: 180,
    press: 220,
    small: 220,
    card: 820,
    screen: 520,
    progress: 1600,
    chart: 1600,
    collapsible: 450,
    modal: 400,
    legendStagger: 120,
    emphasis: 820,
  },
  stagger: 120,
  entranceOffset: 18,
  easing: {
    in: Easing.inOut(Easing.cubic),
    out: Easing.out(Easing.cubic),
  },
};

export function ScreenMotion({
  children,
  style,
  disableAnimation = false,
  delay = 0,
}: PropsWithChildren<{ style?: object; disableAnimation?: boolean; delay?: number }>) {
  const motion = usePocketPalMotion();
  const reducedMotion = motion.reduced || motion.off;
  const opacity = useSharedValue(reducedMotion || disableAnimation ? 1 : 0);
  const translateY = useSharedValue(reducedMotion || disableAnimation ? 0 : 10);

  useEffect(() => {
    if (reducedMotion || disableAnimation) {
      opacity.value = 1;
      translateY.value = 0;
      return;
    }
    opacity.value = withDelay(
      delay,
      withTiming(1, { duration: Motion.durations.screen, easing: Motion.easing.out })
    );
    translateY.value = withDelay(
      delay,
      withTiming(0, { duration: Motion.durations.screen, easing: Motion.easing.out })
    );
  }, [delay, disableAnimation, opacity, reducedMotion, translateY]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  if (disableAnimation || reducedMotion) {
    return <View style={style}>{children}</View>;
  }
  return <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>;
}

export function MotionEntrance({
  children,
  style,
  delay = 0,
  distance = Motion.entranceOffset,
  disableAnimation = false,
}: PropsWithChildren<{
  style?: object | object[];
  delay?: number;
  distance?: number;
  disableAnimation?: boolean;
}>) {
  const motion = usePocketPalMotion();
  const reducedMotion = motion.reduced || motion.off;
  const opacity = useSharedValue(reducedMotion || disableAnimation ? 1 : 0);
  const translateY = useSharedValue(reducedMotion || disableAnimation ? 0 : distance);

  useEffect(() => {
    if (reducedMotion || disableAnimation) {
      opacity.value = 1;
      translateY.value = 0;
      return;
    }
    opacity.value = withDelay(
      delay,
      withTiming(1, { duration: Motion.durations.card, easing: Motion.easing.out })
    );
    translateY.value = withDelay(
      delay,
      withTiming(0, { duration: Motion.durations.card, easing: Motion.easing.out })
    );
  }, [delay, disableAnimation, distance, opacity, reducedMotion, translateY]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  if (disableAnimation || reducedMotion) {
    return <View style={style}>{children}</View>;
  }
  return <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>;
}

export function MotionSelectedView({
  children,
  active,
  style,
}: PropsWithChildren<{
  active: boolean;
  style?: object | object[];
}>) {
  const motion = usePocketPalMotion();
  const reducedMotion = motion.reduced || motion.off;
  const scale = useSharedValue(active ? 1 : 0.96);
  useEffect(() => {
    scale.value = reducedMotion
      ? (active ? 1 : 0.96)
      : withTiming(active ? 1 : 0.96, {
          duration: Motion.durations.micro,
          easing: Motion.easing.out,
        });
  }, [active, reducedMotion, scale]);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));
  return <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>;
}

export type MoneyEffectKind = 'incoming' | 'outgoing' | 'savings' | 'success';

export function MoneyBurst({
  kind,
}: {
  kind: MoneyEffectKind;
}) {
  const motion = usePocketPalMotion();
  const reducedMotion = motion.reduced || motion.off;
  const progress = useSharedValue(reducedMotion ? 1 : 0);

  useEffect(() => {
    if (reducedMotion) {
      progress.value = 1;
      return;
    }
    progress.value = 0;
    progress.value = withTiming(1, {
      duration: 850,
      easing: Motion.easing.out,
    });
  }, [progress, reducedMotion]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: 1 - progress.value * 0.35,
    transform: [
      { scale: 0.82 + progress.value * 0.18 },
      { translateY: (1 - progress.value) * (kind === 'outgoing' ? 18 : -12) },
    ],
  }));

  const coins = [
    { cx: 76, cy: 12, r: 7 },
    { cx: 112, cy: 38, r: 5 },
    { cx: 132, cy: 82, r: 6 },
    { cx: 104, cy: 124, r: 5 },
    { cx: 48, cy: 124, r: 6 },
    { cx: 20, cy: 82, r: 5 },
    { cx: 40, cy: 38, r: 7 },
  ];
  const accent = kind === 'outgoing' ? '#C47857' : kind === 'savings' ? '#D8B65A' : '#59CA89';

  if (reducedMotion) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          width: 152,
          height: 152,
          alignSelf: 'center',
          zIndex: 20,
        },
        animatedStyle,
      ]}
    >
      <Canvas style={{ width: 152, height: 152 }}>
        {coins.map((coin, index) => (
          <Circle
            key={index}
            cx={coin.cx}
            cy={coin.cy}
            r={coin.r}
            color={index % 2 === 0 ? accent : '#F2D477'}
          />
        ))}
      </Canvas>
    </Animated.View>
  );
}

export function useAnimatedProgress(value: number) {
  const motion = usePocketPalMotion();
  const reducedMotion = motion.reduced || motion.off;
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = reducedMotion
      ? value
      : withTiming(value, { duration: Motion.durations.progress, easing: Motion.easing.in });
  }, [progress, reducedMotion, value]);

  return useAnimatedStyle(() => ({
    transform: [{ scaleX: progress.value }],
  }));
}

export function TactileHeroGlow({
  children,
  style,
}: PropsWithChildren<{ style?: object | object[] }>) {
  const motion = usePocketPalMotion();
  const reducedMotion = motion.reduced || motion.off;
  const glowX = useSharedValue(0);
  const glowY = useSharedValue(0);
  const glowOpacity = useSharedValue(0);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: glowOpacity.value,
    transform: [
      { translateX: glowX.value },
      { translateY: glowY.value },
    ],
  }));

  const updateGlow = (event: { nativeEvent: { locationX: number; locationY: number } }) => {
    if (reducedMotion) return;
    const x = event.nativeEvent.locationX - 90;
    const y = event.nativeEvent.locationY - 90;
    // eslint-disable-next-line react-hooks/immutability -- Reanimated shared values
    glowX.value = withTiming(Math.max(-32, Math.min(32, x * 0.12)), {
      duration: Motion.durations.micro,
      easing: Motion.easing.out,
    });
    // eslint-disable-next-line react-hooks/immutability -- Reanimated shared values
    glowY.value = withTiming(Math.max(-24, Math.min(24, y * 0.12)), {
      duration: Motion.durations.micro,
      easing: Motion.easing.out,
    });
  };

  return (
    <View
      style={style}
      onTouchStart={(event) => {
        if (reducedMotion) return;
        // eslint-disable-next-line react-hooks/immutability -- Reanimated shared values
        glowOpacity.value = withTiming(0.18, { duration: Motion.durations.micro });
        updateGlow(event);
      }}
      onTouchMove={updateGlow}
      onTouchEnd={() => {
        // eslint-disable-next-line react-hooks/immutability -- Reanimated shared values
        glowOpacity.value = withTiming(0, { duration: 260 });
        // eslint-disable-next-line react-hooks/immutability -- Reanimated shared values
        glowX.value = withTiming(0, { duration: 260 });
        // eslint-disable-next-line react-hooks/immutability -- Reanimated shared values
        glowY.value = withTiming(0, { duration: 260 });
      }}
    >
      {children}
      {!reducedMotion ? (
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              width: 180,
              height: 180,
              borderRadius: 90,
              left: 24,
              top: 12,
              backgroundColor: 'rgba(255, 255, 255, 0.16)',
            },
            animatedStyle,
          ]}
        />
      ) : null}
    </View>
  );
}

export function MotionProgress({
  value,
  style,
}: {
  value: number;
  style?: object;
}) {
  const animatedStyle = useAnimatedProgress(value);
  return <Animated.View style={[style, animatedStyle]} />;
}

export function MotionBar({
  height,
  style,
  animateFromZero = false,
}: {
  height: number;
  style?: object | object[];
  animateFromZero?: boolean;
}) {
  const motion = usePocketPalMotion();
  const reducedMotion = motion.reduced || motion.off;
  const animatedHeight = useSharedValue(animateFromZero ? 3 : height);

  useEffect(() => {
    animatedHeight.value = reducedMotion
      ? height
      : withTiming(height, { duration: Motion.durations.chart, easing: Motion.easing.in });
  }, [animatedHeight, height, reducedMotion]);

  const animatedStyle = useAnimatedStyle(() => ({
    height: animatedHeight.value,
  }));

  return <Animated.View style={[style, animatedStyle]} />;
}

export function MotionPressable({
  children,
  onPress,
  onPressIn,
  onPressOut,
  onHoverIn,
  onHoverOut,
  hoverScale = 1,
  disabled,
  accessibilityRole,
  accessibilityLabel,
  accessibilityState,
  hitSlop,
  style,
}: PropsWithChildren<{
  onPress?: () => void;
  onPressIn?: () => void;
  onPressOut?: () => void;
  onHoverIn?: () => void;
  onHoverOut?: () => void;
  hoverScale?: number;
  disabled?: boolean;
  accessibilityRole?: 'button' | 'tab';
  accessibilityLabel?: string;
  accessibilityState?: object;
  hitSlop?: number;
  style?: object | object[];
}>) {
  const motion = usePocketPalMotion();
  const reducedMotion = motion.reduced || motion.off;
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const pressIn = () => {
    if (!disabled) {
      // eslint-disable-next-line react-hooks/immutability -- Reanimated shared value
      scale.value = reducedMotion
        ? 1
        : withTiming(0.97, { duration: Motion.durations.press });
    }
    onPressIn?.();
  };

  const pressOut = () => {
    if (!disabled) {
      // eslint-disable-next-line react-hooks/immutability -- Reanimated shared value
      scale.value = reducedMotion
        ? 1
        : withTiming(1, { duration: Motion.durations.press });
    }
    onPressOut?.();
  };

  const hoverIn = () => {
    if (!disabled) {
      // eslint-disable-next-line react-hooks/immutability -- Reanimated shared value
      scale.value = reducedMotion
        ? 1
        : withTiming(hoverScale, { duration: Motion.durations.micro });
    }
    onHoverIn?.();
  };

  const hoverOut = () => {
    if (!disabled) {
      // eslint-disable-next-line react-hooks/immutability -- Reanimated shared value
      scale.value = reducedMotion
        ? 1
        : withTiming(1, { duration: Motion.durations.micro });
    }
    onHoverOut?.();
  };

  return (
    <AnimatedPressable
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={accessibilityState}
      disabled={disabled}
      hitSlop={hitSlop}
      onPress={onPress}
      onPressIn={pressIn}
      onPressOut={pressOut}
      onHoverIn={hoverIn}
      onHoverOut={hoverOut}
      style={[style, animatedStyle]}
    >
      {children}
    </AnimatedPressable>
  );
}
