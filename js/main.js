// 主入口：把 quiz.js 的钩子和 DOM 接上
import { initQuiz, setRenderer, getState, getCurrentQuestion, submitAnswer, nextQuestion, startAutoAdvance, stopAutoAdvance } from './quiz.js';
import { getCurrentUser, signOut, onAuthStateChange } from './auth.js';

// ======== 题库数据 ========
const QUESTIONS = [
  {
    id: 1, type: 'single', points: 10,
    text: '监督学习（Supervised Learning）的核心特征是？',
    options: [
      '不需要标注数据',
      '训练数据包含输入和对应的目标输出',
      '只处理数值数据',
      '只能用于分类问题'
    ],
    correct: [1],
    explanation: '监督学习的训练集由 (X, Y) 对组成——输入 X 和对应的标注输出 Y。分类（如垃圾邮件识别）和回归（如房价预测）都是监督学习。'
  },
  {
    id: 2, type: 'single', points: 10,
    text: '以下哪个不是常用的激活函数？',
    options: ['ReLU', 'Sigmoid', 'Tanh', 'LinearRegression'],
    correct: [3],
    explanation: 'LinearRegression 是一个回归模型，不是激活函数。常用激活函数包括 ReLU、Leaky ReLU、Sigmoid、Tanh、ELU、Softmax（用于输出层多分类）等。'
  },
  {
    id: 3, type: 'multi', points: 20,
    text: '以下哪些属于无监督学习算法？（多选）',
    options: ['K-Means', 'DBSCAN', '决策树', 'PCA', '线性回归'],
    correct: [0, 1, 3],
    explanation: 'K-Means、DBSCAN 是聚类算法，PCA 是降维算法，三者都不需要标注数据，属于无监督学习。决策树和线性回归都需要标注（监督学习）。'
  },
  {
    id: 4, type: 'single', points: 10,
    text: '训练深度学习模型时，"梯度消失"问题最容易出现在哪种网络结构中？',
    options: ['浅层网络', '深层循环网络（RNN）', 'ResNet', '单隐藏层 MLP'],
    correct: [1],
    explanation: 'RNN 按时间步展开后梯度要反向传递很多层，如果每层梯度小于 1 就会指数衰减至 0——这就是梯度消失。ResNet 通过跳跃连接（Skip Connection）缓解了这个问题。'
  },
  {
    id: 5, type: 'single', points: 10,
    text: '交叉熵损失函数（Cross-Entropy Loss）常用于什么场景？',
    options: ['二分类和多分类问题', '回归问题', '聚类问题', '强化学习'],
    correct: [0],
    explanation: '交叉熵衡量两个概率分布的差异，特别适合分类问题（Softmax 输出 + Cross-Entropy）。回归问题常用 MSE（均方误差）或 MAE（平均绝对误差）。'
  }
];

// ======== DOM 引用 ========
const dom = {};
document.addEventListener('DOMContentLoaded', () => {
  dom.questionPanel = document.getElementById('question-panel');
  dom.questionText = document.getElementById('question-text');
  dom.optionsList = document.getElementById('options-list');
  dom.feedbackPanel = document.getElementById('feedback-panel');
  dom.feedbackResult = document.getElementById('feedback-result');
  dom.feedbackExplanation = document.getElementById('feedback-explanation');
  dom.btnSubmit = document.getElementById('btn-submit');
  dom.btnPrev = document.getElementById('btn-prev');
  dom.btnNext = document.getElementById('btn-next');
  dom.btnNextNow = document.getElementById('btn-next-now');
  dom.btnCancelAdvance = document.getElementById('btn-cancel-advance');
  dom.autoCount = document.getElementById('auto-count');
  dom.progressFill = document.getElementById('progress-fill');
  dom.progressText = document.getElementById('progress-text');
  dom.doneCount = document.getElementById('done-count');
  dom.score = document.getElementById('score');
  dom.syncIndicator = document.getElementById('sync-indicator');
  dom.userEmail = document.getElementById('user-email');
  dom.authGuest = document.getElementById('auth-guest');
  dom.authUser = document.getElementById('auth-user');
  dom.btnLogout = document.getElementById('btn-logout');
  dom.finishPanel = document.getElementById('finish-panel');
  dom.finishTotal = document.getElementById('finish-total');
  dom.finishCorrect = document.getElementById('finish-correct');
  dom.finishScore = document.getElementById('finish-score');
  dom.btnRestart = document.getElementById('btn-restart');
  dom.loginOverlay = document.getElementById('login-overlay');
  dom.btnSkipLogin = document.getElementById('btn-skip-login');

  // 事件绑定
  dom.btnSubmit.addEventListener('click', handleSubmit);
  dom.btnPrev.addEventListener('click', () => { stopAutoAdvance(); prevQuestion(); });
  dom.btnNext.addEventListener('click', () => { stopAutoAdvance(); nextQuestion(); });
  dom.btnNextNow.addEventListener('click', () => { stopAutoAdvance(); nextQuestion(); });
  dom.btnCancelAdvance.addEventListener('click', () => { stopAutoAdvance(); renderQuestion(); });
  dom.btnRestart.addEventListener('click', restart);
  dom.btnLogout.addEventListener('click', async () => { await signOut(); location.reload(); });
  dom.btnSkipLogin.addEventListener('click', () => { dom.loginOverlay.classList.add('hidden'); });

  // 设置渲染钩子（quiz.js 内部调用）
  setRenderer(renderQuestion);

  // 监听登录状态
  onAuthStateChange(async (event, user) => {
    if (event === 'SIGNED_IN' && user) {
      dom.userEmail.textContent = user.email;
      dom.authGuest.classList.add('auth-hidden');
      dom.authUser.classList.remove('auth-hidden');
      dom.syncIndicator.textContent = '☁️ 云端同步中';
      dom.syncIndicator.className = 'sync-cloud';
      dom.loginOverlay.classList.add('hidden');
    } else if (event === 'SIGNED_OUT') {
      dom.authGuest.classList.remove('auth-hidden');
      dom.authUser.classList.add('auth-hidden');
      dom.syncIndicator.textContent = '💾 本地存储';
      dom.syncIndicator.className = 'sync-local';
    }
  });

  // 启动 quiz
  initQuiz(QUESTIONS).then(() => {
    dom.progressText.textContent = `0 / ${QUESTIONS.length}`;
    dom.finishTotal.textContent = QUESTIONS.length;
    renderQuestion();
    updateHeader();

    // 未登录时给个"去登录"的提示（10 秒后自动隐藏）
    setTimeout(() => {
      if (!getState().isLoggedIn) dom.loginOverlay.classList.remove('hidden');
    }, 1500);
  });
});

