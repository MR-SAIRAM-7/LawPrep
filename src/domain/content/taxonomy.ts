/**
 * Exam sections and topic tags. These exact tags are used in the content sheet,
 * the database and analytics. The content validator rejects anything not listed here.
 */

export const SECTIONS = ['GK_MA', 'CURRENT_AFFAIRS', 'LAW_APTITUDE'] as const;
export type SectionId = (typeof SECTIONS)[number];

export const TOPICS_BY_SECTION = {
  GK_MA: [
    'HISTORY',
    'GEOGRAPHY',
    'ECONOMICS',
    'POLITY',
    'SCIENCE_TECH',
    'ARTS_CULTURE',
    'IMPORTANT_DAYS',
    'TELANGANA',
    'LOGICAL_REASONING',
    'NUMBER_SERIES',
    'DIRECTION_DISTANCE',
    'ARRANGEMENTS',
    'ANALOGIES',
    'SYLLOGISM',
    'PUZZLES',
    'BASIC_NUMERICAL',
  ],
  CURRENT_AFFAIRS: [
    'AWARDS',
    'SPORTS',
    'SCIENCE_TECH_CA',
    'POLITY_CA',
    'ECONOMY_CA',
    'SCHEMES',
    'INTERNATIONAL',
    'LEGAL_NEWS',
    'APPOINTMENTS',
    'DAYS_EVENTS',
  ],
  LAW_APTITUDE: [
    'CONSTITUTION',
    'LEGAL_TERMS',
    'LEGAL_MAXIMS',
    'CONTRACT',
    'CRIMINAL_LAW',
    'TORTS',
    'LEGAL_REASONING',
    'INTERNATIONAL_LAW',
    'LABOUR_LAW',
    'IPR',
    'OTHER_LAWS',
    'LEGAL_GK',
  ],
} as const satisfies Record<SectionId, readonly string[]>;

export type TopicId = (typeof TOPICS_BY_SECTION)[SectionId][number];

export const ALL_TOPICS: readonly TopicId[] = SECTIONS.flatMap((s) => TOPICS_BY_SECTION[s]);

export function isSection(value: string): value is SectionId {
  return (SECTIONS as readonly string[]).includes(value);
}

export function isTopic(value: string): value is TopicId {
  return (ALL_TOPICS as readonly string[]).includes(value);
}

export function sectionOfTopic(topic: TopicId): SectionId {
  const found = SECTIONS.find((s) => (TOPICS_BY_SECTION[s] as readonly string[]).includes(topic));
  if (!found) throw new Error(`Unknown topic: ${topic}`);
  return found;
}

export function isTopicInSection(section: SectionId, topic: string): boolean {
  return (TOPICS_BY_SECTION[section] as readonly string[]).includes(topic);
}

export const SECTION_LABELS: Record<SectionId, { part: string; title: string }> = {
  GK_MA: { part: 'Part A', title: 'GK & Mental Ability' },
  CURRENT_AFFAIRS: { part: 'Part B', title: 'Current Affairs' },
  LAW_APTITUDE: { part: 'Part C', title: 'Aptitude for Law' },
};

export const TOPIC_LABELS: Record<TopicId, string> = {
  HISTORY: 'History',
  GEOGRAPHY: 'Geography',
  ECONOMICS: 'Economics',
  POLITY: 'Polity',
  SCIENCE_TECH: 'Science & Technology',
  ARTS_CULTURE: 'Arts & Culture',
  IMPORTANT_DAYS: 'Important Days',
  TELANGANA: 'Telangana GK',
  LOGICAL_REASONING: 'Logical Reasoning',
  NUMBER_SERIES: 'Number Series',
  DIRECTION_DISTANCE: 'Direction & Distance',
  ARRANGEMENTS: 'Arrangements',
  ANALOGIES: 'Analogies',
  SYLLOGISM: 'Syllogism',
  PUZZLES: 'Puzzles',
  BASIC_NUMERICAL: 'Basic Numerical Ability',
  AWARDS: 'Awards',
  SPORTS: 'Sports',
  SCIENCE_TECH_CA: 'Science & Tech (CA)',
  POLITY_CA: 'Polity (CA)',
  ECONOMY_CA: 'Economy (CA)',
  SCHEMES: 'Government Schemes',
  INTERNATIONAL: 'International',
  LEGAL_NEWS: 'Legal News',
  APPOINTMENTS: 'Appointments',
  DAYS_EVENTS: 'Days & Events',
  CONSTITUTION: 'Constitution of India',
  LEGAL_TERMS: 'Legal Terms',
  LEGAL_MAXIMS: 'Legal Maxims',
  CONTRACT: 'Law of Contract',
  CRIMINAL_LAW: 'Criminal Law',
  TORTS: 'Law of Torts',
  LEGAL_REASONING: 'Legal Reasoning',
  INTERNATIONAL_LAW: 'International Law',
  LABOUR_LAW: 'Labour Law',
  IPR: 'Intellectual Property',
  OTHER_LAWS: 'Other Laws',
  LEGAL_GK: 'Legal GK (cases & personalities)',
};

/** Part C questions must carry an explanation (validator rule). */
export const SECTIONS_REQUIRING_EXPLANATION: readonly SectionId[] = ['LAW_APTITUDE'];
