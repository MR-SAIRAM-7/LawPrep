/**
 * Background content sync: new papers, cards and notes arrive even when the app is closed.
 *
 * Android runs the task every few hours (the system picks the exact time; the minimum is
 * 15 minutes). The task is defined at module scope and imported from the app entry
 * (index.js), so it exists when Android starts the JavaScript without any screen. It applies
 * pending database migrations first, in case it runs right after an app update.
 * In Expo Go background tasks may not run; foreground sync, pull-to-refresh and push still work.
 */
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import { isSyncConfigured } from '@/config/env';
import { db } from '@/db/client';
import migrations from '@/db/migrations/migrations';

import { notificationService } from './notificationService';
import { importBundledSeed } from './seedService';
import { syncService } from './syncService';
import { refreshTaxonomy } from './taxonomyService';

export const BACKGROUND_SYNC_TASK = 'lawprep-background-sync';
/** Minutes between background syncs (a minimum; Android decides the exact time). */
const INTERVAL_MINUTES = 4 * 60;

const runSync = async () => {
  try {
    await migrate(db, migrations);
    refreshTaxonomy();
    importBundledSeed();
    refreshTaxonomy();
    const r = await syncService.sync();
    if (r.status === 'OK') await notificationService.notifyNewSets(r.newSets);
    return r.status === 'ERROR'
      ? BackgroundTask.BackgroundTaskResult.Failed
      : BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
};

// Background tasks exist only on Android and iOS (not in the browser preview).
if (Platform.OS !== 'web') TaskManager.defineTask(BACKGROUND_SYNC_TASK, runSync);

/** Registers the periodic sync once per install (safe to call on every start). */
export async function registerBackgroundSync(): Promise<boolean> {
  if (!isSyncConfigured() || Platform.OS === 'web') return false;
  try {
    if ((await BackgroundTask.getStatusAsync()) !== BackgroundTask.BackgroundTaskStatus.Available)
      return false;
    if (!(await TaskManager.isTaskRegisteredAsync(BACKGROUND_SYNC_TASK))) {
      await BackgroundTask.registerTaskAsync(BACKGROUND_SYNC_TASK, { minimumInterval: INTERVAL_MINUTES });
    }
    return true;
  } catch {
    // Not available here (for example some Expo Go versions): foreground sync still works.
    return false;
  }
}
