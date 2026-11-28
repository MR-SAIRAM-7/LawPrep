/**
 * Public runtime configuration. `EXPO_PUBLIC_*` variables are inlined at build time
 * from `.env` locally, or from EAS environment variables in cloud builds.
 * Only public values belong here: never the Supabase service-role key.
 */
export const env = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
} as const;

export const isSyncConfigured = () => Boolean(env.supabaseUrl && env.supabaseAnonKey);
