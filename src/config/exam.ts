/**
 * LawPrep prepares for one exam: TG LAWCET (5-year LL.B.), conducted by the Telangana
 * Council of Higher Education. Everything in the app — mocks, timing, option numbering,
 * topic mix and previous-year papers — follows this profile.
 */
export const EXAM = {
  profileId: 'TG_LAWCET_5Y',
  /** `exam` value on previous-year papers (sets.csv), e.g. TG-2025-5Y-S1. */
  pyqExamCode: 'TG_LAWCET',
  name: 'TG LAWCET (5-year LL.B.)',
  shortName: 'TG LAWCET',
  conductedBy: 'Telangana Council of Higher Education (TGCHE)',
  officialUrl: 'https://lawcet.tgche.ac.in',
} as const;
