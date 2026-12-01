import Constants from 'expo-constants';
import { Stack } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Linking, StyleSheet, Switch, TextInput, View } from 'react-native';

import { env, isSyncConfigured } from '@/config/env';
import { EXAM } from '@/config/exam';
import { t } from '@/i18n';
import { addDays, isDayKey, toDayKey } from '@/lib/day';
import { contentRepo } from '@/repositories/contentRepo';
import { notificationService } from '@/services/notificationService';
import { syncService } from '@/services/syncService';
import { isBoardModeActive, useSettings, type AppearancePreference } from '@/stores/settings';
import { Button, Card, ChipGroup, Row, Screen, SectionTitle, Text, radius, spacing, useTheme } from '@/ui';

import { examPatternText, useExamProfile } from '../shared/display';

const REMINDER_TIMES = [
  { value: 7, label: '7:00' },
  { value: 17, label: '17:00' },
  { value: 19, label: '19:00' },
  { value: 21, label: '21:00' },
];

function ToggleRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  const { colors } = useTheme();
  return (
    <Row gap={spacing.md}>
      <Text style={styles.flex}>{label}</Text>
      <Switch
        value={value}
        onValueChange={onChange}
        accessibilityLabel={label}
        trackColor={{ false: colors.borderStrong, true: colors.accent }}
        thumbColor={colors.surface}
        ios_backgroundColor={colors.borderStrong}
        // react-native-web ignores thumbColor when on and falls back to its own teal.
        {...({ activeThumbColor: colors.surface } as object)}
      />
    </Row>
  );
}

/** A label above its control, 8 apart; fields sit 16 apart inside a card. */
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.field}>
      <Text variant="label" tone="muted">
        {label}
      </Text>
      {children}
    </View>
  );
}

