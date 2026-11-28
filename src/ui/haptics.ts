/** Short haptic feedback for answers (Android/iOS only; silently skipped elsewhere). */
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

export function answerFeedback(correct: boolean) {
  if (Platform.OS === 'web') return;
  Haptics.notificationAsync(
    correct ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error,
  ).catch(() => undefined);
}

export function tapFeedback() {
  if (Platform.OS === 'web') return;
  Haptics.selectionAsync().catch(() => undefined);
}
