import { Stack, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { learningConfig } from '@/config/learning';
import { useQuery } from '@/db/useQuery';
import { t } from '@/i18n';
import { toDayKey } from '@/lib/day';
import { revisionRepo } from '@/repositories/revisionRepo';
import { REVISION_SESSION_LIMIT, sessionService } from '@/services/sessionService';
import { Button, Card, EmptyState, Row, Screen, spacing, Stat, Text, useTheme } from '@/ui';

export function RevisionScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const today = toDayKey();
  const data = useQuery(
    () => ({
      due: revisionRepo.dueCount(today),
      open: revisionRepo.openCount(),
      byBox: revisionRepo.openByBox(),
      nextDue: revisionRepo.nextDueDay(),
    }),
    [today],
  );
  const intervals = learningConfig.revisionIntervalsDays;
  const most = Math.max(1, ...intervals.map((_, i) => data.byBox.get(i + 1) ?? 0));

  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: t('revision.title') }} />
      <Text tone="secondary">{t('revision.body')}</Text>

      <Card>
        <Row>
          <Stat label={t('revision.dueLabel')} value={String(data.due)} />
          <Stat label={t('revision.openLabel')} value={String(data.open)} />
        </Row>
      </Card>

      {/* The queue as its boxes: a right answer moves a question one box to the right. */}
      {data.open ? (
        <Card>
          <Text variant="label" tone="muted">
            {t('revision.boxes')}
          </Text>
          <View style={styles.boxes}>
            {intervals.map((days, i) => {
              const n = data.byBox.get(i + 1) ?? 0;
              return (
                <View
                  key={days}
                  style={styles.box}
                  accessible
                  accessibilityLabel={t('revision.boxA11y', { n, days })}>
                  <View style={[styles.track, { backgroundColor: colors.surfaceAlt }]}>
                    <View
                      style={[
                        styles.fill,
                        { height: `${Math.round((n / most) * 100)}%`, backgroundColor: colors.accent },
                        n === 0 && styles.hidden,
                      ]}
                    />
                  </View>
                  <Text variant="bodyStrong" tabular>
                    {n}
                  </Text>
                  <Text variant="caption" tone="muted" tabular>
                    {days === 1 ? t('revision.afterOne') : t('revision.after', { n: days })}
                  </Text>
                </View>
              );
            })}
          </View>
        </Card>
      ) : null}

      {data.due ? (
        <Button
          label={t('revision.start', { n: Math.min(data.due, REVISION_SESSION_LIMIT) })}
          icon="cards-outline"
          onPress={() => {
            const id = sessionService.startRevision(today);
            if (id) router.replace(`/test/${id}`);
          }}
        />
      ) : data.open && data.nextDue ? (
        <Text tone="secondary">
          {t('revision.nextDue', {
            date: new Date(`${data.nextDue}T00:00:00`).toLocaleDateString('en-IN', {
              weekday: 'long',
              day: 'numeric',
              month: 'short',
            }),
          })}
        </Text>
      ) : (
        <EmptyState icon="check-all" title={t('revision.empty')} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  boxes: { flexDirection: 'row', gap: spacing.md },
  box: { flex: 1, alignItems: 'center', gap: spacing.xs },
  track: {
    width: '100%',
    height: 72,
    borderRadius: 6,
    justifyContent: 'flex-end',
    overflow: 'hidden',
    marginBottom: spacing.xs,
  },
  fill: { width: '100%', borderRadius: 6 },
  hidden: { opacity: 0 },
});
