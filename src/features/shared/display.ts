/** How content is shown: language mode and exam-style option labels. */
import { useMemo } from 'react';

import { optionLabel, primaryLanguage, type ContentLanguage, type Language } from '@/domain/content/schema';
import { contentRepo } from '@/repositories/contentRepo';
import { useSettings } from '@/stores/settings';

export function useContentLanguage(): { mode: ContentLanguage; primary: Language } {
  const mode = useSettings((s) => s.contentLanguage);
  return { mode, primary: primaryLanguage(mode) };
}

/** Returns a function that labels option keys like the selected exam (TG: 1–4). */
export function useOptionLabel(): (key: string) => string {
  const profileId = useSettings((s) => s.examProfileId);
  return useMemo(() => {
    const style = contentRepo.examProfile(profileId)?.optionLabels ?? 'numeric';
    return (key: string) => optionLabel(key, style);
  }, [profileId]);
}

/** Next mode for the in-test language button: English → Telugu → both. */
export function nextContentLanguage(mode: ContentLanguage): ContentLanguage {
  return mode === 'en' ? 'te' : mode === 'te' ? 'both' : 'en';
}
