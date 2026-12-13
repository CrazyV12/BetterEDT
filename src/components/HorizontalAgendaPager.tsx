import React, {
  forwardRef,
  useCallback,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Animated,
  Easing,
  LayoutChangeEvent,
  PanResponder,
  Platform,
  StyleSheet,
  View,
} from 'react-native';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';
import {
  addDaysToDateKey,
  diffDaysBetweenDateKeys,
} from '../utils/dateUtils';

export interface HorizontalAgendaPagerHandle {
  slidePrev: () => void;
  slideNext: () => void;
}

interface HorizontalAgendaPagerProps {
  /** Current centered anchor dateKey (Monday of week for WeekView, dayKey for DayView) */
  currentDateKey: string;
  /** Number of days per page (7 for WeekView, 1 for DayView) */
  stepDays: number;
  /** Renders the page for a specific dateKey (stable props across swipes for zero re-renders) */
  renderPage: (dateKey: string) => React.ReactNode;
  /** Called once the slide animation finishes committing to previous (-1) or next (+1) */
  onNavigate: (delta: -1 | 1) => void;
}

/**
 * Flicker-free infinite horizontal pager:
 * Each page lives at a fixed virtual coordinate `left = pageIndex * pageWidth` and is keyed by
 * its actual `dateKey`. When a swipe finishes, `translateX` NEVER resets backwards — the destination
 * panel stays mounted at the exact same screen pixels, completely eliminating any 1-frame flash.
 */
export const HorizontalAgendaPager = forwardRef<
  HorizontalAgendaPagerHandle,
  HorizontalAgendaPagerProps
>(function HorizontalAgendaPager(
  { currentDateKey, stepDays, renderPage, onNavigate },
  ref,
) {
  const [pageWidth, setPageWidth] = useState(0);
  const originDateKeyRef = useRef(currentDateKey);
  const translateX = useRef(new Animated.Value(0)).current;
  const currentTranslateRef = useRef(0);
  const isAnimatingRef = useRef(false);
  const widthRef = useRef(0);
  const onNavigateRef = useRef(onNavigate);
  onNavigateRef.current = onNavigate;

  const pageIndex = Math.round(
    diffDaysBetweenDateKeys(originDateKeyRef.current, currentDateKey) /
      stepDays,
  );
  const pageIndexRef = useRef(pageIndex);
  pageIndexRef.current = pageIndex;

  // Only reposition translateX when an EXTERNAL date jump happens (e.g. "Aujourd'hui" button)
  // or when viewport width changes. After a normal swipe, currentTranslateRef is ALREADY at targetX!
  useLayoutEffect(() => {
    if (pageWidth <= 0) return;
    widthRef.current = pageWidth;
    const expectedX = -pageIndex * pageWidth;
    if (Math.abs(currentTranslateRef.current - expectedX) > 0.5) {
      currentTranslateRef.current = expectedX;
      translateX.setValue(expectedX);
    }
    isAnimatingRef.current = false;
  }, [pageIndex, pageWidth, translateX]);

  const animateToDelta = useCallback(
    (delta: -1 | 0 | 1, currentDx = 0) => {
      const w = widthRef.current;
      if (w <= 0) return;

      isAnimatingRef.current = true;
      const baseIndex = pageIndexRef.current;
      const targetIndex = baseIndex + delta;
      const targetX = -targetIndex * w;
      const startX = -baseIndex * w + currentDx;
      const remainingRatio = Math.min(1, Math.abs(targetX - startX) / w);
      const duration = Math.round(125 + remainingRatio * 125);

      Animated.timing(translateX, {
        toValue: targetX,
        duration,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }).start(({ finished }) => {
        if (!finished) {
          isAnimatingRef.current = false;
          return;
        }
        currentTranslateRef.current = targetX;
        if (delta !== 0) {
          onNavigateRef.current(delta);
        } else {
          isAnimatingRef.current = false;
        }
      });
    },
    [translateX],
  );

  useImperativeHandle(
    ref,
    () => ({
      slidePrev: () => {
        if (!isAnimatingRef.current && widthRef.current > 0) {
          animateToDelta(-1, 0);
        }
      },
      slideNext: () => {
        if (!isAnimatingRef.current && widthRef.current > 0) {
          animateToDelta(1, 0);
        }
      },
    }),
    [animateToDelta],
  );

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_, gs) => {
          if (isAnimatingRef.current || widthRef.current <= 0) return false;
          const absDx = Math.abs(gs.dx);
          const absDy = Math.abs(gs.dy);
          return absDx > 10 && absDx > absDy * 1.25;
        },
        onPanResponderMove: (_, gs) => {
          const w = widthRef.current;
          if (w <= 0) return;
          const clampedDx = Math.max(-w, Math.min(w, gs.dx));
          const x = -pageIndexRef.current * w + clampedDx;
          currentTranslateRef.current = x;
          translateX.setValue(x);
        },
        onPanResponderRelease: (_, gs) => {
          const w = widthRef.current;
          if (w <= 0) return;
          const clampedDx = Math.max(-w, Math.min(w, gs.dx));
          const distanceThreshold = w * 0.22;

          if (
            clampedDx < -distanceThreshold ||
            (clampedDx < -22 && gs.vx < -0.35)
          ) {
            animateToDelta(1, clampedDx);
          } else if (
            clampedDx > distanceThreshold ||
            (clampedDx > 22 && gs.vx > 0.35)
          ) {
            animateToDelta(-1, clampedDx);
          } else {
            animateToDelta(0, clampedDx);
          }
        },
        onPanResponderTerminate: () => {
          if (widthRef.current > 0) {
            animateToDelta(0, 0);
          }
        },
      }),
    [animateToDelta, translateX],
  );

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w > 0 && w !== pageWidth) {
      widthRef.current = w;
      const expectedX = -pageIndexRef.current * w;
      currentTranslateRef.current = expectedX;
      translateX.setValue(expectedX);
      setPageWidth(w);
    }
  };

  const slots = useMemo(
    () => [
      {
        idx: pageIndex - 1,
        dateKey: addDaysToDateKey(currentDateKey, -stepDays),
      },
      {
        idx: pageIndex,
        dateKey: currentDateKey,
      },
      {
        idx: pageIndex + 1,
        dateKey: addDaysToDateKey(currentDateKey, stepDays),
      },
    ],
    [currentDateKey, pageIndex, stepDays],
  );

  return (
    <View
      style={[
        styles.viewport,
        Platform.OS === 'web' && ({ userSelect: 'none' } as object),
      ]}
      onLayout={handleLayout}
      {...panResponder.panHandlers}
    >
      {pageWidth > 0 && (
        <Animated.View
          style={[
            styles.track,
            {
              transform: [{ translateX }],
            },
          ]}
        >
          {slots.map((slot) => (
            <View
              key={slot.dateKey}
              collapsable={false}
              style={[
                styles.panel,
                {
                  width: pageWidth,
                  left: slot.idx * pageWidth,
                },
              ]}
            >
              {renderPage(slot.dateKey)}
            </View>
          ))}
        </Animated.View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  viewport: {
    flex: 1,
    overflow: 'hidden',
  },
  track: {
    flex: 1,
    position: 'relative',
  },
  panel: {
    position: 'absolute',
    top: 0,
    bottom: 0,
  },
});
