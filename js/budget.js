/**
 * budget.js - 가계부 / 잔고 분석 모듈
 * 전체 유료 기능
 */

// ═══════════════════════════════════════════
// 카테고리 정의
// ═══════════════════════════════════════════
const EXPENSE_CATS = [
  { id:'food',      icon:'🍱', label:'식비',     color:'#ff7043' },
  { id:'transport', icon:'🚌', label:'교통비',   color:'#42a5f5' },
  { id:'housing',   icon:'🏠', label:'주거/관리비', color:'#7e57c2' },
  { id:'comm',      icon:'📱', label:'통신비',   color:'#26c6da' },
  { id:'health',    icon:'💊', label:'의료비',   color:'#ef5350' },
  { id:'entertain', icon:'🎮', label:'여가/문화', color:'#66bb6a' },
  { id:'fashion',   icon:'👗', label:'의류/미용', color:'#f06292' },
  { id:'edu',       icon:'📚', label:'교육/자기계발', color:'#ffa726' },
  { id:'saving',    icon:'🏦', label:'저축/투자', color:'#26a69a' },
  { id:'other',     icon:'💳', label:'기타',     color:'#bdbdbd' },
];

// ═══════════════════════════════════════════
// 상태
// ═══════════════════════════════════════════
let budgetExpenses = []; // [{id, date, cat, amount, memo}]
let budgetGoals    = {}; // {savingsGoal, customIncome}
let fixedExpenses  = {}; // {catId: amount}

// ═══════════════════════════════════════════
// 초기화
// ═══════════════════════════════════════════
function initBudget() {
  budgetExpenses = UserManager.get('budgetExpenses', []);
  budgetGoals    = UserManager.get('budgetGoals', {});
  fixedExpenses  = UserManager.get('fixedExpenses', {});
}

