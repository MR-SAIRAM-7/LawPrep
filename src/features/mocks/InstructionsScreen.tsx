import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { EXAM } from '@/config/exam';
import { learningConfig } from '@/config/learning';
import { useQuery } from '@/db/useQuery';
import { SECTION_LABELS, type SectionId } from '@/domain/content/taxonomy';
import { t } from '@/i18n';
import { contentRepo } from '@/repositories/contentRepo';
import { sessionService } from '@/services/sessionService';
import { Button, Card, Icon, Meta, Row, Screen, spacing, Text } from '@/ui';
import { NotFound } from '../shared/NotFound';

export function InstructionsScreen() {
  const { setId } = useLocalSearchParams<{ setId: string }>();
  const router = useRouter();

  const data = useQuery(() => {
    const set = contentRepo.getSet(setId);
    if (!set) return null;
    const questions = contentRepo.questionsForSet(setId);
    const bySection = new Map<SectionId, number>();
    for (const q of questions) bySection.set(q.section, (bySection.get(q.section) ?? 0) + 1);
    return { set, bySection, profile: contentRepo.examProfile(set.examProfileId ?? EXAM.profileId) };
  }, [setId]);

  if (!data) return <NotFound />;
  const { set, bySection, profile } = data;
  const isPaper = set.kind === 'pyq_paper' || set.kind === 'mock';
  const minutes = isPaper
    ? (set.durationMin ?? profile?.durationMin ?? 90)
    : Math.round((set.questionCount * learningConfig.sectionTestSecondsPerQuestion) / 60);

  const start = (mode: 'MOCK' | 'SECTION' | 'PRACTICE') => {
    const id = sessionService.startSet(set.id, mode);
    router.replace(`/test/${id}`);
  };

  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: t('instructions.title') }} />
      <View style={styles.titleBlock}>
        <Text variant="title">{set.title}</Text>
        <Meta
          tone="secondary"
          items={[
            t('common.questions', { n: set.questionCount }),
            t('common.minutes', { n: minutes }),
            set.isSample && t('common.sample'),
          ]}
        />
      </View>

      {bySection.size > 1 ? (
        <Card>
          {[...bySection].map(([section, n]) => (
            <Row key={section}>
              <Text tone="secondary" style={styles.flex}>
                {SECTION_LABELS[section].part} · {SECTION_LABELS[section].title}
              </Text>
              <Text variant="bodyStrong" tabular>
                {n}
              </Text>
            </Row>
          ))}
        </Card>
      ) : null}

      <Card>
        {[
          { icon: 'check-all' as const, text: t('instructions.noNegative') },
          { icon: 'timer-outline' as const, text: t('instructions.timer') },
          { icon: 'view-grid-outline' as const, text: t('instructions.palette') },
        ].map((line) => (
          <Row key={line.text} gap={spacing.md} align="flex-start">
            <View style={styles.icon}>
              <Icon name={line.icon} color="textMuted" />
            </View>
            <Text style={styles.flex}>{line.text}</Text>
          </Row>
        ))}
      </Card>

      <View style={styles.actions}>
        <Button
          label={
            isPaper
              ? t('instructions.startMock')
              : `${t('common.start')} (${t('common.minutes', { n: minutes })})`
          }
          icon="timer-play-outline"
          onPress={() => start(isPaper ? 'MOCK' : 'SECTION')}
        />
        <Button
          label={t('instructions.startPractice')}
          variant="secondary"
          icon="school-outline"
          onPress={() => start('PRACTICE')}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  titleBlock: { gap: spacing.sm },
  icon: { paddingTop: 2 },
  actions: { gap: spacing.sm },
});
