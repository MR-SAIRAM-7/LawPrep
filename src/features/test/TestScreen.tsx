import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { localized } from '@/domain/content/schema';
import { SECTION_LABELS, topicLabel } from '@/domain/content/taxonomy';
import { submitSummary } from '@/domain/exam/palette';
import { isExpired } from '@/domain/exam/timer';
import { CONFIDENCE_LABELS, CONFIDENCE_LEVELS, MODE_BEHAVIOUR } from '@/domain/exam/types';
import { t } from '@/i18n';
import { contentRepo } from '@/repositories/contentRepo';
import { useSettings } from '@/stores/settings';
import {
  answerFeedback,
  Appear,
  Bilingual,
  Button,
  Card,
  ChipGroup,
  Icon,
  ICON_SIZE,
  Meta,
  Pill,
  Row,
  SquareRow,
  Text,
  radius,
  spacing,
  useTheme,
  type SquareState,
} from '@/ui';

import { nextContentLanguage, useContentLanguage, useOptionLabel } from '../shared/display';
import {
  ConfirmDialog,
  MatchTable,
  OptionButton,
  PaletteSheet,
  PassageBlock,
  TimerText,
  type OptionState,
} from './components';
import { useTestSession } from './useTestSession';

export function TestScreen() {
  const { attemptId } = useLocalSearchParams<{ attemptId: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const { mode, primary } = useContentLanguage();
  const label = useOptionLabel();
  const updateSettings = useSettings((s) => s.update);
  const askConfidence = useSettings((s) => s.askConfidence);
  const game = useSettings((s) => s.gamificationEnabled);

  const s = useTestSession();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [exitOpen, setExitOpen] = useState(false);
  // After "Check answer", the feedback scrolls into view once it has been laid out.
  const scrollRef = useRef<ScrollViewInstance>(null);
  const viewportHeight = useRef(0);
  const scrollToFeedback = useRef(false);

  useEffect(() => {
    if (!attemptId || !s.load(attemptId)) router.back();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attemptId]);

  const attempt = s.attempt;
  const goToResult = useCallback(() => router.replace(`/result/${attemptId}`), [router, attemptId]);

  const finish = useCallback(() => {
    useTestSession.getState().submit();
    goToResult();
  }, [goToResult]);

  // A timed attempt reopened after its deadline is submitted straight away.
  useEffect(() => {
    if (!attempt) return;
    if (attempt.status === 'SUBMITTED') {
      goToResult();
      return;
    }
    const { deadlineAt, durationMs } = attempt;
    if (deadlineAt && durationMs && isExpired({ deadlineAt, durationMs, now: Date.now() })) finish();
  }, [attempt, finish, goToResult]);

  // Save time spent when the app goes to the background.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') useTestSession.getState().flushTime();
      else useTestSession.setState({ enteredAt: Date.now() });
    });
    return () => sub.remove();
  }, []);

  // Android back button opens the exit dialog instead of leaving silently.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setExitOpen(true);
      return true;
    });
    return () => sub.remove();
  }, []);

  const q = s.questions[s.index];
  const cards = useMemo(() => (q ? contentRepo.cardsForQuestion(q.id) : []), [q]);
  if (!attempt || !q) return null;

  const behaviour = MODE_BEHAVIOUR[attempt.mode];
  const response = s.responses[q.id];
  const pending = s.pending[q.id];
  const checked = behaviour.instantFeedback && response?.selectedKey != null;
  const isLast = s.index === s.questions.length - 1;
  const summary = submitSummary(attempt.questionIds, new Map(Object.entries(s.responses)));
  const hasTelugu = Boolean(q.question.te || q.passage?.text.te);
  const modeLabel = { en: 'EN', te: 'తె', both: 'EN+తె' }[mode];
  const correctKeyOf = new Map(s.questions.map((x) => [x.id, x.correctKey]));

  // The answer sheet so far: right and wrong in practice, answered and marked in a mock.
  const sheet: SquareState[] = attempt.questionIds.map((id, i) => {
    const r = s.responses[id];
    if (behaviour.instantFeedback && r?.selectedKey != null)
      return r.selectedKey === correctKeyOf.get(id) ? 'right' : 'wrong';
    if (!behaviour.instantFeedback && r?.flagged) return 'marked';
    if (!behaviour.instantFeedback && r?.selectedKey != null) return 'filled';
    return i === s.index ? 'current' : 'empty';
  });

  // Answers right in a row, counting back from the latest checked answer (practice modes).
  const keyById = correctKeyOf;
  const answeredInOrder = Object.entries(s.responses)
    .filter(([, r]) => r.selectedKey != null && r.answeredAt != null)
    .sort((a, b) => (a[1].answeredAt ?? 0) - (b[1].answeredAt ?? 0));
  let inARow = 0;
  for (let i = answeredInOrder.length - 1; i >= 0; i--) {
    const [id, r] = answeredInOrder[i];
    if (r.selectedKey !== keyById.get(id)) break;
    inARow += 1;
  }

  const checkAnswer = () => {
    const chosen = pending?.key;
    scrollToFeedback.current = true;
    s.check();
    if (chosen) answerFeedback(chosen === q.correctKey);
  };

  const optionState = (key: string): OptionState => {
    if (checked) {
      if (key === q.correctKey) return 'correct';
      if (key === response?.selectedKey) return 'wrong';
      return 'dimmed';
    }
    const chosen = behaviour.instantFeedback ? pending?.key : response?.selectedKey;
    return chosen === key ? 'selected' : 'idle';
  };

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.root, { backgroundColor: colors.bg }]}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Top bar, with the answer sheet filling in under it */}
      <View style={[styles.topBar, { borderColor: colors.border, backgroundColor: colors.surface }]}>
        <View style={styles.topRow}>
          <Pressable
            onPress={() => setExitOpen(true)}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={t('test.exit')}>
            <Icon name="close" size={ICON_SIZE.action} />
          </Pressable>
          <View style={styles.flex}>
            <Text variant="label" numberOfLines={1}>
              {attempt.title}
            </Text>
            <Text variant="caption" tone="muted" tabular>
              {t('test.question', { n: s.index + 1, total: s.questions.length })}
            </Text>
          </View>
          {attempt.deadlineAt && attempt.durationMs ? (
            <TimerText deadlineAt={attempt.deadlineAt} durationMs={attempt.durationMs} onExpire={finish} />
          ) : null}
          {hasTelugu ? (
            <Pressable
              onPress={() => updateSettings({ contentLanguage: nextContentLanguage(mode) })}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t('test.language')}
              style={[styles.langToggle, { borderColor: colors.borderStrong }]}>
              <Text variant="label" lang={mode === 'en' ? 'en' : 'te'}>
                {modeLabel}
              </Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => setPaletteOpen(true)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t('test.palette')}>
            <Icon name="view-grid-outline" size={ICON_SIZE.action} />
          </Pressable>
        </View>
        <SquareRow
          states={sheet}
          height={6}
          accessibilityLabel={t('test.sheet', {
            answered: sheet.filter((x) => x !== 'empty' && x !== 'current').length,
            total: sheet.length,
          })}
        />
      </View>

      <ScrollView
        key={q.id}
        ref={scrollRef}
        onLayout={(e) => {
          viewportHeight.current = e.nativeEvent.layout.height;
        }}
        contentContainerStyle={styles.body}>
        <Row wrap align="flex-start">
          <View style={styles.flex}>
            <Meta
              items={[
                SECTION_LABELS[q.section].part,
                topicLabel(q.topic),
                q.isPyq && t('common.pyq'),
                q.isSample && t('common.sample'),
                q.isAi && t('common.ai'),
              ]}
            />
          </View>
          {response?.flagged ? <Pill label={t('palette.MARKED')} tone="marked" /> : null}
        </Row>

        {q.passage ? <PassageBlock passage={q.passage} mode={mode} /> : null}

        <Bilingual text={q.question} mode={mode} variant="heading" style={styles.question} />

        {q.match ? <MatchTable match={q.match} mode={mode} /> : null}

        <View style={styles.options} accessibilityRole="radiogroup">
          {q.options.map((o) => (
            <OptionButton
              key={o.key}
              option={o}
              label={label(o.key)}
              mode={mode}
              state={optionState(o.key)}
              disabled={checked}
              onPress={() => s.select(o.key)}
            />
          ))}
        </View>

        {/* Practice: how sure, asked between choosing and checking */}
        {behaviour.instantFeedback && !checked && pending && behaviour.askConfidence && askConfidence ? (
          <View style={styles.confidence}>
            <Text variant="label" tone="muted">
              {t('test.confidence')}
            </Text>
            <ChipGroup
              options={CONFIDENCE_LEVELS.map((c) => ({ value: c, label: CONFIDENCE_LABELS[c] }))}
              value={pending.confidence}
              onChange={s.setConfidence}
            />
          </View>
        ) : null}

        {/* Practice: feedback, with the one line to remember from the linked concept card */}
        {checked ? (
          <View
            onLayout={(e) => {
              if (!scrollToFeedback.current) return;
              scrollToFeedback.current = false;
              const y = e.nativeEvent.layout.y - viewportHeight.current * 0.3;
              scrollRef.current?.scrollTo({ y: Math.max(0, y), animated: true });
            }}>
            <Appear>
              <Card tone={response?.selectedKey === q.correctKey ? 'success' : 'danger'}>
                <Row>
                  <Icon
                    name={
                      response?.selectedKey === q.correctKey ? 'check-circle-outline' : 'close-circle-outline'
                    }
                    color={response?.selectedKey === q.correctKey ? 'success' : 'danger'}
                  />
                  <Text
                    variant="bodyStrong"
                    tone={response?.selectedKey === q.correctKey ? 'success' : 'danger'}
                    style={styles.flex}>
                    {response?.selectedKey === q.correctKey
                      ? t('test.correct')
                      : t('test.incorrect', { key: label(q.correctKey) })}
                  </Text>
                  {game && response?.selectedKey === q.correctKey && inARow >= 2 ? (
                    <Text variant="label" tone="secondary" tabular>
                      {t('game.inARow', { n: inARow })}
                    </Text>
                  ) : null}
                </Row>
                <Bilingual text={q.explanation} mode={mode} />
                {q.lawVersionNote ? (
                  <Text variant="caption" tone="muted">
                    {q.lawVersionNote}
                  </Text>
                ) : null}
                {cards[0] ? (
                  <View style={[styles.remember, { borderColor: colors.accent }]}>
                    <Text variant="label" tone="accent">
                      {t('card.remember')}
                    </Text>
                    <Bilingual text={cards[0].remember} mode={mode} />
                  </View>
                ) : null}
                {cards.map((c) => (
                  <Button
                    key={c.id}
                    variant="ghost"
                    compact
                    icon="book-open-variant"
                    label={`${t('test.learnConcept')}: ${localized(c.title, primary)}`}
                    onPress={() => router.push(`/card/${c.id}`)}
                    style={styles.cardLink}
                  />
                ))}
              </Card>
            </Appear>
          </View>
        ) : null}
      </ScrollView>

      {/* Bottom bar */}
      <View style={[styles.bottomBar, { borderColor: colors.border, backgroundColor: colors.surface }]}>
        <Button
          label={t('common.previous')}
          variant="secondary"
          compact
          iconOnly
          icon="chevron-left"
          disabled={s.index === 0}
          onPress={() => s.goTo(s.index - 1)}
        />
        {!behaviour.instantFeedback ? (
          <>
            <Button
              label={response?.flagged ? t('test.unmark') : t('test.mark')}
              variant="secondary"
              compact
              icon={response?.flagged ? 'bookmark-check-outline' : 'bookmark-outline'}
              onPress={s.toggleFlag}
            />
            {response?.selectedKey ? (
              <Button label={t('test.clear')} variant="ghost" compact onPress={s.clear} />
            ) : null}
          </>
        ) : null}
        <View style={styles.flex} />
        {behaviour.instantFeedback && !checked && pending ? (
          <Button label={t('test.check')} compact icon="check" onPress={checkAnswer} />
        ) : isLast ? (
          <Button
            label={t('common.submit')}
            variant={behaviour.instantFeedback && !checked ? 'secondary' : 'primary'}
            compact
            icon="send-outline"
            onPress={() => setConfirmOpen(true)}
          />
        ) : (
          <Button
            label={behaviour.instantFeedback && !checked ? t('test.skip') : t('common.next')}
            variant={behaviour.instantFeedback && !checked ? 'secondary' : 'primary'}
            compact
            iconEnd
            icon="chevron-right"
            onPress={() => s.goTo(s.index + 1)}
          />
        )}
      </View>

      <PaletteSheet
        visible={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        questionIds={attempt.questionIds}
        responses={s.responses}
        current={s.index}
        onJump={s.goTo}
      />
      <ConfirmDialog
        visible={confirmOpen}
        title={t('test.submitTitle')}
        body={[
          t('test.submitSummary', { ...summary }),
          ...(summary.unanswered > 0 ? [t('test.submitBlanks')] : []),
        ]}
        confirmLabel={t('common.submit')}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          finish();
        }}
      />
      <ConfirmDialog
        visible={exitOpen}
        title={t('test.exit')}
        body={[t('test.exitBody')]}
        confirmLabel={t('test.exit')}
        onCancel={() => setExitOpen(false)}
        onConfirm={() => {
          setExitOpen(false);
          useTestSession.getState().flushTime();
          router.back();
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  topBar: {
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 44 },
  langToggle: {
    minWidth: 36,
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  body: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xxl },
  question: { fontWeight: '500' },
  options: { gap: spacing.sm },
  confidence: { gap: spacing.sm },
  remember: { borderLeftWidth: 2, paddingLeft: spacing.md, gap: spacing.xs },
  cardLink: { alignSelf: 'flex-start', maxWidth: '100%', paddingHorizontal: 0 },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