// ======== 渲染 ========
function renderQuestion() {
  const st = getState();
  const q = getCurrentQuestion();
  if (!q) return;

  stopAutoAdvance();
  dom.finishPanel.classList.add('hidden');
  dom.feedbackPanel.classList.add('hidden');
  dom.questionPanel.classList.remove('hidden');

  // 题目
  dom.questionText.innerHTML = `<span class="q-num">Q${st.currentIndex + 1} / ${st.total}</span> ${q.text}${q.type === 'multi' ? ' <em class="multi">(多选)</em>' : ''}`;

  // 选项
  dom.optionsList.innerHTML = '';
  q.options.forEach((opt, i) => {
    const li = document.createElement('li');
    li.className = 'option';
    li.dataset.index = i;
    li.innerHTML = `<span class="opt-letter">${String.fromCharCode(65 + i)}</span> ${opt}`;
    li.addEventListener('click', () => toggleOption(li));
    dom.optionsList.appendChild(li);
  });

  // 已答题数更新
  const answered = Object.keys(st.answers);
  dom.btnPrev.disabled = st.currentIndex === 0;
  dom.btnNext.disabled = st.currentIndex === st.total - 1;
  dom.btnSubmit.disabled = false;
  dom.btnSubmit.textContent = '提交答案';

  updateHeader();

  // 如果这道题已经答过了，直接显示反馈
  if (st.answers[st.currentIndex]) {
    showFeedback(st.answers[st.currentIndex]);
  }
}

function toggleOption(li) {
  if (dom.btnSubmit.disabled) return; // 已提交过了
  li.classList.toggle('selected');
}

// ======== 提交 ========
async function handleSubmit() {
  const st = getState();
  const q = getCurrentQuestion();
  const selected = Array.from(dom.optionsList.querySelectorAll('.selected')).map(li => parseInt(li.dataset.index));
  if (selected.length === 0) return; // 没选

  // 标记正确/错误选项
  dom.optionsList.querySelectorAll('.option').forEach(li => {
    const idx = parseInt(li.dataset.index);
    li.classList.remove('selected');
    if (q.correct.includes(idx)) li.classList.add('correct');
    else if (selected.includes(idx)) li.classList.add('wrong');
  });

  dom.btnSubmit.disabled = true;

  const result = await submitAnswer(selected);
  showFeedback({
    selected, correct: q.correct, isCorrect: result.correct,
    score: result.scoreDelta, explanation: q.explanation
  });
}

function showFeedback(fb) {
  stopAutoAdvance();

  // 正确/错误文字
  dom.feedbackResult.innerHTML = fb.isCorrect
    ? `<span class="correct">✅ 答对了！</span> +${fb.score} 分`
    : `<span class="wrong">❌ 答错了</span>（正确答案：${fb.correct.map(i => String.fromCharCode(65+i)).join(', ')}）`;

  // 解释
  dom.feedbackExplanation.innerHTML = `💡 <b>解释：</b>${fb.explanation}`;

  dom.feedbackPanel.classList.remove('hidden');

  updateHeader();

  // 最后一题时不自动跳转
  const st = getState();
  if (st.currentIndex === st.total - 1) {
    dom.btnNextNow.style.display = 'none';
    dom.btnNext.disabled = true;
    dom.btnNext.textContent = '完成！';
  } else {
    dom.btnNextNow.style.display = '';
    // 启动自动跳转
    startAutoAdvance(
      (remaining) => {
        dom.autoCount.textContent = remaining;
        const pct = (remaining / 5) * 100;
        dom.progressFill.style.width = pct + '%';
      },
      () => {} // 实际跳转在 quiz.js 的 nextQuestion 里
    );
  }
}

// ======== 上一题 ========
function prevQuestion() {
  const st = getState();
  if (st.currentIndex > 0) {
    stopAutoAdvance();
    // 手动把 index 减 1
    const qs = QUESTIONS; // 不能直接改 state.currentIndex，走 nextQuestion 的反向
    // 这里直接用 DOM 层的逻辑，不侵入 quiz.js 内部
    // 简单做法：临时跳转到上一题（quiz.js 的 nextQuestion 没提供 prev，这里直接改）
    // 用 jumpTo 替代
    import('./quiz.js').then(m => m.jumpTo(st.currentIndex - 1));
  }
}

// ======== 头部更新 ========
function updateHeader() {
  const st = getState();
  dom.progressText.textContent = `${st.currentIndex + 1} / ${st.total}`;
  dom.doneCount.textContent = st.completedCount;
  dom.score.textContent = st.score;
}

// ======== 重新开始 ========
function restart() {
  localStorage.removeItem('quiz_progress');
  location.reload();
}
