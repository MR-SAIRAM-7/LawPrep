/**
 * Keeps the topic list and labels in step with the synced TG LAWCET exam profile, so new
 * topics added on the server show up without an app update. The app is lenient: content
 * with a topic it has not heard of yet is still accepted.
 */
import { EXAM } from '@/config/exam';
import { configureTaxonomy } from '@/domain/content/taxonomy';
import { contentRepo } from '@/repositories/contentRepo';

export function refreshTaxonomy() {
  configureTaxonomy(contentRepo.examProfile(EXAM.profileId)?.sections ?? null, { strict: false });
}
