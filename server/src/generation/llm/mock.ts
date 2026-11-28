/**
 * An offline stand-in for the language model, for development and tests only.
 *
 * It writes arithmetic questions ("What is 412 + 37?") that its own checker can really
 * solve, so the whole pipeline — drafting, validation, independent verification, option
 * shuffling, saving, publishing and syncing — runs end to end without an API key.
 * Everything it writes is labelled [Mock]. It is refused in production unless
 * ALLOW_MOCK_LLM=true.
 */
import { randomInt } from 'node:crypto';

import type { LlmProvider, LlmRequest, LlmResponse } from './types';

interface QuestionInput {
  section: string;
  topics: string[];
  count: number;
  passageQuestions: number;
  matchingQuestions: number;
  news?: { id: string }[] | null;
  telugu: boolean;
}

const te = (telugu: boolean, text: string) => (telugu ? `[మాక్] ${text}` : null);

function arithmeticQuestion(topic: string, telugu: boolean, extra: Partial<Record<string, unknown>> = {}) {
  const a = randomInt(100, 1000);
  const b = randomInt(10, 100);
  const sum = a + b;
  const offsets = [0, 1, -1, 10];
  const start = randomInt(0, 4);
  const values = offsets.map((_, i) => sum + offsets[(i + start) % 4]);
  const correct = values.indexOf(sum) + 1;
  return {
    topic,
    subtopic: null,
    difficulty: 'easy',
    passageRef: null,
    question: { en: `[Mock] What is ${a} + ${b}?`, te: te(telugu, `${a} + ${b} ఎంత?`) },
    listI: null,
    listII: null,
    options: values.map((v) => ({ en: String(v), te: telugu ? String(v) : null })),
    correctOption: String(correct),
    explanation: { en: `${a} + ${b} = ${sum}.`, te: te(telugu, `${a} + ${b} = ${sum}.`) },
    lawVersionNote: null,
    newsRef: null,
    ...extra,
  };
}

function questions(input: QuestionInput) {
  const passages =
    input.passageQuestions > 0
      ? [
          {
            ref: 'P1',
            title: '[Mock] Adding numbers',
            text: {
              en: '[Mock] Principle: when two amounts are combined, the result is their sum. This passage exists only so the development pipeline can exercise passage-based questions. Facts: a shop receives two deliveries of goods on the same day, and the owner wants to record the total number of items received in the register before closing time. Each question below gives the two quantities.',
              te: te(input.telugu, 'రెండు మొత్తాలను కలిపితే వచ్చేది వాటి మొత్తం.'),
            },
          },
        ]
      : [];
  const out = [];
  for (let i = 0; i < input.count; i++) {
    const topic = input.topics[i % input.topics.length];
    const extra: Record<string, unknown> = {};
    if (i < input.passageQuestions) {
      extra.passageRef = 'P1';
      if (input.topics.includes('LEGAL_REASONING')) extra.topic = 'LEGAL_REASONING';
    }
    if (input.news?.length) extra.newsRef = input.news[i % input.news.length].id;
    out.push(arithmeticQuestion(topic, input.telugu, extra));
  }
  return { passages, questions: out };
}

function verify(items: { index: number; question: string; options: string[] }[]) {
  return {
    results: items.map((item) => {
      const m = /What is (\d+) \+ (\d+)\?/.exec(item.question);
      const sum = m ? Number(m[1]) + Number(m[2]) : NaN;
      const idx = item.options.findIndex((o) => Number(o.split('\n')[0]) === sum);
      return {
        index: item.index,
        answer: idx >= 0 ? String(idx + 1) : 'none',
        confidence: idx >= 0 ? 'high' : 'low',
        issues: idx >= 0 ? [] : ['no_correct_option'],
        comment: null,
      };
    }),
  };
}

function card(input: { topic: string; telugu: boolean }) {
  const n = randomInt(1000, 10000);
  return {
    subtopic: null,
    title: { en: `[Mock] Concept ${n}: ${input.topic}`, te: te(input.telugu, `భావన ${n}`) },
    explanation: {
      en: `[Mock] This card was written by the offline development generator for ${input.topic}. Real cards are written by a language model once an API key (Anthropic, Gemini, Groq or OpenAI) is set on the server.`,
      te: te(input.telugu, 'అభివృద్ధి కోసం రాసిన నమూనా కార్డు.'),
    },
    example: null,
    keyReferences: [{ label: 'Development mode', detail: 'Mock content' }],
    remember: { en: '[Mock] Replace with real content before relying on it.', te: null },
    trap: null,
    sources: ['LawPrep development mock'],
    lawVersionDate: null,
    quickChecks: [
      arithmeticQuestion(input.topic, input.telugu),
      arithmeticQuestion(input.topic, input.telugu),
    ],
  };
}

function material(input: { topic: string; telugu: boolean }) {
  const n = randomInt(1000, 10000);
  const section = (i: number) => ({
    heading: { en: `[Mock] Part ${i}`, te: te(input.telugu, `భాగం ${i}`) },
    body: { en: `[Mock] Development text for ${input.topic}, part ${i}.`, te: null },
    bullets: [{ en: `[Mock] Point ${i}`, te: null }],
  });
  return {
    subtopic: null,
    title: { en: `[Mock] Study note ${n}: ${input.topic}`, te: te(input.telugu, `అధ్యయన గమనిక ${n}`) },
    summary: { en: '[Mock] A development study note.', te: null },
    sections: [section(1), section(2), section(3)],
    keyPoints: [{ en: '[Mock] Key point', te: null }],
    keyReferences: [],
    sources: ['LawPrep development mock'],
    lawVersionDate: null,
    readMinutes: 3,
  };
}

export function mockProvider(): LlmProvider {
  return {
    id: 'mock',
    label: 'mock:offline',
    async complete(req: LlmRequest): Promise<LlmResponse> {
      const input = (req.mockInput ?? {}) as Record<string, unknown>;
      let json: unknown;
      switch (req.purpose) {
        case 'questions':
          json = questions(input as unknown as QuestionInput);
          break;
        case 'verify':
          json = verify(input.items as { index: number; question: string; options: string[] }[]);
          break;
        case 'card':
          json = card(input as { topic: string; telugu: boolean });
          break;
        case 'material':
          json = material(input as { topic: string; telugu: boolean });
          break;
        case 'review':
          json = { approve: true, issues: [], comment: null };
          break;
        case 'explain':
          json = {
            results: (input.items as { index: number; officialAnswer: string }[]).map((i) => ({
              index: i.index,
              agreesWithKey: true,
              explanation: { en: `[Mock] Option ${i.officialAnswer} is the official answer.`, te: null },
              lawVersionNote: null,
            })),
          };
          break;
        default:
          throw new Error(`Mock provider has no handler for ${req.purpose}`);
      }
      return {
        json,
        model: 'mock:offline',
        inputTokens: req.prompt.length,
        outputTokens: JSON.stringify(json).length,
      };
    },
  };
}
