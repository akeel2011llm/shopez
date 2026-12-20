import { createClient } from '@supabase/supabase-js';

/** Raised at start-up when the Supabase environment is missing or unsafe. */
export class SupabaseConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SupabaseConfigError';
  }
}

/** True when the key is a service-role / secret key, which must never ship to a browser. */
function isPrivilegedKey(key: string): boolean {
  if (key.startsWith('sb_secret_')) return true;
  const payload = key.split('.')[1];
  if (!payload) return false;
  try {
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    return (JSON.parse(json) as { role?: unknown }).role === 'service_role';
  } catch {
    return false;
  }
}

function readConfig(): { url: string; anonKey: string } {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim();
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

  const missing = [
    !url && 'VITE_SUPABASE_URL',
    !anonKey && 'VITE_SUPABASE_ANON_KEY',
  ].filter(Boolean);
  if (missing.length > 0) {
    throw new SupabaseConfigError(
      `Missing environment variable${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}. ` +
        'Copy .env.example to .env and set them to your Supabase project values.',
    );
  }

  try {
    new URL(url as string);
  } catch {
    throw new SupabaseConfigError('VITE_SUPABASE_URL is not a valid URL.');
  }
  if ((url as string).includes('your-project') || (anonKey as string).includes('your-anon-key')) {
    throw new SupabaseConfigError(
      'The Supabase variables still contain the .env.example placeholders. Replace them with your project values.',
    );
  }
  if (isPrivilegedKey(anonKey as string)) {
    throw new SupabaseConfigError(
      'VITE_SUPABASE_ANON_KEY holds a service-role key. Use the public anon key; the service-role key must never reach the browser.',
    );
  }

  return { url: url as string, anonKey: anonKey as string };
}

const { url, anonKey } = readConfig();

export const supabase = createClient(url, anonKey);

export type SupabaseClient = ReturnType<typeof createClient>;
