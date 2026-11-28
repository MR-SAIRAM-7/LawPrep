/**
 * Content tooling entry point.
 *
 *   npm run content:validate              check every CSV / YAML source
 *   npm run content:build                 validate, then write content/build and assets/seed/seed.json
 *   npm run content:build -- --no-samples build without demo content
 *   npm run content:upload -- --dry-run   show what would be uploaded to Supabase
 *   npm run content:upload                upload reviewed content (needs env vars)
 *
 * Add --strict to treat warnings as errors, --verbose to list every warning.
 */
import { buildContent } from './build';
import { uploadContent } from './upload';
import { printIssues, validateContent } from './validate';

async function main() {
  const [command = 'validate', ...flags] = process.argv.slice(2);
  const strict = flags.includes('--strict');

  const bundle = validateContent();
  const questionCount = bundle.sets.reduce((n, s) => n + s.questions.length, 0);
  console.log(
    `Checked ${bundle.profiles.length} exam profiles, ${bundle.sets.length} sets, ${questionCount} questions, ${bundle.cards.length} cards`,
  );
  const { errors, warnings } = printIssues(bundle.issues, flags.includes('--verbose'));
  console.log(`${errors} errors, ${warnings} warnings`);
  if (errors > 0 || (strict && warnings > 0)) process.exit(1);

  if (command === 'validate') return;
  if (command === 'build') {
    buildContent(bundle, { includeSamples: !flags.includes('--no-samples') });
    return;
  }
  if (command === 'upload') {
    await uploadContent(bundle, { dryRun: flags.includes('--dry-run') });
    return;
  }
  console.error(`Unknown command "${command}". Use validate, build or upload.`);
  process.exit(1);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
