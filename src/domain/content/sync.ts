/** Pure helpers for content sync: which remote items does the phone need to download? */

export interface VersionHeader {
  id: string;
  version: number;
  status: string;
}

export interface SyncDiff {
  /** Ids to download: new on the server, or a higher version than the local copy. */
  download: string[];
  newIds: string[];
}

export function diffHeaders(remote: readonly VersionHeader[], local: ReadonlyMap<string, number>): SyncDiff {
  const download: string[] = [];
  const newIds: string[] = [];
  for (const h of remote) {
    const have = local.get(h.id);
    if (have === undefined) {
      // A retired item the phone never had is not worth downloading.
      if (h.status === 'retired') continue;
      newIds.push(h.id);
      download.push(h.id);
    } else if (have < h.version) {
      download.push(h.id);
    }
  }
  return { download, newIds };
}
