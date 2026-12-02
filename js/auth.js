// 登录 / 注册 / 会话管理（Supabase 不可用时静默降级：始终未登录）
import { getSupabase } from './supabase-client.js';

export function onAuthStateChange(callback) {
  const supabase = getSupabase();
  if (!supabase) return () => {}; // 降级：空 unsubscribe
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    callback(event, session?.user || null);
  });
  return data?.subscription?.unsubscribe || (() => {});
}

export async function signUp(email, password) {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, message: 'Supabase 没连上，云注册暂不可用。请稍后再试。' };
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: 'https://blyq.github.io/ml-review-station/' }
  });
  if (error) {
    if (error.message?.includes('already') || error.code === '201') {
      return { ok: false, message: '这个邮箱已注册，请直接登录' };
    }
    return { ok: false, message: error.message };
  }
  if (data.user && !data.user.email_confirmed_at) {
    return { ok: true, needsConfirm: true, message: '注册成功！请去邮箱点确认链接完成激活' };
  }
  return { ok: true, user: data.user };
}

export async function signIn(email, password) {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, message: 'Supabase 没连上，登录暂不可用。请稍后再试。' };
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.message?.includes('Invalid login') || error.message?.includes('Invalid')) {
      return { ok: false, message: '邮箱或密码不对' };
    }
    if (error.message?.includes('email confirmed')) {
      return { ok: false, message: '邮箱还没确认，请先去邮箱点确认链接' };
    }
    return { ok: false, message: error.message };
  }
  return { ok: true, user: data.user };
}

export async function signOut() {
  const supabase = getSupabase();
  if (!supabase) return false;
  const { error } = await supabase.auth.signOut();
  if (error) console.warn('signOut error:', error);
  return !error;
}

export async function fetchCurrentUser() {
  const supabase = getSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getUser();
  if (error) return null;
  return data.user;
}
