/**
 * premium.js - 프리미엄 / 사용자 계정 관리
 * 알바냥 Pro SaaS 핵심 모듈
 */

// ═══════════════════════════════════════════
// 사용자 세션 & 계정 구조
// ═══════════════════════════════════════════

const UserManager = (() => {
  const STORAGE_PREFIX = 'albapro_';

  /** 현재 로그인된 사용자 ID (게스트면 'guest') */
  function getCurrentUserId() {
    return localStorage.getItem(STORAGE_PREFIX + 'currentUser') || 'guest';
  }

  /** 사용자별 스토리지 키 생성 */
  function key(suffix) {
    return `${STORAGE_PREFIX}u_${getCurrentUserId()}_${suffix}`;
  }

  /** 사용자 데이터 읽기 */
  function get(suffix, defaultVal = null) {
    try {
      const raw = localStorage.getItem(key(suffix));
      if (raw === null) return defaultVal;
      return JSON.parse(raw);
    } catch { return defaultVal; }
  }

  /** 사용자 데이터 쓰기 */
  function set(suffix, value) {
    try {
      localStorage.setItem(key(suffix), JSON.stringify(value));
      return true;
    } catch { return false; }
  }

  /** 사용자 데이터 삭제 */
  function remove(suffix) {
    localStorage.removeItem(key(suffix));
  }

  /** 사용자 목록 */
  function listUsers() {
    const users = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(STORAGE_PREFIX + 'u_')) {
        const parts = k.split('_');
        // albapro_u_{userId}_...
        if (parts.length >= 4) {
          const uid = parts[2];
          if (!users.includes(uid)) users.push(uid);
        }
      }
    }
    return users;
  }

  /** 현재 사용자 프로필 */
  function getProfile() {
    return get('profile', {
      id: getCurrentUserId(),
      name: '사용자',
      email: '',
      joinDate: new Date().toISOString().slice(0, 10),
    });
  }

  /** 프로필 저장 */
  function saveProfile(profile) {
    set('profile', profile);
  }

  return { getCurrentUserId, key, get, set, remove, listUsers, getProfile, saveProfile };
})();


// ═══════════════════════════════════════════
// 프리미엄 관리
// ═══════════════════════════════════════════

const PremiumManager = (() => {
  /**
   * 실제 서비스에서는 서버 검증으로 교체
   * 현재는 localStorage 기반 isPremium 플래그
   */
  function isPremium() {
    const data = UserManager.get('premium', { active: false });
    if (!data.active) return false;
    // 구독 만료일 체크
    if (data.type === 'subscription' && data.expiresAt) {
      if (new Date(data.expiresAt) < new Date()) {
        // 만료 처리
        UserManager.set('premium', { active: false });
        return false;
      }
    }
    return true;
  }

  function getPlanInfo() {
    return UserManager.get('premium', { active: false, type: null, expiresAt: null });
  }

  /**
   * 프리미엄 활성화 (결제 연동 후 서버에서 호출)
   * @param {'lifetime'|'monthly'|'yearly'} type
   * @param {number} months - subscription 기간 (개월)
   */
  function activate(type = 'lifetime', months = null) {
    const data = { active: true, type, activatedAt: new Date().toISOString() };
    if (type === 'subscription' && months) {
      const exp = new Date();
      exp.setMonth(exp.getMonth() + months);
      data.expiresAt = exp.toISOString();
    }
    UserManager.set('premium', data);
    showPremiumActivatedToast();
  }

  /** 데모용: 프리미엄 토글 (개발/테스트용) */
  function toggleDemo() {
    if (isPremium()) {
      UserManager.set('premium', { active: false });
      showToast('🔓 무료 플랜으로 전환됨 (데모)');
    } else {
      activate('lifetime');
    }
    // UI 갱신
    updatePremiumUI();
  }

  function showPremiumActivatedToast() {
    showToast('🎉 프리미엄 활성화! 모든 기능을 이용하세요');
  }

  /** 프리미엄 기능 접근 시 게이트 체크 */
  function gate(featureName, onGranted, onBlocked) {
    if (isPremium()) {
      if (typeof onGranted === 'function') onGranted();
    } else {
      if (typeof onBlocked === 'function') onBlocked(featureName);
      else showUpgradeModal(featureName);
    }
  }

  return { isPremium, getPlanInfo, activate, toggleDemo, gate };
})();


// ═══════════════════════════════════════════
// 프리미엄 기능 목록 정의
// ═══════════════════════════════════════════
const PREMIUM_FEATURES = {
  salary_tax:   { icon: '🧾', name: '자동 세금 계산', desc: '4대보험·소득세 자동 공제 및 실수령액 계산' },
  pdf_export:   { icon: '📄', name: 'PDF 급여명세서', desc: '법적 효력 있는 급여명세서 PDF 출력' },
  budget:       { icon: '💰', name: '가계부·잔고 분석', desc: '지출 분류, 저축 목표, 잔고 예측' },
  backup:       { icon: '☁️', name: '데이터 백업·복원', desc: '데이터 JSON 내보내기/가져오기' },
  notification: { icon: '🔔', name: '알림 기능', desc: '출퇴근 알림, 급여일 알림 설정' },
  multi_worker: { icon: '👥', name: '다중 직원 관리', desc: '여러 직원 근태를 한 번에 관리' },
};