export function SettingsScreen() {
  const s = useSettings();
  const profile = useExamProfile();
  const { colors } = useTheme();
  const [examDate, setExamDate] = useState(s.examDate);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [pushMessage, setPushMessage] = useState<string | null>(null);
  const today = toDayKey();
  const boardActive = isBoardModeActive(s.boardModeRanges, today);
  const boardEnd = s.boardModeRanges.find((r) => r.start <= today && r.end >= today)?.end;
  const inputStyle = [
    styles.input,
    { borderColor: colors.borderStrong, color: colors.text, backgroundColor: colors.surface },
  ];

  const toggleReminder = async (on: boolean) => {
    if (on && !(await notificationService.requestPermission())) return;
    s.update({ reminderEnabled: on });
    if (on) await notificationService.scheduleDailyReminder(s.reminderHour, s.reminderMinute);
    else await notificationService.cancelDailyReminder();
  };

  const syncNow = async () => {
    setSyncing(true);
    const r = await syncService.sync({ force: true });
    setSyncing(false);
    setSyncMessage(
      r.status === 'OK'
        ? t('settings.syncResult', {
            sets: r.newSets,
            updated: r.updatedSets,
            cards: r.cards,
            notes: r.materials,
          })
        : r.status === 'ERROR'
          ? (r.error ?? 'Sync failed')
          : null,
    );
  };

  const togglePush = async (on: boolean) => {
    setPushMessage(null);
    if (!on) {
      await notificationService.disablePush(s.pushToken);
      s.update({ pushEnabled: false, pushToken: null });
      return;
    }
    const r = await notificationService.enablePush();
    if (r.ok) s.update({ pushEnabled: true, pushToken: r.token });
    else setPushMessage(r.reason);
  };

  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: t('settings.title') }} />

      <SectionTitle title={t('settings.exam')} />
      <Card style={styles.form}>
        <View>
          <Text variant="bodyStrong">{profile?.name ?? EXAM.name}</Text>
          <Text variant="caption" tone="muted">
            {t('settings.examInfo', { pattern: examPatternText(profile), body: EXAM.conductedBy })}
          </Text>
        </View>
        <Field label={t('settings.examDate')}>
          <TextInput
            value={examDate}
            onChangeText={setExamDate}
            onEndEditing={() => (isDayKey(examDate) ? s.update({ examDate }) : setExamDate(s.examDate))}
            keyboardType="numbers-and-punctuation"
            style={inputStyle}
          />
        </Field>
        <Field label={t('settings.target')}>
          <ChipGroup
            options={[70, 80, 85, 90, 100].map((n) => ({ value: n, label: `${n}/120` }))}
            value={s.targetScore}
            onChange={(targetScore) => s.update({ targetScore })}
          />
        </Field>
      </Card>

      <SectionTitle title={t('settings.appearance')} />
      <Card style={styles.form}>
        <Field label={t('settings.appearanceHint')}>
          <ChipGroup
            options={
              [
                { value: 'system', label: t('settings.appearanceSystem') },
                { value: 'light', label: t('settings.appearanceLight') },
                { value: 'dark', label: t('settings.appearanceDark') },
              ] as { value: AppearancePreference; label: string }[]
            }
            value={s.appearance}
            onChange={(appearance) => s.update({ appearance })}
          />
        </Field>
      </Card>

      <SectionTitle title={t('settings.learning')} />
      <Card style={styles.form}>
        <Field label={t('settings.content')}>
          <ChipGroup
            options={[
              { value: 'en' as const, label: 'English' },
              { value: 'te' as const, label: 'తెలుగు' },
              { value: 'both' as const, label: t('settings.contentBoth') },
            ]}
            value={s.contentLanguage}
            onChange={(contentLanguage) => s.update({ contentLanguage })}
          />
        </Field>
        <ToggleRow
          label={t('settings.askConfidence')}
          value={s.askConfidence}
          onChange={(askConfidence) => s.update({ askConfidence })}
        />
        <ToggleRow
          label={t('settings.gamification')}
          value={s.gamificationEnabled}
          onChange={(gamificationEnabled) => s.update({ gamificationEnabled })}
        />
        <ToggleRow
          label={t('settings.boardMode')}
          value={boardActive}
          onChange={(on) => (on ? s.startBoardMode(addDays(today, 28), today) : s.endBoardMode(today))}
        />
        {boardActive && boardEnd ? (
          <View style={styles.gap}>
            <Text variant="caption" tone="muted">
              {t('settings.boardModeHint', { end: boardEnd })}
            </Text>
            <Field label={t('settings.boardModeFor')}>
              <ChipGroup
                options={[14, 28, 42, 56].map((d) => ({ value: d, label: `${d / 7} weeks` }))}
                value={null}
                onChange={(days) => s.startBoardMode(addDays(today, days), today)}
              />
            </Field>
          </View>
        ) : null}
      </Card>

      <SectionTitle title={t('settings.reminders')} />
      <Card style={styles.form}>
        <ToggleRow label={t('settings.reminders')} value={s.reminderEnabled} onChange={toggleReminder} />
        {s.reminderEnabled ? (
          <Field label={t('settings.reminderTime')}>
            <ChipGroup
              options={REMINDER_TIMES}
              value={s.reminderHour}
              onChange={async (reminderHour) => {
                s.update({ reminderHour, reminderMinute: 0 });
                await notificationService.scheduleDailyReminder(reminderHour, 0);
              }}
            />
          </Field>
        ) : null}
      </Card>

      <SectionTitle title={t('settings.sync')} />
      <Card style={styles.form}>
        {isSyncConfigured() ? (
          <>
            <Text variant="caption" tone="muted">
              {t('settings.lastSync', {
                when: s.lastSyncAt ? new Date(s.lastSyncAt).toLocaleString('en-IN') : t('settings.never'),
              })}
            </Text>
            <Button
              label={t('settings.syncNow')}
              icon="cloud-download-outline"
              loading={syncing}
              onPress={syncNow}
            />
            {syncMessage ? <Text variant="caption">{syncMessage}</Text> : null}
            <ToggleRow label={t('settings.push')} value={s.pushEnabled} onChange={togglePush} />
            <Text variant="caption" tone="muted">
              {t('settings.pushHint')}
            </Text>
            {pushMessage ? (
              <Text variant="caption" tone="danger">
                {pushMessage}
              </Text>
            ) : null}
          </>
        ) : (
          <Text tone="secondary">{t('settings.syncNotConfigured')}</Text>
        )}
      </Card>

      <SectionTitle title={t('settings.about')} />
      <Card>
        <Text variant="caption" tone="muted">
          LawPrep {Constants.expoConfig?.version ?? ''} · seed v{contentRepo.getMeta('seed_version') ?? '0'}
        </Text>
        <Text variant="caption" tone="muted">
          {t('settings.disclaimer', { url: profile?.officialUrl ?? EXAM.officialUrl })}
        </Text>
        {isSyncConfigured() ? (
          <Button
            variant="ghost"
            compact
            icon="shield-account-outline"
            label={t('settings.admin')}
            onPress={() => void Linking.openURL(`${env.apiUrl}/admin`).catch(() => undefined)}
          />
        ) : null}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap: { gap: spacing.lg },
  form: { gap: spacing.lg },
  field: { gap: spacing.sm },
  input: {
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    minHeight: 44,
    fontSize: 15,
    fontVariant: ['tabular-nums'],
  },
});
