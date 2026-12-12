import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

/**
 * Profile photos for places that only know a user id (room posts, topic
 * messages, comments, member lists). Lookups made in the same tick go out as
 * one query, and every answer is cached for the session, so a long list asks
 * once per person.
 */
const cache = new Map<string, string | null>();
const waiting = new Map<string, Set<(url: string | null) => void>>();
let pending: Set<string> | null = null;

function flush(ids: string[]) {
  void (async () => {
    let rows: { id: string; photo_url: string | null }[] = [];
    try {
      const { data } = await supabase.from('profiles').select('id, photo_url').in('id', ids);
      rows = (data ?? []) as typeof rows;
    } catch {
      // Leave them uncached so a later screen can try again.
      for (const id of ids) waiting.delete(id);
      return;
    }
    const found = new Map(rows.map((r) => [r.id, r.photo_url]));
    for (const id of ids) {
      const url = found.get(id) ?? null;
      cache.set(id, url);
      waiting.get(id)?.forEach((cb) => cb(url));
      waiting.delete(id);
    }
  })();
}

function request(uid: string, cb: (url: string | null) => void): () => void {
  let set = waiting.get(uid);
  if (!set) {
    set = new Set();
    waiting.set(uid, set);
    if (!pending) {
      pending = new Set();
      queueMicrotask(() => {
        const ids = [...(pending ?? [])];
        pending = null;
        if (ids.length) flush(ids);
      });
    }
    pending.add(uid);
  }
  set.add(cb);
  return () => set?.delete(cb);
}

export function useProfilePhoto(uid: string | null | undefined): string | undefined {
  const [url, setUrl] = useState<string | null | undefined>(uid ? cache.get(uid) : undefined);
  const [forUid, setForUid] = useState(uid);
  if (uid !== forUid) {
    setForUid(uid);
    setUrl(uid ? cache.get(uid) : undefined);
  }

  useEffect(() => {
    if (!uid || cache.has(uid)) return;
    return request(uid, setUrl);
  }, [uid]);

  return url ?? undefined;
}
