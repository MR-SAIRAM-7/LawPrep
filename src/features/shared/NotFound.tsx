import { Stack, useRouter } from 'expo-router';

import { t } from '@/i18n';
import { Button, EmptyState, Screen } from '@/ui';

/** Shown when a link points at content that is gone (withdrawn on the server, or never synced). */
export function NotFound() {
  const router = useRouter();
  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: t('common.notFoundTitle') }} />
      <EmptyState
        icon="file-question-outline"
        title={t('common.notFoundTitle')}
        body={t('common.notFoundBody')}
        action={
          <Button
            label={t('common.goHome')}
            icon="arrow-left"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          />
        }
      />
    </Screen>
  );
}