// ═══════════════════════════════════════════
// 가계부 페이지 렌더링
// ═══════════════════════════════════════════
function renderBudgetPage() {
  const container = document.getElementById('budget-container');
  if (!container) return;

  // 유료 기능 게이트
  if (!PremiumManager.isPremium()) {
    container.innerHTML = `
      <div class="premium-gate-full">
        <div class="gate-emoji">💰</div>
        <div class="gate-title">가계부 · 잔고 분석</div>
        <div class="gate-desc">급여에서 고정지출을 빼고 남은 금액을<br>자동으로 분석해 드립니다</div>
        <div class="gate-features">
          <div class="gate-feat">📊 수입·지출 시각화</div>
          <div class="gate-feat">🎯 저축 목표 설정</div>
          <div class="gate-feat">📈 잔고 예측</div>
          <div class="gate-feat">💡 소비 패턴 분석</div>
        </div>
        <button class="gate-upgrade-btn" onclick="showUpgradeModal('budget')">
          👑 Pro로 업그레이드
        </button>
      </div>`;
    return;
  }

  // 이번 달 수입 (급여 계산 결과)
  const basic  = SalaryCalc.calcBasic(curY, curM);
  const income = budgetGoals.customIncome || basic.grossPay;

  // 고정지출 합계
  const totalFixed = Object.values(fixedExpenses).reduce((a, b) => a + b, 0);

  // 이번 달 변동지출
  const monthKey = `${curY}-${pad2(curM + 1)}`;
  const thisMonthExp = budgetExpenses.filter(e => e.date?.startsWith(monthKey));
  const totalVar = thisMonthExp.reduce((a, e) => a + e.amount, 0);

  const totalExp  = totalFixed + totalVar;
  const balance   = income - totalExp;
  const saveGoal  = budgetGoals.savingsGoal || 0;
  const saveRate  = income > 0 ? ((balance / income) * 100).toFixed(1) : 0;

  // 카테고리별 지출 집계
  const catTotals = {};
  thisMonthExp.forEach(e => {
    catTotals[e.cat] = (catTotals[e.cat] || 0) + e.amount;
  });

  container.innerHTML = `
    <!-- 요약 카드 -->
    <div class="budget-summary">
      <div class="budget-card income">
        <div class="bc-label">수입</div>
        <div class="bc-amount">${income.toLocaleString()}원</div>
        <div class="bc-sub">${budgetGoals.customIncome ? '직접 입력' : '급여 자동 연동'}</div>
      </div>
      <div class="budget-card expense">
        <div class="bc-label">지출</div>
        <div class="bc-amount">-${totalExp.toLocaleString()}원</div>
        <div class="bc-sub">고정 ${totalFixed.toLocaleString()} + 변동 ${totalVar.toLocaleString()}</div>
      </div>
      <div class="budget-card balance ${balance >= 0 ? 'pos' : 'neg'}">
        <div class="bc-label">잔액</div>
        <div class="bc-amount">${balance.toLocaleString()}원</div>
        <div class="bc-sub">저축률 ${saveRate}%</div>
      </div>
    </div>

    <!-- 저축 목표 진행바 -->
    ${saveGoal > 0 ? `
    <div class="save-goal-bar">
      <div class="save-goal-info">
        <span>🎯 저축 목표: ${saveGoal.toLocaleString()}원</span>
        <span>${balance >= saveGoal ? '✅ 달성!' : `${(saveGoal - balance).toLocaleString()}원 부족`}</span>
      </div>
      <div class="progress-bar">
        <div class="progress-fill" style="width:${Math.min(Math.max(balance/saveGoal*100,0),100).toFixed(1)}%;
          background:${balance >= saveGoal ? 'var(--green)' : 'var(--accent)'}"></div>
      </div>
    </div>` : ''}

    <!-- 카테고리별 도넛 차트 -->
    <div class="budget-chart-section">
      <div class="section-title-row">
        <span>카테고리별 지출</span>
        <button class="add-exp-btn" onclick="openAddExpensePopup()">+ 지출 추가</button>
      </div>
      <div class="cat-bars">
        ${EXPENSE_CATS.filter(c => catTotals[c.id]).map(c => {
          const amt = catTotals[c.id] || 0;
          const pct = totalVar > 0 ? (amt / totalVar * 100).toFixed(1) : 0;
          return `
          <div class="cat-bar-row">
            <div class="cat-bar-label">
              <span>${c.icon}</span>
              <span>${c.label}</span>
            </div>
            <div class="cat-bar-track">
              <div class="cat-bar-fill" style="width:${pct}%;background:${c.color}"></div>
            </div>
            <div class="cat-bar-amount">${amt.toLocaleString()}원</div>
          </div>`;
        }).join('') || '<div class="empty-state">지출 내역이 없습니다</div>'}
      </div>
    </div>

    <!-- 최근 지출 내역 -->
    <div class="expense-list-section">
      <div class="section-title-row">
        <span>최근 지출 내역</span>
        <button class="text-btn" onclick="openFixedExpensePopup()">⚙ 고정지출 설정</button>
      </div>
      <div class="expense-list">
        ${thisMonthExp.slice().reverse().slice(0, 20).map(e => {
          const cat = EXPENSE_CATS.find(c => c.id === e.cat) || EXPENSE_CATS[EXPENSE_CATS.length - 1];
          return `
          <div class="expense-item">
            <div class="exp-cat-icon" style="background:${cat.color}22;color:${cat.color}">${cat.icon}</div>
            <div class="exp-info">
              <div class="exp-memo">${e.memo || cat.label}</div>
              <div class="exp-date">${e.date}</div>
            </div>
            <div class="exp-amount">-${e.amount.toLocaleString()}원</div>
            <button class="exp-del-btn" onclick="deleteExpense('${e.id}')">✕</button>
          </div>`;
        }).join('') || '<div class="empty-state">이번 달 지출 내역이 없습니다</div>'}
      </div>
    </div>

    <!-- 설정 -->
    <div class="budget-settings">
      <div class="setting-row">
        <label>수입 직접 입력</label>
        <div style="display:flex;gap:8px;align-items:center;">
          <input type="number" id="custom-income-inp" value="${budgetGoals.customIncome||''}"
            placeholder="0 = 급여 자동"
            style="width:140px;padding:8px 10px;border-radius:8px;border:1px solid var(--border);
                   background:var(--surface2);color:var(--text);font-family:'JetBrains Mono';font-size:14px;outline:none;">
          <button class="setting-save-btn" onclick="saveCustomIncome()">저장</button>
        </div>
      </div>
      <div class="setting-row">
        <label>월 저축 목표</label>
        <div style="display:flex;gap:8px;align-items:center;">
          <input type="number" id="save-goal-inp" value="${budgetGoals.savingsGoal||''}"
            placeholder="목표 금액"
            style="width:140px;padding:8px 10px;border-radius:8px;border:1px solid var(--border);
                   background:var(--surface2);color:var(--text);font-family:'JetBrains Mono';font-size:14px;outline:none;">
          <button class="setting-save-btn" onclick="saveSavingsGoal()">저장</button>
        </div>
      </div>
    </div>`;
}

