import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

export const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Calls an Edge Function; business errors come back as {ok:false,error}.
export async function call(name, body) {
  const { data, error } = await sb.functions.invoke(name, { body });
  if (error) {
    try { return await error.context.json(); } catch (e) { return { ok: false, error: 'Network error. Try again.' }; }
  }
  return data;
}

let profile = null;
export async function getProfile(force) {
  if (profile && !force) return profile;
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return (profile = null);
  const { data } = await sb.from('profiles').select('*').eq('id', user.id).single();
  profile = data ? { ...data, email: user.email } : null;
  return profile;
}
export const clearProfile = () => { profile = null; };
