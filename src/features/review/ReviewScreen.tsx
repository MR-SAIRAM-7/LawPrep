import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { memo, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';

import type { QuestionView } from '@/db/mappers';
import { notifyDataChanged } from '@/db/events';
import { useQuery } from '@/db/useQuery';
import { localized, type ContentLanguage } from '@/domain/content/schema';
import { topicLabel } from '@/domain/content/taxonomy';
import { isCorrect } from '@/domain/exam/scoring';
import { formatDuration } from '@/domain/exam/timer';
import { ERROR_TAG_LABELS, ERROR_TAGS, type ErrorTag } from '@/domain/exam/types';
import { t, type StringKey } from '@/i18n';
import { attemptRepo, type SavedResponse } from '@/repositories/attemptRepo';
import { contentRepo } from '@/repositories/contentRepo';
import { metaRepo, type QuestionMeta } from '@/repositories/metaRepo';
import {
  REPORT_REASON_LABELS,
  REPORT_REASONS,
  reportService,
  type ReportReason,
} from '@/services/reportService';
import { Bilingual, Button, Card, ChipGroup, Icon, Meta, Row, Text, radius, spacing, useTheme } from '@/ui';

import { useContentLanguage, useOptionLabel } from '../shared/display';
import { MatchTable, PassageBlock } from '../test/components';

type Filter = 'all' | 'wrong' | 'skipped' | 'correct' | 'flagged' | 'bookmarked';
const FILTERS: Filter[] = ['all', 'wrong', 'skipped', 'correct', 'flagged', 'bookmarked'];

interface Item {
  index: number;
  question: QuestionView;
  response: SavedResponse | undefined;
  meta: QuestionMeta;
  status: 'correct' | 'wrong' | 'skipped';
}

export function ReviewScreen() {
  const { attemptId } = useLocalSearchParams<{ attemptId: string }>();
  const { mode } = useContentLanguage();
  const label = useOptionLabel();
  const [filter, setFilter] = useState<Filter>('all');
  const [open, setOpen] = useState<string | null>(null);

  const items = useQuery<Item[]>(() => {
    const attempt = attemptRepo.get(attemptId);
    if (!attempt) return [];
    const responses = new Map(attemptRepo.responses(attemptId).map((r) => [r.questionId, r]));
    const meta = metaRepo.all();
    return contentRepo.questionsByIds(attempt.questionIds).map((question, index) => {
      const response = responses.get(question.id);
      const status =
        response?.selectedKey == null
          ? 'skipped'
          : isCorrect(response.selectedKey, question.correctKey)
            ? 'correct'
            : 'wrong';
      return {
        index,
        question,
        response,
        meta: meta.get(question.id) ?? { bookmarked: false, note: null },
        status,
      };
    });
  }, [attemptId]);

  const visible = useMemo(
    () =>
      items.filter((i) => {
        switch (filter) {
          case 'all':
            return true;
          case 'flagged':
            return i.response?.flagged;
          case 'bookmarked':
            return i.meta.bookmarked;
          default:
            return i.status === filter;
        }
      }),
    [items, filter],
  );

  return (
    <View style={styles.root}>
      <Stack.Screen options={{ title: t('review.title') }} />
      <FlatList
        data={visible}
        keyExtractor={(i) => i.question.id}
        contentContainerStyle={styles.list}
        initialNumToRender={12}
        windowSize={7}
        ListHeaderComponent={
          <ChipGroup
            scroll
            options={FILTERS.map((f) => ({
              value: f,
              label: `${t(`review.filter.${f}` as StringKey)} (${
                f === 'all'
                  ? items.length
                  : items.filter((i) =>
                      f === 'flagged'
                        ? i.response?.flagged
                        : f === 'bookmarked'
                          ? i.meta.bookmarked
                          : i.status === f,
                    ).length
              })`,
            }))}
            value={filter}
            onChange={setFilter}
          />
        }
        renderItem={({ item }) => (
          <ReviewItem
            item={item}
            mode={mode}
            label={label}
            attemptId={attemptId}
            expanded={open === item.question.id}
            onToggle={() => setOpen(open === item.question.id ? null : item.question.id)}
          />
        )}
      />
    </View>
  );
}

const ReviewItem = memo(function ReviewItem({
  item,
  mode,
  label,
  attemptId,
  expanded,
  onToggle,
}: {
  item: Item;
  mode: ContentLanguage;
  label: (key: string) => string;
  attemptId: string;
  expanded: boolean;
  onToggle: () => void;
}) {
  const router = useRouter();
  const { colors } = useTheme();
  const { question: q, response: r, meta, status } = item;
  const [note, setNote] = useState(meta.note ?? '');
  const cards = useMemo(() => (expanded ? contentRepo.cardsForQuestion(q.id) : []), [expanded, q.id]);
  const corrected = r?.keyAtAnswer != null && r.keyAtAnswer !== q.correctKey;
  const statusIcon = {
    correct: 'check-circle-outline',
    wrong: 'close-circle-outline',
    skipped: 'minus-circle-outline',
  } as const;
  const statusColor = { correct: 'success', wrong: 'danger', skipped: 'textMuted' } as const;

  return (
    <Card>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        style={styles.head}>
        <Icon name={statusIcon[status]} color={statusColor[status]} />
        <View style={styles.flex}>
          <Text variant="caption" tone="muted" tabular>
            Q{item.index + 1} · {topicLabel(q.topic)}
            {r?.timeSpentMs ? ` · ${formatDuration(r.timeSpentMs)}` : ''}
          </Text>
          {expanded ? (
            <Bilingual text={q.question} mode={mode} />
          ) : (
            <Text lang={mode === 'te' ? 'te' : 'en'} numberOfLines={2}>
              {localized(q.question, mode === 'te' ? 'te' : 'en')}
            </Text>
          )}
        </View>
        <Icon name={expanded ? 'chevron-up' : 'chevron-down'} color="textMuted" />
      </Pressable>

      {expanded ? (
        <View style={styles.detail}>
          {corrected ? (
            <Text variant="caption" tone="warning">
              {t('review.corrected')}
            </Text>
          ) : null}
          <Meta items={[q.isPyq && t('common.pyq'), q.isAi && t('common.ai')]} />
          {q.passage ? <PassageBlock passage={q.passage} mode={mode} /> : null}
          {q.match ? <MatchTable match={q.match} mode={mode} /> : null}
          {q.options.map((o) => {
            const isAnswer = o.key === q.correctKey;
            const isMine = o.key === r?.selectedKey;
            return (
              <View
                key={o.key}
                style={[
                  styles.option,
                  {
                    borderColor: isAnswer ? colors.success : isMine ? colors.danger : colors.border,
                    backgroundColor: isAnswer
                      ? colors.successSoft
                      : isMine
                        ? colors.dangerSoft
                        : 'transparent',
                  },
                ]}>
                <View
                  style={[
                    styles.key,
                    {
                      backgroundColor: isAnswer ? colors.success : isMine ? colors.danger : colors.surfaceAlt,
                    },
                  ]}>
                  <Text variant="caption" tone={isAnswer || isMine ? 'onAccent' : 'secondary'} tabular>
                    {label(o.key)}
                  </Text>
                </View>
                <View style={styles.flex}>
                  <Bilingual text={o.text} mode={mode} />
                </View>
                {isMine ? (
                  <Text variant="caption" tone="muted">
                    {t('review.yourAnswer')}
                  </Text>
                ) : null}
              </View>
            );
          })}
          {r?.selectedKey == null ? (
            <Text variant="caption" tone="muted">
              {t('review.notAnswered')}
            </Text>
          ) : null}

          <Bilingual text={q.explanation} mode={mode} />
          {q.lawVersionNote ? (
            <Text variant="caption" tone="warning">
              {q.lawVersionNote}
            </Text>
          ) : null}
          {q.source ? (
            <Text variant="caption" tone="muted">
              {t('review.source', { source: q.source })}
            </Text>
          ) : null}

          {cards.map((c) => (
            <Button
              key={c.id}
              variant="ghost"
              compact
              icon="book-open-variant"
              label={`${t('test.learnConcept')}: ${c.title.en}`}
              onPress={() => router.push(`/card/${c.id}`)}
            />
          ))}

          {status !== 'correct' ? (
            <>
              <Text variant="label" tone="muted">
                {t('review.why')}
              </Text>
              <ChipGroup
                options={ERROR_TAGS.map((e) => ({ value: e, label: ERROR_TAG_LABELS[e] }))}
                value={r?.errorTag ?? null}
                onChange={(tag: ErrorTag) => {
                  attemptRepo.setErrorTag(attemptId, q.id, r?.errorTag === tag ? null : tag);
                  notifyDataChanged();
                }}
              />
            </>
          ) : null}

          <Row>
            <Button
              compact
              variant={meta.bookmarked ? 'secondary' : 'ghost'}
              icon={meta.bookmarked ? 'star' : 'star-outline'}
              label={meta.bookmarked ? t('review.bookmarked') : t('review.bookmark')}
              onPress={() => {
                metaRepo.save(q.id, { bookmarked: !meta.bookmarked });
                notifyDataChanged();
              }}
            />
          </Row>
          <TextInput
            value={note}
            onChangeText={setNote}
            onEndEditing={() => metaRepo.save(q.id, { note: note.trim() || null })}
            placeholder={t('review.note')}
            placeholderTextColor={colors.textMuted}
            multiline
            style={[styles.note, { borderColor: colors.borderStrong, color: colors.text }]}
          />
          <ReportBox questionId={q.id} />
        </View>
      ) : null}
    </Card>
  );
});

/** "Report a problem": a reason, an optional note, sent now or queued until online. */
function ReportBox({ questionId }: { questionId: string }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'queued'>('idle');

  if (state === 'sent' || state === 'queued') {
    return (
      <Text variant="caption" tone="success">
        {state === 'sent' ? t('review.reportSent') : t('review.reportQueued')}
      </Text>
    );
  }
  if (!open) {
    return (
      <Row>
        <Button
          compact
          variant="ghost"
          icon="flag-outline"
          label={t('review.report')}
          onPress={() => setOpen(true)}
        />
      </Row>
    );
  }
  return (
    <View style={styles.detail}>
      <Text variant="label" tone="muted">
        {t('review.reportReason')}
      </Text>
      <ChipGroup
        options={REPORT_REASONS.map((r) => ({ value: r, label: REPORT_REASON_LABELS[r] }))}
        value={reason}
        onChange={setReason}
      />
      <TextInput
        value={note}
        onChangeText={setNote}
        placeholder={t('review.reportNote')}
        placeholderTextColor={colors.textMuted}
        maxLength={500}
        multiline
        style={[styles.note, { borderColor: colors.borderStrong, color: colors.text }]}
      />
      <Row>
        <Button
          compact
          icon="send-outline"
          label={t('review.reportSend')}
          disabled={!reason}
          loading={state === 'sending'}
          onPress={async () => {
            if (!reason) return;
            setState('sending');
            setState(await reportService.submit(questionId, reason, note));
          }}
        />
        <Button compact variant="ghost" label={t('common.cancel')} onPress={() => setOpen(false)} />
      </Row>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  list: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl },
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  detail: { gap: spacing.md, marginTop: spacing.xs },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
  },
  key: { width: 24, height: 24, borderRadius: radius.xs, alignItems: 'center', justifyContent: 'center' },
  note: {
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 44,
    fontSize: 15,
  },
});