// ═══════════════════════════════════════════
// 지출 추가 팝업
// ═══════════════════════════════════════════
function openAddExpensePopup(prefillCat = 'food') {
  let el = document.getElementById('add-expense-overlay');
  if (!el) {
    el = document.createElement('div');
    el.id = 'add-expense-overlay';
    el.className = 'overlay';
    el.onclick = e => { if (e.target === el) el.style.display = 'none'; };
    document.body.appendChild(el);
  }

  const today = new Date();
  const defDate = `${today.getFullYear()}-${pad2(today.getMonth()+1)}-${pad2(today.getDate())}`;

  el.innerHTML = `
    <div class="popup">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px;">
        <h3 style="margin:0;">💳 지출 입력</h3>
        <button onclick="document.getElementById('add-expense-overlay').style.display='none'"
          style="background:none;border:none;font-size:20px;cursor:pointer;color:var(--text2)">✕</button>
      </div>

      <div class="form-group">
        <label class="form-label">카테고리</label>
        <div id="exp-cats" style="display:flex;flex-wrap:wrap;gap:5px;">
          ${EXPENSE_CATS.map(c => `
            <button onclick="selExpCat('${c.id}',this)"
              id="expcat-${c.id}"
              style="padding:6px 10px;border-radius:6px;border:1px solid var(--border);
                     background:${c.id===prefillCat?c.color+'22':'var(--surface2)'};
                     color:${c.id===prefillCat?c.color:'var(--text2)'};
                     font-size:12px;font-weight:600;cursor:pointer;font-family:'Noto Sans KR';">
              ${c.icon} ${c.label}</button>`).join('')}
        </div>
      </div>

      <div class="form-group">
        <label class="form-label">금액</label>
        <div style="display:flex;align-items:center;gap:8px;">
          <input type="number" id="exp-amount" placeholder="0" min="0" step="100"
            style="flex:1;padding:12px;border-radius:8px;border:1px solid var(--border);
                   background:var(--surface2);color:var(--text);font-family:'JetBrains Mono';
                   font-size:18px;font-weight:700;outline:none;text-align:right;">
          <span style="color:var(--text2)">원</span>
        </div>
        <div style="display:flex;gap:4px;margin-top:6px;flex-wrap:wrap;">
          ${[1000,3000,5000,10000,30000,50000].map(n => `
            <button onclick="document.getElementById('exp-amount').value=${n}"
              style="padding:4px 8px;border-radius:5px;border:1px solid var(--border);
                     background:var(--surface2);color:var(--text2);font-size:11px;cursor:pointer;">
              ${n>=10000?(n/10000)+'만':n.toLocaleString()}</button>`).join('')}
        </div>
      </div>

      <div class="form-group">
        <label class="form-label">날짜</label>
        <input type="date" id="exp-date" value="${defDate}"
          style="width:100%;padding:10px 12px;border-radius:8px;border:1px solid var(--border);
                 background:var(--surface2);color:var(--text);font-size:14px;outline:none;">
      </div>

      <div class="form-group">
        <label class="form-label">메모</label>
        <input type="text" id="exp-memo" placeholder="선택 입력"
          style="width:100%;padding:10px 12px;border-radius:8px;border:1px solid var(--border);
                 background:var(--surface2);color:var(--text);font-size:14px;outline:none;font-family:'Noto Sans KR';">
      </div>

      <div style="display:flex;gap:8px;">
        <button class="btn btn-ghost" onclick="document.getElementById('add-expense-overlay').style.display='none'"
          style="flex:1">취소</button>
        <button class="btn btn-primary" onclick="saveExpense()" style="flex:2">저장</button>
      </div>
    </div>`;

  window._selExpCat = prefillCat;
  el.style.display = 'flex';
}

function selExpCat(catId, btn) {
  const cat = EXPENSE_CATS.find(c => c.id === catId);
  if (!cat) return;
  document.querySelectorAll('#exp-cats button').forEach(b => {
    b.style.background = 'var(--surface2)';
    b.style.color      = 'var(--text2)';
  });
  btn.style.background = cat.color + '22';
  btn.style.color      = cat.color;
  window._selExpCat = catId;
}

