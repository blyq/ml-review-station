// Supabase 客户端（失败时降级：返回 null，所有 DB 操作静默跳过）
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

let supabaseInstance = null;
let _warned = false;

// 返回 Supabase client；CDN 没加载就返回 null（不 throw）
export function getSupabase() {
  if (supabaseInstance) return supabaseInstance;
  
  if (typeof window !== 'undefined' && window.supabase) {
    try {
      supabaseInstance = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    } catch(e) {
      if (!_warned) { console.warn('Supabase init failed:', e.message); _warned = true; }
      return null;
    }
  } else {
    if (!_warned) { console.warn('Supabase CDN not loaded — 云同步不可用，只用本地存储'); _warned = true; }
    return null;
  }
  return supabaseInstance;
}

// 全局 auth 对象（让 auth.js 也能安全降级）
export function getSupabaseAuth() {
  const sb = getSupabase();
  return sb ? sb.auth : null;
}

// ============ 答题进度 CRUD（静默降级） ============

export async function loadProgress(userId) {
  const supabase = getSupabase();
  if (!supabase || !userId) return null;
  const { data, error } = await supabase.from('quiz_progress').select('*').eq('user_id', userId).single();
  if (error) return null;
  return data;
}

export async function saveProgress(userId, progress) {
  const supabase = getSupabase();
  if (!supabase || !userId) return false;
  const payload = {
    user_id: userId,
    current_index: progress.current_index || 0,
    completed_count: progress.completed_count || 0,
    answers: progress.answers || {},
    score: progress.score || 0,
    last_attempted_at: new Date().toISOString()
  };
  const { error } = await supabase.from('quiz_progress').upsert(payload, { onConflict: 'user_id' });
  if (error) return false;
  return true;
}

// ============ 用户设置 CRUD ============

export async function loadSettings(userId) {
  const supabase = getSupabase();
  if (!supabase || !userId) return null;
  const { data, error } = await supabase.from('user_settings').select('*').eq('user_id', userId).single();
  if (error) return null;
  return data;
}

export async function saveSettings(userId, settings) {
  const supabase = getSupabase();
  if (!supabase || !userId) return false;
  const payload = {
    user_id: userId,
    auto_advance_seconds: settings.auto_advance_seconds ?? 5,
    sound_enabled: settings.sound_enabled ?? true,
    show_explanation: settings.show_explanation ?? true,
    theme: settings.theme ?? 'light',
    updated_at: new Date().toISOString()
  };
  const { error } = await supabase.from('user_settings').upsert(payload, { onConflict: 'user_id' });
  if (error) return false;
  return true;
}
