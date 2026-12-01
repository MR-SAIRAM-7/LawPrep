/** How content is shown: language mode and exam-style option labels. */
import { useMemo } from 'react';

import { EXAM } from '@/config/exam';
import { useQuery } from '@/db/useQuery';
import {
  optionLabel,
  primaryLanguage,
  type ContentLanguage,
  type ExamProfile,
  type Language,
} from '@/domain/content/schema';
import { contentRepo } from '@/repositories/contentRepo';
import { useSettings } from '@/stores/settings';

/** Mastery tiers in sentence case, as quiet text next to a topic. */
export const TIER_LABEL = { NONE: '', BRONZE: 'Bronze', SILVER: 'Silver', GOLD: 'Gold' } as const;

export function useContentLanguage(): { mode: ContentLanguage; primary: Language } {
  const mode = useSettings((s) => s.contentLanguage);
  return { mode, primary: primaryLanguage(mode) };
}

/** Returns a function that labels option keys like the TG LAWCET paper (1–4). */
export function useOptionLabel(): (key: string) => string {
  return useMemo(() => {
    const style = contentRepo.examProfile(EXAM.profileId)?.optionLabels ?? 'numeric';
    return (key: string) => optionLabel(key, style);
  }, []);
}

/**
 * The paper pattern in words, from the synced exam profile (so a pattern change on the
 * server shows up without an app update), e.g. "120 questions (30 + 30 + 60) · 90 minutes ·
 * no negative marking".
 */
export function examPatternText(profile: ExamProfile | undefined): string {
  if (!profile) return '';
  const parts = profile.sections.map((s) => s.questionCount).join(' + ');
  const negative =
    profile.negativeMarkPerWrong > 0
      ? `−${profile.negativeMarkPerWrong} per wrong answer`
      : 'no negative marking';
  return `${profile.totalQuestions} questions (${parts}) · ${profile.durationMin} minutes · ${negative}`;
}

export function useExamProfile(): ExamProfile | undefined {
  return useQuery(() => contentRepo.examProfile(EXAM.profileId), []);
}

/** Next mode for the in-test language button: English → Telugu → both. */
export function nextContentLanguage(mode: ContentLanguage): ContentLanguage {
  return mode === 'en' ? 'te' : mode === 'te' ? 'both' : 'en';
}
