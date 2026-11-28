/**
 * Exam sections and topic tags.
 *
 * The three sections are the official TG LAWCET parts and are fixed. Topics are data: the
 * exam profile (content/exam-profiles.yaml, editable on the backend's admin page) lists the
 * topics of each part with labels and weights, and the app receives changes through sync.
 * The lists below are the built-in defaults, used until a profile says otherwise.
 *
 * `configureTaxonomy` installs the profile's topics. In strict mode (server, content tools)
 * unknown tags are rejected; in lenient mode (the app) any well-formed tag is accepted, so new
 * topics never block content on an older install.
 */

export const SECTIONS = ['GK_MA', 'CURRENT_AFFAIRS', 'LAW_APTITUDE'] as const;
export type SectionId = (typeof SECTIONS)[number];

/** A topic tag, e.g. `CONSTITUTION`. Uppercase letters, digits and underscores. */
export type TopicId = string;
export const TOPIC_ID_PATTERN = /^[A-Z][A-Z0-9_]{1,47}$/;

export const DEFAULT_TOPICS_BY_SECTION = {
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

export const DEFAULT_TOPIC_LABELS: Record<string, string> = {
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

export const SECTION_LABELS: Record<SectionId, { part: string; title: string }> = {
  GK_MA: { part: 'Part A', title: 'GK & Mental Ability' },
  CURRENT_AFFAIRS: { part: 'Part B', title: 'Current Affairs' },
  LAW_APTITUDE: { part: 'Part C', title: 'Aptitude for Law' },
};

export interface TaxonomyTopic {
  id: TopicId;
  label: string;
}

interface Registry {
  bySection: Record<SectionId, TopicId[]>;
  labels: Map<TopicId, string>;
  sectionOf: Map<TopicId, SectionId>;
  strict: boolean;
}

function build(bySection: Record<SectionId, readonly TaxonomyTopic[]>, strict: boolean): Registry {
  const registry: Registry = {
    bySection: { GK_MA: [], CURRENT_AFFAIRS: [], LAW_APTITUDE: [] },
    labels: new Map(),
    sectionOf: new Map(),
    strict,
  };
  for (const section of SECTIONS) {
    for (const t of bySection[section] ?? []) {
      if (registry.sectionOf.has(t.id)) continue;
      registry.bySection[section].push(t.id);
      registry.labels.set(t.id, t.label);
      registry.sectionOf.set(t.id, section);
    }
  }
  return registry;
}

const defaultTopics = (): Record<SectionId, TaxonomyTopic[]> => ({
  GK_MA: DEFAULT_TOPICS_BY_SECTION.GK_MA.map((id) => ({ id, label: DEFAULT_TOPIC_LABELS[id] })),
  CURRENT_AFFAIRS: DEFAULT_TOPICS_BY_SECTION.CURRENT_AFFAIRS.map((id) => ({
    id,
    label: DEFAULT_TOPIC_LABELS[id],
  })),
  LAW_APTITUDE: DEFAULT_TOPICS_BY_SECTION.LAW_APTITUDE.map((id) => ({ id, label: DEFAULT_TOPIC_LABELS[id] })),
});

let registry: Registry = build(defaultTopics(), true);

/**
 * Installs the topics of each section (from the exam profile). Sections with no topics keep
 * the built-in defaults. `strict: false` accepts unknown tags (the app).
 */
export function configureTaxonomy(
  sections?: readonly { id: SectionId; topics?: readonly TaxonomyTopic[] }[] | null,
  opts: { strict?: boolean } = {},
) {
  const topics = defaultTopics();
  for (const s of sections ?? []) if (s.topics?.length) topics[s.id] = [...s.topics];
  registry = build(topics, opts.strict ?? registry.strict);
}

/** Topics of a section, in profile order. */
export function topicsOf(section: SectionId): readonly TopicId[] {
  return registry.bySection[section];
}

export function allTopics(): TopicId[] {
  return SECTIONS.flatMap((s) => registry.bySection[s]);
}

/** Display name: from the profile, else the built-in label, else the tag in words. */
export function topicLabel(topic: TopicId): string {
  return (
    registry.labels.get(topic) ??
    DEFAULT_TOPIC_LABELS[topic] ??
    topic
      .toLowerCase()
      .split('_')
      .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
      .join(' ')
  );
}

export function isSection(value: string): value is SectionId {
  return (SECTIONS as readonly string[]).includes(value);
}

/** A known topic (in strict mode) or any well-formed tag (lenient mode). */
export function isTopic(value: string): value is TopicId {
  if (!TOPIC_ID_PATTERN.test(value)) return false;
  return registry.sectionOf.has(value) || !registry.strict;
}

/** The section a topic belongs to, if known. */
export function sectionOfTopic(topic: TopicId): SectionId | undefined {
  return registry.sectionOf.get(topic);
}

/** In lenient mode an unknown topic may sit in any section; a known one only in its own. */
export function isTopicInSection(section: SectionId, topic: string): boolean {
  const known = registry.sectionOf.get(topic);
  if (known) return known === section;
  return !registry.strict && TOPIC_ID_PATTERN.test(topic);
}

/** Part C questions must carry an explanation (validator rule). */
export const SECTIONS_REQUIRING_EXPLANATION: readonly SectionId[] = ['LAW_APTITUDE'];
