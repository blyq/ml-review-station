// 答题核心逻辑
import { loadProgress, saveProgress, loadSettings, saveSettings } from './supabase-client.js';
import { fetchCurrentUser, onAuthStateChange } from './auth.js';

// ============ 状态（全局单例） ============
const state = {
  questions: [],          // 题库
  currentIndex: 0,        // 当前题号
  answers: {},            // { index: { selected, correct, score } }
  completedCount: 0,      // 已答题数
  score: 0,               // 总分
  autoAdvanceSeconds: 5,  // 自动跳转秒数
  userId: null,           // 当前登录用户 ID
  autoAdvanceTimer: null, // 自动跳转定时器
  isAuthenticating: false // 防止死循环
};

// ============ 初始化 ============
export async function initQuiz(questionsData) {
  state.questions = questionsData;
  
  // 先尝试本地 localStorage（未登录或云同步还没完成时）
  loadLocalProgress();
  
  // 监听登录状态变化
  onAuthStateChange(async (event, user) => {
    if (event === 'SIGNED_IN' && user && !state.isAuthenticating) {
      state.userId = user.id;
      await syncFromCloud();
    } else if (event === 'SIGNED_OUT') {
      state.userId = null;
      // 退出登录时把当前进度存回本地（下次再登录可以合并）
      saveLocalProgress();
    }
  });
  
  // 启动后异步拉一下当前会话（刷新页面时恢复登录态）
  setTimeout(async () => {
    const user = await fetchCurrentUser();
    if (user) {
      state.userId = user.id;
      await syncFromCloud();
    }
    renderQuestion();
  }, 100);
}

// ============ 本地存储 ============
function loadLocalProgress() {
  try {
    const raw = localStorage.getItem('quiz_progress');
    if (raw) {
      const p = JSON.parse(raw);
      state.currentIndex = p.currentIndex || 0;
      state.answers = p.answers || {};
      state.completedCount = p.completedCount || 0;
      state.score = p.score || 0;
    }
    const settingsRaw = localStorage.getItem('quiz_settings');
    if (settingsRaw) {
      const s = JSON.parse(settingsRaw);
      state.autoAdvanceSeconds = s.autoAdvanceSeconds ?? 5;
    }
  } catch(e) { console.warn('localStorage parse error:', e); }
}

function saveLocalProgress() {
  try {
    localStorage.setItem('quiz_progress', JSON.stringify({
      currentIndex: state.currentIndex,
      answers: state.answers,
      completedCount: state.completedCount,
      score: state.score
    }));
    localStorage.setItem('quiz_settings', JSON.stringify({
      autoAdvanceSeconds: state.autoAdvanceSeconds
    }));
  } catch(e) { console.warn('localStorage save error:', e); }
}

// ============ 云端同步 ============
async function syncFromCloud() {
  if (!state.userId) return;
  
  // 加载进度
  const cloudProgress = await loadProgress(state.userId);
  const cloudSettings = await loadSettings(state.userId);
  
  // 云端有进度就用云端的（覆盖本地）
  if (cloudProgress && cloudProgress.completed_count > state.completedCount) {
    state.currentIndex = cloudProgress.current_index || 0;
    state.answers = cloudProgress.answers || {};
    state.completedCount = cloudProgress.completed_count || 0;
    state.score = cloudProgress.score || 0;
  } else {
    // 本地进度更多——上传到云端
    await persistToCloud();
  }
  
  // 设置同理
  if (cloudSettings) {
    state.autoAdvanceSeconds = cloudSettings.auto_advance_seconds ?? 5;
  } else {
    await saveSettings(state.userId, { auto_advance_seconds: state.autoAdvanceSeconds });
  }
  
  saveLocalProgress();
}

async function persistToCloud() {
  if (!state.userId) return;
  await saveProgress(state.userId, {
    current_index: state.currentIndex,
    answers: state.answers,
    completed_count: state.completedCount,
    score: state.score
  });
  saveLocalProgress();
}

// ============ 答题逻辑 ============

// 提交答案（当前题）
export async function submitAnswer(selectedIndices) {
  const q = state.questions[state.currentIndex];
  if (!q) return;
  
  const correct = selectedIndices.length === q.correct.length &&
    selectedIndices.every(i => q.correct.includes(i));
  
  const scoreDelta = correct ? (q.points || 10) : 0;
  state.score += scoreDelta;
  state.completedCount++;
  state.answers[state.currentIndex] = {
    selected: selectedIndices,
    correct: q.correct,
    isCorrect: correct,
    score: scoreDelta,
    timeSpent: Date.now() - (state._questionStartTime || Date.now())
  };
  
  // 持久化（云端优先，本地兜底）
  if (state.userId) await persistToCloud();
  else saveLocalProgress();
  
  return { correct, scoreDelta, question: q };
}

// 跳到下一题
export function nextQuestion() {
  stopAutoAdvance();
  if (state.currentIndex < state.questions.length - 1) {
    state.currentIndex++;
    state._questionStartTime = Date.now();
    if (state.userId) persistToCloud();
    else saveLocalProgress();
    renderQuestion();
    return true;
  }
  return false; // 已经是最后一题
}

// 跳到指定题
export function jumpTo(index) {
  stopAutoAdvance();
  if (index >= 0 && index < state.questions.length) {
    state.currentIndex = index;
    state._questionStartTime = Date.now();
    renderQuestion();
  }
}

// ============ 自动跳转 ============
export function startAutoAdvance(onTick, onDone) {
  stopAutoAdvance();
  let remaining = state.autoAdvanceSeconds;
  onTick?.(remaining);
  state.autoAdvanceTimer = setInterval(() => {
    remaining--;
    onTick?.(remaining);
    if (remaining <= 0) {
      stopAutoAdvance();
      onDone?.();
      nextQuestion();
    }
  }, 1000);
}

export function stopAutoAdvance() {
  if (state.autoAdvanceTimer) {
    clearInterval(state.autoAdvanceTimer);
    state.autoAdvanceTimer = null;
  }
}

// ============ 渲染（由页面实现，这里只暴露钩子） ============
// 页面在 initQuiz 完成后应该提供 renderQuestion 实现
let _renderFn = null;
export function setRenderer(fn) { _renderFn = fn; }
function renderQuestion() { if (_renderFn) _renderFn(); }

// ============ 对外只读状态 ============
export function getState() {
  return {
    currentIndex: state.currentIndex,
    total: state.questions.length,
    completedCount: state.completedCount,
    score: state.score,
    answers: state.answers,
    autoAdvanceSeconds: state.autoAdvanceSeconds,
    isLoggedIn: !!state.userId,
    userId: state.userId
  };
}

export function getCurrentQuestion() {
  return state.questions[state.currentIndex] || null;
}
