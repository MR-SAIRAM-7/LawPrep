import { useRouter } from 'expo-router';
import { Fragment } from 'react';
import { StyleSheet, View } from 'react-native';

import { useQuery } from '@/db/useQuery';
import { localized } from '@/domain/content/schema';
import {
  SECTION_LABELS,
  SECTIONS,
  topicLabel,
  topicsOf,
  type SectionId,
  type TopicId,
} from '@/domain/content/taxonomy';
import { t } from '@/i18n';
import { cardProgressRepo } from '@/repositories/cardProgressRepo';
import { contentRepo } from '@/repositories/contentRepo';
import {
  Card,
  EmptyState,
  Icon,
  ListRow,
  Meta,
  Row,
  Screen,
  SectionTitle,
  SquareRow,
  spacing,
  Text,
  type SquareState,
} from '@/ui';

import { useContentLanguage } from '../shared/display';
import { inReadingOrder, nextUnread, statusOf } from './reading';

export function LearnScreen() {
  const router = useRouter();
  const { primary } = useContentLanguage();
  const data = useQuery(() => {
    const cards = inReadingOrder(contentRepo.listCards());
    const materials = contentRepo.listMaterials();
    const progress = cardProgressRepo.all();
    const byTopic = new Map<TopicId, { states: SquareState[]; read: number; notes: number }>();
    const entry = (topic: TopicId) => {
      const e = byTopic.get(topic) ?? { states: [], read: 0, notes: 0 };
      byTopic.set(topic, e);
      return e;
    };
    const sectionOf = new Map<TopicId, SectionId>();
    for (const c of [...cards, ...materials]) sectionOf.set(c.topic, c.section);
    for (const c of cards) {
      const e = entry(c.topic);
      const read = statusOf(progress, c.id) !== 'NEW';
      e.states.push(read ? 'filled' : 'empty');
      if (read) e.read += 1;
    }
    for (const m of materials) entry(m.topic).notes += 1;
    const read = cards.filter((c) => statusOf(progress, c.id) !== 'NEW').length;
    return {
      byTopic,
      sectionOf,
      total: cards.length + materials.length,
      cardCount: cards.length,
      read,
      next: nextUnread(cards, progress),
      revisit: cards.filter((c) => progress.get(c.id)?.familiarity === 'NEEDS_REVISION'),
    };
  }, []);

  return (
    <Screen title={t('tab.learn')} subtitle={t('learn.subtitle')}>
      {data.total === 0 ? (
        <EmptyState icon="book-open-page-variant-outline" title={t('learn.noCards')} />
      ) : null}

      {/* Where reading picks up: the next unread card, and how far through the deck you are. */}
      {data.next ? (
        <Card
          onPress={() => router.push(`/card/${data.next!.id}`)}
          accessibilityLabel={`${t('learn.continue')}: ${localized(data.next.title, primary)}`}
          style={styles.continue}>
          <Row>
            <Text variant="label" tone="accent" style={styles.flex}>
              {data.read ? t('learn.continue') : t('learn.start')}
            </Text>
            <Text variant="label" tone="muted" tabular>
              {t('learn.deck', { read: data.read, total: data.cardCount })}
            </Text>
          </Row>
          <View style={styles.continueText}>
            <Text variant="title" lang={primary}>
              {localized(data.next.title, primary)}
            </Text>
            <Meta items={[topicLabel(data.next.topic), data.next.subtopic]} />
          </View>
          <Row>
            <View style={styles.flex}>
              <SquareRow
                total={data.cardCount}
                done={data.read}
                height={8}
                accessibilityLabel={t('learn.deck', { read: data.read, total: data.cardCount })}
              />
            </View>
            <Icon name="arrow-right" color="accent" />
          </Row>
        </Card>
      ) : data.cardCount ? (
        <Card tone="raised">
          <Text tone="secondary">{t('card.allRead')}</Text>
        </Card>
      ) : null}

      {data.revisit.length ? (
        <>
          <SectionTitle title={t('learn.revisit')} />
          <Card list>
            {data.revisit.slice(0, 5).map((c) => (
              <ListRow
                key={c.id}
                icon="bookmark-outline"
                title={localized(c.title, primary)}
                subtitle={topicLabel(c.topic)}
                onPress={() => router.push(`/card/${c.id}`)}
              />
            ))}
          </Card>
        </>
      ) : null}

      {SECTIONS.map((section) => {
        // Profile topics in order, then any other topic that has cards or notes in this part.
        const known = topicsOf(section).filter((topic) => data.byTopic.has(topic));
        const extra = [...data.sectionOf.entries()]
          .filter(([topic, s]) => s === section && !known.includes(topic))
          .map(([topic]) => topic);
        const topics = [...known, ...extra];
        if (topics.length === 0) return null;
        return (
          <Fragment key={section}>
            <SectionTitle title={`${SECTION_LABELS[section].part} · ${SECTION_LABELS[section].title}`} />
            <Card list>
              {topics.map((topic) => {
                const p = data.byTopic.get(topic)!;
                const total = p.states.length;
                const done = total > 0 && p.read === total;
                return (
                  <ListRow
                    key={topic}
                    icon={done ? 'check-circle-outline' : 'book-open-page-variant-outline'}
                    iconColor={done ? 'success' : 'textMuted'}
                    title={topicLabel(topic)}
                    subtitle={
                      p.notes
                        ? t('learn.cardsAndNotes', {
                            read: p.read,
                            total,
                            notes: p.notes === 1 ? t('learn.note') : t('learn.notes', { n: p.notes }),
                          })
                        : t('learn.cards', { read: p.read, total })
                    }
                    squares={total ? p.states : undefined}
                    onPress={() => router.push(`/topic/${topic}`)}
                  />
                );
              })}
            </Card>
          </Fragment>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  continue: { padding: 20, gap: spacing.lg },
  continueText: { gap: spacing.xs },
});
