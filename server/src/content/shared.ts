/**
 * The app's content schema and taxonomy, shared verbatim with the server.
 * esbuild inlines these files at build time (see build.mjs); they stay the single
 * source of truth for what valid content looks like on the phone and on the server.
 */
export * from '../../../src/domain/content/schema';
export * from '../../../src/domain/content/taxonomy';
export * from '../../../src/domain/content/csvRow';
