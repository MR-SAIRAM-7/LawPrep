import { Stack, useRouter } from 'expo-router';

import { useQuery } from '@/db/useQuery';
import { t } from '@/i18n';
import { toDayKey } from '@/lib/day';
import { revisionRepo } from '@/repositories/revisionRepo';
import { REVISION_SESSION_LIMIT, sessionService } from '@/services/sessionService';
import { Button, Card, EmptyState, Row, Screen, Stat, Text } from '@/ui';

export function RevisionScreen() {
  const router = useRouter();
  const today = toDayKey();
  const data = useQuery(
    () => ({ due: revisionRepo.dueCount(today), open: revisionRepo.openCount() }),
    [today],
  );

  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: t('revision.title') }} />
      <Card>
        <Text tone="muted">{t('revision.body')}</Text>
      </Card>
      <Card>
        <Row>
          <Stat label={t('revision.due', { n: '' }).trim()} value={String(data.due)} />
          <Stat label={t('revision.open', { n: '' }).trim()} value={String(data.open)} />
        </Row>
      </Card>
      {data.due ? (
        <Button
          label={`${t('revision.start')} (${Math.min(data.due, REVISION_SESSION_LIMIT)})`}
          icon="cards-outline"
          onPress={() => {
            const id = sessionService.startRevision(today);
            if (id) router.replace(`/test/${id}`);
          }}
        />
      ) : (
        <EmptyState icon="check-all" title={t('revision.empty')} />
      )}
    </Screen>
  );
}
