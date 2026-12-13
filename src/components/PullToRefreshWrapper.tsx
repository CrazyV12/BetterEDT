import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  PanResponder,
  Platform,
  StyleSheet,
  View,
} from 'react-native';
import { AppTheme } from '../theme/theme';
import { SamsungRefreshIndicator } from './SamsungRefreshHeader';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

function isTouchPullSupported(): boolean {
  if (Platform.OS !== 'web') return true;
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(pointer: coarse)').matches;
}

const PULL_THRESHOLD = 66;
const MAX_PULL_DISTANCE = 96;
const REFRESH_REST_OFFSET = 48;

interface PullToRefreshWrapperProps {
  children: React.ReactNode;
  theme: AppTheme;
  isRefreshing: boolean;
  onRefresh: () => void;
  /** Optional ref checked synchronously in PanResponder so inner lists never need to re-render */
  enabledRef?: React.RefObject<boolean>;
}

/**
 * 120 FPS vertical-only Samsung One UI pull-to-refresh wrapper.
 * Uses GPU-accelerated `translateY` (`useNativeDriver: true`) with ZERO layout thrashing
 * and ZERO per-frame JS state updates while dragging.
 */
export function PullToRefreshWrapper({
  children,
  theme,
  isRefreshing,
  onRefresh,
  enabledRef,
}: PullToRefreshWrapperProps) {
  const pullY = useRef(new Animated.Value(0)).current;
  const readyRef = useRef(false);
  const [readyToRelease, setReadyToRelease] = useState(false);

  const stateRef = useRef({ onRefresh, isRefreshing, enabledRef });
  stateRef.current = { onRefresh, isRefreshing, enabledRef };

  useEffect(() => {
    if (isRefreshing) {
      readyRef.current = false;
      setReadyToRelease(false);
      Animated.timing(pullY, {
        toValue: REFRESH_REST_OFFSET,
        duration: 180,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }).start();
    } else {
      Animated.timing(pullY, {
        toValue: 0,
        duration: 200,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }).start();
    }
  }, [isRefreshing, pullY]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_, gs) => {
          if (!isTouchPullSupported()) return false;
          const { isRefreshing: busy, enabledRef: canPullRef } =
            stateRef.current;
          if (busy) return false;
          if (canPullRef && !canPullRef.current) return false;
          return gs.dy > 14 && Math.abs(gs.dy) > Math.abs(gs.dx) * 1.5;
        },
        onPanResponderMove: (_, gs) => {
          const damped = Math.min(MAX_PULL_DISTANCE, Math.max(0, gs.dy * 0.54));
          pullY.setValue(damped);

          // Update React state at most ONCE when crossing the release threshold
          const isReady = damped >= PULL_THRESHOLD;
          if (isReady !== readyRef.current) {
            readyRef.current = isReady;
            setReadyToRelease(isReady);
          }
        },
        onPanResponderRelease: (_, gs) => {
          const damped = Math.max(0, gs.dy * 0.54);
          readyRef.current = false;
          setReadyToRelease(false);

          if (damped >= PULL_THRESHOLD) {
            stateRef.current.onRefresh();
          } else {
            Animated.timing(pullY, {
              toValue: 0,
              duration: 190,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: USE_NATIVE_DRIVER,
            }).start();
          }
        },
        onPanResponderTerminate: () => {
          readyRef.current = false;
          setReadyToRelease(false);
          if (!stateRef.current.isRefreshing) {
            Animated.timing(pullY, {
              toValue: 0,
              duration: 180,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: USE_NATIVE_DRIVER,
            }).start();
          }
        },
      }),
    [pullY],
  );

  return (
    <View style={styles.root} {...panResponder.panHandlers}>
      {/* Fixed-height overlay header revealed smoothly behind GPU-translated body */}
      <View style={styles.indicatorLayer} pointerEvents="none">
        <SamsungRefreshIndicator
          pullY={pullY}
          pullThreshold={PULL_THRESHOLD}
          isRefreshing={isRefreshing}
          readyToRelease={readyToRelease}
          theme={theme}
        />
      </View>

      <Animated.View
        style={[
          styles.body,
          { backgroundColor: theme.bg, transform: [{ translateY: pullY }] },
        ]}
      >
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    overflow: 'hidden',
  },
  indicatorLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: REFRESH_REST_OFFSET,
    justifyContent: 'center',
  },
  body: {
    flex: 1,
  },
});
