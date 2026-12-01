import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useQuery } from '@/db/useQuery';
import { localized } from '@/domain/content/schema';
import { topicLabel } from '@/domain/content/taxonomy';
import { t } from '@/i18n';
import { contentRepo } from '@/repositories/contentRepo';
import { sessionService } from '@/services/sessionService';
import { Bilingual, Button, Card, Icon, ListRow, Meta, Row, Screen, SectionTitle, spacing, Text } from '@/ui';

import { useContentLanguage } from '../shared/display';
import { NotFound } from '../shared/NotFound';

/** A study note: a few minutes of structured reading, then linked cards and practice. */
export function MaterialScreen() {
  const { materialId } = useLocalSearchParams<{ materialId: string }>();
  const router = useRouter();
  const { mode, primary } = useContentLanguage();

  const data = useQuery(() => {
    const material = contentRepo.getMaterial(materialId);
    if (!material) return null;
    return {
      material,
      cards: material.cardIds.map((id) => contentRepo.getCard(id)).filter((c) => c !== undefined),
      questionCount: contentRepo.questionsByIds(material.questionIds).length,
    };
  }, [materialId]);

  if (!data) return <NotFound />;
  const { material, cards, questionCount } = data;

  const practise = () => {
    const id = questionCount
      ? sessionService.startQuestions(material.questionIds, localized(material.title, primary))
      : sessionService.startPractice({
          section: material.section,
          topic: material.topic,
          count: 10,
          title: topicLabel(material.topic),
        });
    if (id) router.push(`/test/${id}`);
  };

  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: topicLabel(material.topic) }} />
      <View style={styles.titleBlock}>
        <Bilingual text={material.title} mode={mode} variant="title" />
        <Meta
          items={[
            material.readMinutes && t('material.minutes', { n: material.readMinutes }),
            material.subtopic,
            material.isAi && t('common.ai'),
            material.isSample && t('common.sample'),
            material.lawVersionDate && `Law as of ${material.lawVersionDate}`,
          ]}
        />
      </View>

      <Card tone="raised">
        <Bilingual text={material.summary} mode={mode} />
      </Card>

      {material.sections.map((s, i) => (
        <View key={i} style={styles.section}>
          <Bilingual text={s.heading} mode={mode} variant="heading" />
          <Bilingual text={s.body} mode={mode} />
          {s.bullets.map((b, j) => (
            <Row key={j} align="flex-start" gap={spacing.md}>
              <Text tone="muted">•</Text>
              <View style={styles.flex}>
                <Bilingual text={b} mode={mode} />
              </View>
            </Row>
          ))}
        </View>
      ))}

      {material.keyPoints.length ? (
        <Card>
          <Text variant="label" tone="muted">
            {t('material.keyPoints')}
          </Text>
          {material.keyPoints.map((p, i) => (
            <Row key={i} align="flex-start" gap={spacing.md}>
              <View style={styles.check}>
                <Icon name="check" color="accent" />
              </View>
              <View style={styles.flex}>
                <Bilingual text={p} mode={mode} />
              </View>
            </Row>
          ))}
        </Card>
      ) : null}

      {material.keyReferences.length ? (
        <Card>
          <Text variant="label" tone="muted">
            {t('material.keyRefs')}
          </Text>
          {material.keyReferences.map((r) => (
            <View key={r.label}>
              <Text variant="bodyStrong">{r.label}</Text>
              {r.detail ? <Text tone="secondary">{r.detail}</Text> : null}
            </View>
          ))}
        </Card>
      ) : null}

      {cards.length ? (
        <>
          <SectionTitle title={t('material.cards')} />
          <Card list>
            {cards.map((c) => (
              <ListRow
                key={c.id}
                icon="cards-outline"
                title={localized(c.title, primary)}
                onPress={() => router.push(`/card/${c.id}`)}
              />
            ))}
          </Card>
        </>
      ) : null}

      <Button
        label={questionCount ? `${t('material.practise')} (${questionCount})` : t('card.practiseTopic')}
        icon="pencil-outline"
        onPress={practise}
      />

      <View style={styles.sources}>
        <Text variant="label" tone="muted">
          {t('material.sources')}
        </Text>
        {material.sources.map((s) => (
          <Text key={s} variant="caption" tone="muted">
            {s}
          </Text>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  titleBlock: { gap: spacing.sm },
  section: { gap: spacing.sm },
  check: { paddingTop: 2 },
  sources: { gap: spacing.xs },
});
