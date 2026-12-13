import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';
import { AppTheme } from '../theme/theme';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

interface SamsungRefreshIndicatorProps {
  /** Native-driven Animated.Value representing pull distance in px (0..104) */
  pullY: Animated.Value;
  pullThreshold: number;
  isRefreshing: boolean;
  readyToRelease: boolean;
  theme: AppTheme;
}

/**
 * 120 FPS Samsung One UI-inspired 4-dot orbital refresh indicator.
 * All transforms and opacities run 100% on the native UI thread via `useNativeDriver: true`
 * with zero per-frame JS re-renders.
 */
export const SamsungRefreshIndicator = React.memo(
  function SamsungRefreshIndicator({
    pullY,
    pullThreshold,
    isRefreshing,
    readyToRelease,
    theme,
  }: SamsungRefreshIndicatorProps) {
    const spinAnim = useRef(new Animated.Value(0)).current;
    const pulseAnim = useRef(new Animated.Value(1)).current;

    useEffect(() => {
      if (isRefreshing) {
        spinAnim.setValue(0);
        const spinLoop = Animated.loop(
          Animated.timing(spinAnim, {
            toValue: 1,
            duration: 950,
            easing: Easing.linear,
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
        );
        const pulseLoop = Animated.loop(
          Animated.sequence([
            Animated.timing(pulseAnim, {
              toValue: 0.74,
              duration: 475,
              easing: Easing.inOut(Easing.ease),
              useNativeDriver: USE_NATIVE_DRIVER,
            }),
            Animated.timing(pulseAnim, {
              toValue: 1,
              duration: 475,
              easing: Easing.inOut(Easing.ease),
              useNativeDriver: USE_NATIVE_DRIVER,
            }),
          ]),
        );
        spinLoop.start();
        pulseLoop.start();
        return () => {
          spinLoop.stop();
          pulseLoop.stop();
        };
      }
      spinAnim.stopAnimation();
      pulseAnim.setValue(1);
      return undefined;
    }, [isRefreshing, pulseAnim, spinAnim]);

    const containerOpacity = pullY.interpolate({
      inputRange: [0, 12, pullThreshold * 0.7],
      outputRange: [0, 0.25, 1],
      extrapolate: 'clamp',
    });

    const pullScale = pullY.interpolate({
      inputRange: [0, pullThreshold],
      outputRange: [0.55, 1],
      extrapolate: 'clamp',
    });

    const pullRotate = pullY.interpolate({
      inputRange: [0, pullThreshold],
      outputRange: ['0deg', '180deg'],
      extrapolate: 'clamp',
    });

    const spinRotate = spinAnim.interpolate({
      inputRange: [0, 1],
      outputRange: ['0deg', '360deg'],
    });

    const dotSpreadPos = pullY.interpolate({
      inputRange: [0, pullThreshold],
      outputRange: [0, 7.5],
      extrapolate: 'clamp',
    });

    const dotSpreadNeg = pullY.interpolate({
      inputRange: [0, pullThreshold],
      outputRange: [0, -7.5],
      extrapolate: 'clamp',
    });

    const [c0, c1, c2, c3] = theme.refreshDots;

    const statusLabel = isRefreshing
      ? 'Actualisation…'
      : readyToRelease
      ? 'Relâcher pour actualiser'
      : 'Tirer pour actualiser';

    return (
      <Animated.View
        pointerEvents="none"
        style={[styles.container, { opacity: isRefreshing ? 1 : containerOpacity }]}
      >
        <Animated.View
          style={[
            styles.orbitBox,
            {
              transform: [
                { rotate: isRefreshing ? spinRotate : pullRotate },
                { scale: isRefreshing ? pulseAnim : pullScale },
              ],
            },
          ]}
        >
          <Animated.View
            style={[
              styles.dot,
              {
                backgroundColor: c0,
                transform: [{ translateY: isRefreshing ? -7.5 : dotSpreadNeg }],
              },
            ]}
          />
          <Animated.View
            style={[
              styles.dot,
              {
                backgroundColor: c1,
                transform: [{ translateX: isRefreshing ? 7.5 : dotSpreadPos }],
              },
            ]}
          />
          <Animated.View
            style={[
              styles.dot,
              {
                backgroundColor: c2,
                transform: [{ translateY: isRefreshing ? 7.5 : dotSpreadPos }],
              },
            ]}
          />
          <Animated.View
            style={[
              styles.dot,
              {
                backgroundColor: c3,
                transform: [{ translateX: isRefreshing ? -7.5 : dotSpreadNeg }],
              },
            ]}
          />
        </Animated.View>
        <Text style={[styles.label, { color: theme.textSecondary }]}>
          {statusLabel}
        </Text>
      </Animated.View>
    );
  },
);

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    height: 46,
  },
  orbitBox: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    position: 'absolute',
    width: 5.5,
    height: 5.5,
    borderRadius: 3,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
});
