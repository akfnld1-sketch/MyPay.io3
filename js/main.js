/**
 * main.js - 앱 진입점, 네비게이션, 설정
 */

// ═══════════════════════════════════════════
// 앱 초기화
// ═══════════════════════════════════════════
function initApp() {
  loadConfig();
  initAttendance();
  initBudget();
  updatePremiumUI();
  checkOnboarding();
  applyTheme();
  navigateTo('attendance'); // 기본 탭
}

// ═══════════════════════════════════════════
// 설정 (config)
// ═══════════════════════════════════════════
function loadConfig() {
  const cfg = UserManager.get('config', {
    company:    '내 회사',
    workerName: '직원',
    hourlyRate: 9860,
    lunchBreak: 60,
    wt:         'full', // full | part | freelance
    hireDate:   null,
    allowances: { tenure: 0, weekly: 0, perfect: 0, other: 0 },
  });
  // 설정 UI 반영
  const companyEl = document.getElementById('company-name');
  if (companyEl) companyEl.value = cfg.company || '';
}

function saveConfig() {
  const cfg = UserManager.get('config', {});
  cfg.company    = document.getElementById('config-company')?.value  || cfg.company;
  cfg.workerName = document.getElementById('config-worker')?.value   || cfg.workerName;
  cfg.hourlyRate = parseInt(document.getElementById('config-hourly')?.value || cfg.hourlyRate);
  cfg.lunchBreak = parseInt(document.getElementById('config-lunch')?.value  || cfg.lunchBreak);
  cfg.hireDate   = document.getElementById('config-hiredate')?.value || cfg.hireDate;
  cfg.wt         = document.querySelector('[data-wt].active')?.dataset.wt || cfg.wt;
  UserManager.set('config', cfg);
  showToast('✅ 설정 저장됨');
  renderCalendar();
  renderLeaveInfo();
  renderSalaryPage();
}

function renderConfigPage() {
  const container = document.getElementById('config-container');
  if (!container) return;
  const cfg = UserManager.get('config', {});
  const isPro = PremiumManager.isPremium();

  container.innerHTML = `
    <div class="config-section">
      <div class="config-title">👤 기본 정보</div>
      <div class="form-group">
        <label class="form-label">회사명 / 업장명</label>
        <input type="text" id="config-company" value="${cfg.company||''}"
          placeholder="회사명 입력" class="form-input">
      </div>
      <div class="form-group">
        <label class="form-label">직원 이름</label>
        <input type="text" id="config-worker" value="${cfg.workerName||''}"
          placeholder="이름 입력" class="form-input">
      </div>
      <div class="form-group">
        <label class="form-label">입사일</label>
        <input type="date" id="config-hiredate" value="${cfg.hireDate||''}" class="form-input">
      </div>
    </div>

    <div class="config-section">
      <div class="config-title">💰 급여 설정</div>
      <div class="form-group">
        <label class="form-label">시급</label>
        <div style="display:flex;align-items:center;gap:8px;">
          <input type="number" id="config-hourly" value="${cfg.hourlyRate||9860}"
            min="0" step="10" class="form-input" style="flex:1">
          <span style="color:var(--text2);font-size:13px;">원/시간</span>
        </div>
        <div style="font-size:11px;color:var(--text3);margin-top:4px;">2024년 최저시급: 9,860원</div>
      </div>
      <div class="form-group">
        <label class="form-label">점심시간</label>
        <div style="display:flex;align-items:center;gap:8px;">
          <input type="number" id="config-lunch" value="${cfg.lunchBreak||60}"
            min="0" max="120" step="10" class="form-input" style="flex:1">
          <span style="color:var(--text2);font-size:13px;">분</span>
        </div>
      </div>
    </div>

    <div class="config-section">
      <div class="config-title">🗓 근무 형태</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        ${[
          { id:'full',      label:'정규직·풀타임', icon:'💼' },
          { id:'part',      label:'아르바이트',     icon:'⏰' },
          { id:'freelance', label:'프리랜서',        icon:'🖥' },
        ].map(w => `
          <button data-wt="${w.id}" onclick="selectWT('${w.id}', this)"
            class="wt-select-btn ${cfg.wt === w.id ? 'active' : ''}">
            ${w.icon} ${w.label}
          </button>`).join('')}
      </div>
    </div>

    <!-- 수당 설정 -->
    <div class="config-section">
      <div class="config-title">🎁 수당 설정</div>
      ${['tenure','weekly','perfect','other'].map(k => {
        const labels = { tenure:'근속수당', weekly:'주휴수당 추가', perfect:'만근수당', other:'기타수당' };
        return `
        <div class="form-group">
          <label class="form-label">${labels[k]}</label>
          <div style="display:flex;align-items:center;gap:8px;">
            <input type="number" id="allow-${k}" value="${cfg.allowances?.[k]||0}"
              min="0" step="1000" class="form-input" style="flex:1">
            <span style="color:var(--text2);font-size:13px;">원</span>
          </div>
        </div>`;
      }).join('')}
    </div>

    <!-- 데이터 관리 (유료) -->
    <div class="config-section" data-premium="backup">
      <div class="config-title">
        ☁️ 데이터 관리
        ${!isPro ? '<span class="lock-icon">🔒</span>' : '<span class="pro-tag">Pro</span>'}
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="config-action-btn"
          onclick="${isPro ? 'exportBackup()' : "showUpgradeModal('backup')"}">
          📤 데이터 백업
        </button>
        <button class="config-action-btn"
          onclick="${isPro ? 'openRestoreDialog()' : "showUpgradeModal('backup')"}">
          📥 데이터 복원
        </button>
      </div>
      ${!isPro ? '<div class="config-lock-hint">🔒 Pro 전용 기능입니다</div>' : ''}
    </div>

    <button class="save-config-btn" onclick="saveConfigFull()">✅ 설정 저장</button>

    <!-- 숨겨진 파일 인풋 -->
    <input type="file" id="restore-file-inp" accept=".json" style="display:none"
      onchange="handleRestoreFile(event)">
  `;
}

