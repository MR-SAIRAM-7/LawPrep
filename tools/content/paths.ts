import path from 'node:path';

export const ROOT = path.resolve(__dirname, '..', '..');
export const CONTENT_DIR = path.join(ROOT, 'content');

export const paths = {
  examProfiles: path.join(CONTENT_DIR, 'exam-profiles.yaml'),
  sets: path.join(CONTENT_DIR, 'sets.csv'),
  passages: path.join(CONTENT_DIR, 'passages.yaml'),
  questionsDir: path.join(CONTENT_DIR, 'questions'),
  cardsDir: path.join(CONTENT_DIR, 'cards'),
  materialsDir: path.join(CONTENT_DIR, 'materials'),
  buildDir: path.join(CONTENT_DIR, 'build'),
  seed: path.join(ROOT, 'assets', 'seed', 'seed.json'),
};

export const rel = (file: string) => path.relative(ROOT, file).replaceAll('\\', '/');
