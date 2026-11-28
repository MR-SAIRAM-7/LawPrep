import { randomUUID } from 'expo-crypto';

/** RFC 4122 v4 id for attempts and other local records. */
export const newId = (): string => randomUUID();