function selectWT(wt, el) {
  document.querySelectorAll('[data-wt]').forEach(b => b.classList.remove('active'));
  el.classList.add('active');
}

function saveConfigFull() {
  const cfg = UserManager.get('config', {});
  cfg.company    = document.getElementById('config-company')?.value || cfg.company;
  cfg.workerName = document.getElementById('config-worker')?.value  || cfg.workerName;
  cfg.hireDate   = document.getElementById('config-hiredate')?.value|| cfg.hireDate;
  cfg.hourlyRate = parseInt(document.getElementById('config-hourly')?.value || '9860');
  cfg.lunchBreak = parseInt(document.getElementById('config-lunch')?.value  || '60');
  cfg.wt         = document.querySelector('[data-wt].active')?.dataset.wt || cfg.wt;
  cfg.allowances = {};
  ['tenure','weekly','perfect','other'].forEach(k => {
    cfg.allowances[k] = parseInt(document.getElementById('allow-'+k)?.value || '0');
  });
  UserManager.set('config', cfg);
  showToast('✅ 설정 저장됨');
  renderCalendar(); renderLeaveInfo(); renderSalaryPage();
}

// ═══════════════════════════════════════════
// 네비게이션
// ═══════════════════════════════════════════
const PAGES = {
  attendance: { render: renderCalendar,    icon:'📅', label:'근태 달력' },
  salary:     { render: renderSalaryPage,  icon:'💵', label:'급여 계산' },
  budget:     { render: renderBudgetPage,  icon:'💰', label:'가계부',     premium:'budget' },
  config:     { render: renderConfigPage,  icon:'⚙️', label:'설정' },
};

let currentPage = 'attendance';

function navigateTo(page) {
  currentPage = page;

  // 탭 활성화
  document.querySelectorAll('.nav-tab').forEach(el => {
    el.classList.toggle('active', el.dataset.page === page);
  });

  // 페이지 컨테이너 전환
  document.querySelectorAll('.page-section').forEach(el => {
    el.style.display = el.id === page + '-page' ? 'block' : 'none';
  });

  // 렌더링
  const pageInfo = PAGES[page];
  if (pageInfo?.render) pageInfo.render();
}

// ═══════════════════════════════════════════
// 테마
// ═══════════════════════════════════════════
function applyTheme() {
  const theme = UserManager.get('theme', 'light');
  document.documentElement.setAttribute('data-theme', theme);
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme') || 'light';
  const next    = current === 'light' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', next);
  UserManager.set('theme', next);
}

