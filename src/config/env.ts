/**
 * Public runtime configuration. `EXPO_PUBLIC_*` variables are inlined at build time from
 * `.env` locally, or from EAS environment variables in cloud builds. Only public values
 * belong here: the backend URL is public; the admin token never goes into the app.
 */
const trimSlash = (url: string) => url.trim().replace(/\/+$/, '');

export const env = {
  /** The LawPrep backend, e.g. https://lawprep-api.onrender.com */
  apiUrl: trimSlash(process.env.EXPO_PUBLIC_API_URL ?? ''),
} as const;

export const isSyncConfigured = () => /^https?:\/\//.test(env.apiUrl);
