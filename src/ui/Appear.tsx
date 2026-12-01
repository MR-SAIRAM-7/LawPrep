/**
 * The one entrance the app uses: content that appears because of something the student did
 * (an answer's feedback, a plan step coming due) fades in and rises 8dp. Nothing moves on
 * scroll or loops, and under the phone's reduce-motion setting it simply shows.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, type ViewStyle } from 'react-native';

import { motion } from './theme';

export function Appear({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const [progress] = useState(() => new Animated.Value(0));
  const [reduce, setReduce] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((on) => alive && setReduce(on))
      .catch(() => alive && setReduce(false));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (reduce === null) return;
    if (reduce) {
      progress.setValue(1);
      return;
    }
    Animated.timing(progress, {
      toValue: 1,
      duration: motion.enter,
      easing: Easing.bezier(0.2, 0.8, 0.2, 1),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [reduce, progress]);

  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [8, 0] });
  return (
    <Animated.View style={[style, { opacity: progress, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
}