// ═══════════════════════════════════════════
// 온보딩
// ═══════════════════════════════════════════
function checkOnboarding() {
  const done = UserManager.get('onboardingDone', false);
  if (!done) showOnboarding();
}

let obStep = 0;
const OB_SLIDES = [
  {
    emoji: '👋',
    title: '알바냥에 오신 걸 환영해요!',
    sub: '근태·급여를 쉽고 빠르게 관리하세요',
    items: [
      { icon: '📅', title: '달력에 출근/퇴근 기록', desc: '날짜를 클릭해서 근태를 입력하세요' },
      { icon: '💵', title: '자동 급여 계산', desc: '시급을 입력하면 월급이 자동 계산됩니다' },
    ]
  },
  {
    emoji: '⚙️',
    title: '먼저 설정을 완료해요',
    sub: '시급과 근무 형태를 입력해야 급여가 계산됩니다',
    items: [
      { icon: '💰', title: '시급 입력', desc: '2024년 최저시급: 9,860원' },
      { icon: '🗓', title: '근무 형태 선택', desc: '정규직 / 아르바이트 / 프리랜서' },
      { icon: '📅', title: '입사일 입력', desc: '연차 자동 계산에 필요합니다' },
    ]
  },
  {
    emoji: '👑',
    title: 'Pro로 업그레이드하면?',
    sub: '더 많은 기능을 한 번에',
    items: [
      { icon: '🧾', title: '4대보험 자동 계산', desc: '실수령액까지 정확하게' },
      { icon: '📄', title: 'PDF 급여명세서', desc: '인쇄용 명세서 즉시 출력' },
      { icon: '💰', title: '가계부·잔고 분석', desc: '지출 관리와 저축 목표 설정' },
      { icon: '☁️', title: '데이터 백업·복원', desc: '소중한 데이터를 안전하게 보관' },
    ]
  },
];

function showOnboarding() {
  obStep = 0;
  const overlay = document.getElementById('onboarding-overlay');
  if (overlay) {
    overlay.classList.add('show');
    renderOBSlide();
  }
}

function renderOBSlide() {
  const slide = OB_SLIDES[obStep];
  if (!slide) return;

  const container = document.getElementById('ob-slide-content');
  if (container) {
    container.innerHTML = `
      <span class="ob-emoji">${slide.emoji}</span>
      <div class="ob-title">${slide.title}</div>
      <div class="ob-sub">${slide.sub}</div>
      ${slide.items.map(item => `
        <div class="ob-card">
          <div class="ob-card-icon">${item.icon}</div>
          <div class="ob-card-text"><b>${item.title}</b><br>${item.desc}</div>
        </div>`).join('')}`;
  }

  // 진행바
  const fill = document.getElementById('ob-progress-fill');
  if (fill) fill.style.width = `${((obStep + 1) / OB_SLIDES.length) * 100}%`;

  // 도트
  document.querySelectorAll('.ob-dot').forEach((dot, i) => {
    dot.className = 'ob-dot' + (i < obStep ? ' done' : i === obStep ? ' active' : '');
  });

  // 버튼
  const nextBtn = document.getElementById('ob-next');
  if (nextBtn) {
    const isLast = obStep === OB_SLIDES.length - 1;
    nextBtn.textContent = isLast ? '시작하기 🚀' : '다음 →';
  }
}

function obNext() {
  if (obStep < OB_SLIDES.length - 1) {
    obStep++;
    renderOBSlide();
  } else {
    finishOnboarding();
  }
}

function finishOnboarding() {
  UserManager.set('onboardingDone', true);
  const overlay = document.getElementById('onboarding-overlay');
  if (overlay) overlay.classList.remove('show');
  navigateTo('config'); // 설정 페이지로 바로 이동
}

// ═══════════════════════════════════════════
// 토스트
// ═══════════════════════════════════════════
function showToast(msg, duration = 2500) {
  let t = document.getElementById('toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'toast';
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.className = 'toast show';
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove('show'), duration);
}

// DOMContentLoaded
document.addEventListener('DOMContentLoaded', initApp);
