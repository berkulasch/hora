import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';
import { createClient, SupabaseClient, User } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';

/**
 * Accepts a full URL, a bare host (e.g. `abcdefgh.supabase.co`), or a bare
 * project ref (e.g. `abcdefgh`).
 */
function normalizeSupabaseUrl(raw: string | undefined): string | undefined {
  const trimmed = raw?.trim().replace(/^["']|["']$/g, '').replace(/\/+$/, '');
  if (!trimmed) return undefined;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z0-9-]+$/i.test(trimmed)) return `https://${trimmed.toLowerCase()}.supabase.co`;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(:\d+)?$/i.test(trimmed)) return `https://${trimmed}`;
  return undefined;
}

const url = normalizeSupabaseUrl(process.env.EXPO_PUBLIC_SUPABASE_URL);
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();

export const isSupabaseConfigured = Boolean(url && anonKey);
export const supabaseUrl = url ?? '';
export const supabaseAnonKey = anonKey ?? '';

export const SUPABASE_SETUP_MESSAGE =
  'Supabase is not configured. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to .env and restart the dev server.';

// Session tokens go in the Keychain/Keystore, not plain AsyncStorage.
// SecureStore values are capped around 2 KB and a Supabase session is larger,
// so the value is split into chunks. Web has no SecureStore; it keeps AsyncStorage.
const CHUNK_SIZE = 1800;

const secureSessionStorage = {
  async getItem(key: string): Promise<string | null> {
    const count = await SecureStore.getItemAsync(`${key}.n`);
    if (count != null) {
      const parts = await Promise.all(
        Array.from({ length: Number(count) }, (_, i) => SecureStore.getItemAsync(`${key}.${i}`)),
      );
      return parts.some((p) => p == null) ? null : parts.join('');
    }
    // One-time migration of a session saved by older builds in AsyncStorage.
    const legacy = await AsyncStorage.getItem(key);
    if (legacy != null) {
      await secureSessionStorage.setItem(key, legacy);
      await AsyncStorage.removeItem(key);
    }
    return legacy;
  },
  async setItem(key: string, value: string): Promise<void> {
    await secureSessionStorage.removeItem(key);
    const chunks = value.match(new RegExp(`[\\s\\S]{1,${CHUNK_SIZE}}`, 'g')) ?? [''];
    await Promise.all(chunks.map((c, i) => SecureStore.setItemAsync(`${key}.${i}`, c)));
    await SecureStore.setItemAsync(`${key}.n`, String(chunks.length));
  },
  async removeItem(key: string): Promise<void> {
    const count = Number((await SecureStore.getItemAsync(`${key}.n`)) ?? 0);
    await Promise.all(
      Array.from({ length: count }, (_, i) => SecureStore.deleteItemAsync(`${key}.${i}`)),
    );
    await SecureStore.deleteItemAsync(`${key}.n`);
  },
};

// A placeholder client is created when unconfigured so imports never crash;
// the app falls back to local preview mode (see isSupabaseConfigured checks).
export const supabase: SupabaseClient = createClient(
  url || 'https://placeholder.supabase.co',
  anonKey || 'placeholder-anon-key',
  {
    auth: {
      storage: Platform.OS === 'web' ? AsyncStorage : secureSessionStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  },
);

// Supabase's documented React Native setup: only refresh the session while
// the app is foregrounded, and resume immediately on return — otherwise the
// first request after backgrounding can stall waiting on a stale token.
if (isSupabaseConfigured && Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

/** Minimal user shape the app relies on (was the Firebase User). */
export type AppUser = {
  uid: string;
  email: string | null;
  displayName: string | null;
  /** Set at sign-up and cleared when first-run onboarding is finished. */
  needsOnboarding: boolean;
};

export function mapAuthUser(user: User | null | undefined): AppUser | null {
  if (!user) return null;
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  return {
    uid: user.id,
    email: user.email ?? null,
    displayName: typeof meta.display_name === 'string' ? meta.display_name : null,
    needsOnboarding: meta.needs_onboarding === true,
  };
}

/** Converts a Postgres timestamptz string to Unix ms (the app's time format). */
export function toMs(value: string | number | null | undefined): number {
  if (typeof value === 'number') return value;
  return value ? new Date(value).getTime() : Date.now();
}

/**
 * Client-generated UUID v4 for pre-allocating row ids, so photos can be
 * uploaded to a stable storage path before the row is inserted.
 */
export function newId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}