// ═══════════════════════════════════════════
// 업그레이드 모달
// ═══════════════════════════════════════════
function showUpgradeModal(featureKey = null) {
  const feat = featureKey ? PREMIUM_FEATURES[featureKey] : null;
  let el = document.getElementById('upgrade-modal-overlay');
  if (!el) {
    el = document.createElement('div');
    el.id = 'upgrade-modal-overlay';
    el.className = 'overlay';
    el.onclick = e => { if (e.target === el) el.style.display = 'none'; };
    document.body.appendChild(el);
  }

  const featHtml = feat ? `
    <div class="upgrade-feat-highlight">
      <span class="upgrade-feat-icon">${feat.icon}</span>
      <div>
        <div class="upgrade-feat-name">${feat.name}</div>
        <div class="upgrade-feat-desc">${feat.desc}</div>
      </div>
    </div>` : '';

  const allFeatsHtml = Object.values(PREMIUM_FEATURES).map(f => `
    <div class="upgrade-feat-item">
      <span>${f.icon}</span>
      <span>${f.name}</span>
    </div>`).join('');

  el.innerHTML = `
    <div class="upgrade-modal">
      <div class="upgrade-header">
        <div class="upgrade-crown">👑</div>
        <div class="upgrade-title">알바냥 Pro</div>
        <div class="upgrade-sub">${feat ? `'${feat.name}' 기능은 Pro 전용입니다` : '모든 기능을 무제한으로 사용하세요'}</div>
      </div>

      ${featHtml}

      <div class="upgrade-feats-grid">${allFeatsHtml}</div>

      <div class="upgrade-plans">
        <div class="upgrade-plan" onclick="selectPlan('monthly')">
          <div class="plan-badge">인기</div>
          <div class="plan-name">월 구독</div>
          <div class="plan-price">₩2,900<span>/월</span></div>
          <div class="plan-desc">언제든 해지 가능</div>
        </div>
        <div class="upgrade-plan plan-recommended" onclick="selectPlan('lifetime')">
          <div class="plan-badge plan-badge-gold">최고가치</div>
          <div class="plan-name">평생 이용권</div>
          <div class="plan-price">₩9,900<span>일회성</span></div>
          <div class="plan-desc">한 번 구매, 영구 이용</div>
        </div>
        <div class="upgrade-plan" onclick="selectPlan('yearly')">
          <div class="plan-name">연 구독</div>
          <div class="plan-price">₩19,900<span>/년</span></div>
          <div class="plan-desc">월 결제 대비 43% 절약</div>
        </div>
      </div>

      <button class="upgrade-cta" id="upgrade-cta-btn" onclick="proceedPayment()">
        🚀 지금 업그레이드
      </button>
      <button class="upgrade-demo-btn" onclick="PremiumManager.toggleDemo(); document.getElementById('upgrade-modal-overlay').style.display='none';">
        🧪 테스트용 프리미엄 체험
      </button>
      <button class="upgrade-close-btn" onclick="document.getElementById('upgrade-modal-overlay').style.display='none'">
        나중에 하기
      </button>
    </div>`;

  el.style.display = 'flex';
  window._selectedPlan = 'lifetime';
}

function selectPlan(plan) {
  window._selectedPlan = plan;
  document.querySelectorAll('.upgrade-plan').forEach(el => el.classList.remove('selected'));
  event.currentTarget.classList.add('selected');
}

function proceedPayment() {
  const plan = window._selectedPlan || 'lifetime';
  // TODO: 실제 결제 연동 (아임포트, KakaoPay, Toss 등)
  showToast('💳 결제 시스템 연동 예정 - 현재는 테스트 체험을 이용하세요');
}

function updatePremiumUI() {
  const isPro = PremiumManager.isPremium();
  // 프리미엄 배지
  const badge = document.getElementById('premium-badge');
  if (badge) {
    badge.textContent = isPro ? '👑 Pro' : '🆓 무료';
    badge.className = isPro ? 'premium-badge pro' : 'premium-badge free';
  }
  // 잠금 오버레이 갱신
  document.querySelectorAll('.premium-lock').forEach(el => {
    el.style.display = isPro ? 'none' : 'flex';
  });
  // 메뉴 항목 잠금 아이콘
  document.querySelectorAll('[data-premium]').forEach(el => {
    const lockEl = el.querySelector('.lock-icon');
    if (lockEl) lockEl.style.display = isPro ? 'none' : 'inline';
  });
}
