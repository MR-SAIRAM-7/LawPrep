import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';

import { learningConfig } from '@/config/learning';
import { useQuery } from '@/db/useQuery';
import { SECTION_LABELS, type SectionId } from '@/domain/content/taxonomy';
import { t } from '@/i18n';
import { contentRepo } from '@/repositories/contentRepo';
import { sessionService } from '@/services/sessionService';
import { useSettings } from '@/stores/settings';
import { Button, Card, Icon, Pill, Row, Screen, Text } from '@/ui';

export function InstructionsScreen() {
  const { setId } = useLocalSearchParams<{ setId: string }>();
  const router = useRouter();
  const profileId = useSettings((s) => s.examProfileId);

  const data = useQuery(() => {
    const set = contentRepo.getSet(setId);
    if (!set) return null;
    const questions = contentRepo.questionsForSet(setId);
    const bySection = new Map<SectionId, number>();
    for (const q of questions) bySection.set(q.section, (bySection.get(q.section) ?? 0) + 1);
    return { set, bySection, profile: contentRepo.examProfile(set.examProfileId ?? profileId) };
  }, [setId, profileId]);

  if (!data) return null;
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
      <Card tone="primary">
        <Text variant="title">{set.title}</Text>
        <Text tone="muted">
          {t('common.questions', { n: set.questionCount })} · {t('common.minutes', { n: minutes })}
        </Text>
        {set.isSample ? <Pill label={t('common.sample')} tone="accent" /> : null}
      </Card>

      {bySection.size > 1 ? (
        <Card>
          {[...bySection].map(([section, n]) => (
            <Row key={section}>
              <Text style={{ flex: 1 }}>
                {SECTION_LABELS[section].part} · {SECTION_LABELS[section].title}
              </Text>
              <Text variant="bodyStrong">{n}</Text>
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
          <Row key={line.text} gap={12}>
            <Icon name={line.icon} color="primary" />
            <Text style={{ flex: 1 }}>{line.text}</Text>
          </Row>
        ))}
      </Card>

      <View style={{ gap: 8 }}>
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