function saveExpense() {
  const amount = parseInt(document.getElementById('exp-amount')?.value || '0');
  const date   = document.getElementById('exp-date')?.value;
  const memo   = document.getElementById('exp-memo')?.value || '';
  const cat    = window._selExpCat || 'other';

  if (!amount || amount <= 0) { showToast('⚠️ 금액을 입력하세요'); return; }
  if (!date) { showToast('⚠️ 날짜를 선택하세요'); return; }

  const expense = { id: Date.now().toString(), date, cat, amount, memo };
  budgetExpenses.push(expense);
  UserManager.set('budgetExpenses', budgetExpenses);

  document.getElementById('add-expense-overlay').style.display = 'none';
  renderBudgetPage();
  showToast('✅ 지출 저장됨');
}

function deleteExpense(id) {
  budgetExpenses = budgetExpenses.filter(e => e.id !== id);
  UserManager.set('budgetExpenses', budgetExpenses);
  renderBudgetPage();
  showToast('🗑 삭제됨');
}

function saveCustomIncome() {
  const val = parseInt(document.getElementById('custom-income-inp')?.value || '0');
  budgetGoals.customIncome = val > 0 ? val : null;
  UserManager.set('budgetGoals', budgetGoals);
  renderBudgetPage();
  showToast('✅ 수입 저장됨');
}

function saveSavingsGoal() {
  const val = parseInt(document.getElementById('save-goal-inp')?.value || '0');
  budgetGoals.savingsGoal = val > 0 ? val : 0;
  UserManager.set('budgetGoals', budgetGoals);
  renderBudgetPage();
  showToast('✅ 목표 저장됨');
}

// ═══════════════════════════════════════════
// 고정지출 팝업
// ═══════════════════════════════════════════
function openFixedExpensePopup() {
  let el = document.getElementById('fixed-exp-overlay');
  if (!el) {
    el = document.createElement('div');
    el.id = 'fixed-exp-overlay';
    el.className = 'overlay';
    el.onclick = e => { if (e.target === el) el.style.display = 'none'; };
    document.body.appendChild(el);
  }

  el.innerHTML = `
    <div class="popup">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px;">
        <h3 style="margin:0;">🔒 고정지출 설정</h3>
        <button onclick="document.getElementById('fixed-exp-overlay').style.display='none'"
          style="background:none;border:none;font-size:20px;cursor:pointer;color:var(--text2)">✕</button>
      </div>
      <div style="font-size:12px;color:var(--text3);margin-bottom:14px;">매달 고정으로 나가는 항목 (0=제외)</div>
      <div style="display:flex;flex-direction:column;gap:8px;max-height:380px;overflow-y:auto;margin-bottom:16px;">
        ${EXPENSE_CATS.filter(c => c.id !== 'other').map(c => `
          <div style="display:flex;align-items:center;gap:10px;">
            <span style="font-size:18px;width:24px">${c.icon}</span>
            <label style="flex:1;font-size:13px;color:var(--text2)">${c.label}</label>
            <input type="number" id="fixed-${c.id}" min="0" step="1000"
              value="${fixedExpenses[c.id]||''}" placeholder="0"
              style="width:120px;padding:8px 10px;border-radius:8px;border:1px solid var(--border);
                     background:var(--surface2);color:var(--text);font-family:'JetBrains Mono';
                     font-size:14px;font-weight:700;text-align:right;outline:none;">
            <span style="font-size:12px;color:var(--text3)">원</span>
          </div>`).join('')}
      </div>
      <div style="display:flex;gap:8px;">
        <button class="btn btn-ghost" onclick="document.getElementById('fixed-exp-overlay').style.display='none'"
          style="flex:1">취소</button>
        <button class="btn btn-primary" onclick="saveFixedExpenses()" style="flex:2">저장</button>
      </div>
    </div>`;

  el.style.display = 'flex';
}

function saveFixedExpenses() {
  fixedExpenses = {};
  EXPENSE_CATS.filter(c => c.id !== 'other').forEach(c => {
    const v = parseInt(document.getElementById('fixed-' + c.id)?.value || '0');
    if (v > 0) fixedExpenses[c.id] = v;
  });
  UserManager.set('fixedExpenses', fixedExpenses);
  document.getElementById('fixed-exp-overlay').style.display = 'none';
  renderBudgetPage();
  showToast('✅ 고정지출 저장됨');
}
