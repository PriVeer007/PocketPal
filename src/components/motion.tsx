import React, { PropsWithChildren, useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  withDelay,
} from 'react-native-reanimated';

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
  const reducedMotion = useReducedMotion();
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
  const reducedMotion = useReducedMotion();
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
  const reducedMotion = useReducedMotion();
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

export function useAnimatedProgress(value: number) {
  const reducedMotion = useReducedMotion();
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
  const reducedMotion = useReducedMotion();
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
  const reducedMotion = useReducedMotion();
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
