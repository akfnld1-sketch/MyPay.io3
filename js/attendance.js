/**
 * attendance.js - 근태 기록 핵심 로직
 * 무료 기능: 기본 근태 기록, 달력 렌더링
 * 유료 기능: (없음 - 근태는 전부 무료)
 */

// ═══════════════════════════════════════════
// 상태
// ═══════════════════════════════════════════
let dayData   = {};   // { 'YYYY-MM-DD': { status, startTime, endTime, note, ... } }
let satToggle = {};   // { 'YYYY-MM': { 0:bool, 1:bool, ... } }  주차별 토요일 출근
let curY, curM;       // 현재 달력 연도/월

const STATUS_MAP = {
  work:     { label:'출근',    cls:'s-work',    icon:'💼' },
  leave:    { label:'연차',    cls:'s-leave',   icon:'🌿' },
  half:     { label:'반차',    cls:'s-half',    icon:'🌤' },
  early:    { label:'조퇴',    cls:'s-early',   icon:'🏃' },
  absent:   { label:'결근',    cls:'s-absent',  icon:'❌' },
  holiday:  { label:'휴무',    cls:'s-holiday', icon:'🏖' },
  public:   { label:'공휴일',  cls:'s-public',  icon:'🎌' },
  sat_work: { label:'토출근',  cls:'s-sat_work',icon:'🔵' },
  sun_work: { label:'일출근',  cls:'s-sun_work',icon:'🔴' },
};

// ═══════════════════════════════════════════
// 초기화
// ═══════════════════════════════════════════
function initAttendance() {
  const now = new Date();
  curY = now.getFullYear();
  curM = now.getMonth();
  loadDayData();
  loadSatToggle();
  renderCalendar();
  renderLeaveInfo();
}

// ═══════════════════════════════════════════
// 데이터 로드/저장
// ═══════════════════════════════════════════
function loadDayData() {
  const raw = UserManager.get('dayData', {});
  dayData = raw;
}

function saveDayData() {
  UserManager.set('dayData', dayData);
}

function loadSatToggle() {
  satToggle = UserManager.get('satToggle', {});
}

function saveSatToggle() {
  UserManager.set('satToggle', satToggle);
}

// ═══════════════════════════════════════════
// 달력 렌더링
// ═══════════════════════════════════════════
function renderCalendar() {
  const container = document.getElementById('calendar-container');
  if (!container) return;

  const today = new Date();
  const isCurrentMonth = (today.getFullYear() === curY && today.getMonth() === curM);

  // 월 표시 업데이트
  const monthTitle = document.getElementById('month-title');
  if (monthTitle) monthTitle.textContent = `${curY}년 ${curM + 1}월`;

  // 해당 월 첫날/마지막날
  const firstDay = new Date(curY, curM, 1);
  const lastDay  = new Date(curY, curM + 1, 0);
  const startDow = firstDay.getDay(); // 0=일
  const totalDays = lastDay.getDate();

  // 통계 계산
  let workDays = 0, leaveDays = 0, absentDays = 0, totalWorkMinutes = 0;
  for (let d = 1; d <= totalDays; d++) {
    const key = dateKey(curY, curM, d);
    const dd = dayData[key];
    if (!dd) continue;
    if (dd.status === 'work' || dd.status === 'sat_work' || dd.status === 'sun_work') {
      workDays++;
      const mins = calcWorkMinutes(dd);
      totalWorkMinutes += mins;
    }
    if (dd.status === 'leave' || dd.status === 'half') leaveDays += (dd.status === 'half' ? 0.5 : 1);
    if (dd.status === 'absent') absentDays++;
  }

  // 통계 카드 갱신
  updateStatCards({ workDays, leaveDays, absentDays, totalWorkMinutes });

  // 달력 그리드 생성
  let html = `
    <div class="cal-grid">
      <div class="cal-hdr">일</div>
      <div class="cal-hdr">월</div>
      <div class="cal-hdr">화</div>
      <div class="cal-hdr">수</div>
      <div class="cal-hdr">목</div>
      <div class="cal-hdr">금</div>
      <div class="cal-hdr">토</div>`;

  // 빈 셀 (앞)
  for (let i = 0; i < startDow; i++) html += '<div class="cal-day empty"></div>';

  for (let d = 1; d <= totalDays; d++) {
    const date = new Date(curY, curM, d);
    const dow  = date.getDay();
    const key  = dateKey(curY, curM, d);
    const dd   = dayData[key] || {};
    const isToday = isCurrentMonth && today.getDate() === d;

    let cls = 'cal-day';
    if (isToday) cls += ' today';
    if (dow === 0) cls += ' is-sun';
    if (dow === 6) cls += ' is-sat';

    // 토요일 출근 여부 확인
    const weekIdx = Math.floor((d + startDow - 1) / 7);
    const satKey  = `${curY}-${pad2(curM + 1)}`;
    const satOn   = satToggle[satKey]?.[weekIdx] || false;
    const sunOn   = false; // 일요일 출근 = 개별 기록
    if (dow === 6 && satOn) cls += ' sat-on';

    const statusInfo = STATUS_MAP[dd.status] || null;
    const statusHtml = statusInfo ? `<span class="ds ${statusInfo.cls}">${statusInfo.icon} ${statusInfo.label}</span>` : '';
    const timeHtml   = (dd.startTime || dd.endTime) ? `<div class="dt">${dd.startTime || '?'}~${dd.endTime || '?'}</div>` : '';

    // 초과근무 배지
    const otMin = calcOvertimeMinutes(dd);
    const otBadge = otMin > 0 ? `<div class="ot-b">+${Math.floor(otMin/60)}h</div>` : '';

    html += `
      <div class="${cls}" onclick="openDayPopup('${key}', ${d})">
        <div class="dn">${d}</div>
        ${statusHtml}
        ${timeHtml}
        ${otBadge}
        ${dd.note ? `<div class="dt" style="color:var(--text3);font-size:10px;">${dd.note}</div>` : ''}
      </div>`;
  }

  // 빈 셀 (뒤)
  const remaining = 7 - ((startDow + totalDays) % 7);
  if (remaining < 7) for (let i = 0; i < remaining; i++) html += '<div class="cal-day empty"></div>';

  html += '</div>';
  container.innerHTML = html;
}

function updateStatCards({ workDays, leaveDays, absentDays, totalWorkMinutes }) {
  const h = Math.floor(totalWorkMinutes / 60);
  const m = totalWorkMinutes % 60;
  setEl('stat-work',    workDays + '일');
  setEl('stat-leave',   leaveDays + '일');
  setEl('stat-absent',  absentDays + '일');
  setEl('stat-hours',   `${h}h ${m}m`);
}

// ═══════════════════════════════════════════
// 날짜 팝업
// ═══════════════════════════════════════════
function openDayPopup(key, day) {
  const dd = dayData[key] || {};
  let el = document.getElementById('day-popup-overlay');
  if (!el) {
    el = document.createElement('div');
    el.id = 'day-popup-overlay';
    el.className = 'overlay';
    el.onclick = e => { if (e.target === el) el.style.display = 'none'; };
    document.body.appendChild(el);
  }

  const statusOpts = Object.entries(STATUS_MAP).map(([k, v]) =>
    `<div class="s-opt${dd.status === k ? ' sel' : ''}" onclick="selectStatus('${k}', this)">${v.icon} ${v.label}</div>`
  ).join('');

  const [Y, M, D] = key.split('-');
  const dateStr = `${Y}년 ${parseInt(M)}월 ${parseInt(D)}일`;

  el.innerHTML = `
    <div class="popup">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:18px;">
        <h3 style="margin:0;">${dateStr}</h3>
        <button onclick="document.getElementById('day-popup-overlay').style.display='none'"
          style="background:none;border:none;color:var(--text2);font-size:20px;cursor:pointer;">✕</button>
      </div>

      <div class="p-grid" id="status-grid">${statusOpts}</div>

      <div class="time-row">
        <label>출근</label>
        <input type="time" id="popup-start" class="t-sel" value="${dd.startTime || '09:00'}">
      </div>
      <div class="time-row">
        <label>퇴근</label>
        <input type="time" id="popup-end" class="t-sel" value="${dd.endTime || '18:00'}">
      </div>
      <textarea class="note-inp" id="popup-note" placeholder="메모 (선택)">${dd.note || ''}</textarea>

      <div class="p-btns">
        <button class="btn btn-ghost" onclick="deleteDayRecord('${key}')">삭제</button>
        <button class="btn btn-ghost" onclick="document.getElementById('day-popup-overlay').style.display='none'">취소</button>
        <button class="btn btn-primary" onclick="saveDayRecord('${key}')">저장</button>
      </div>
    </div>`;

  window._popupSelectedStatus = dd.status || null;
  el.style.display = 'flex';
}

function selectStatus(status, el) {
  document.querySelectorAll('#status-grid .s-opt').forEach(e => e.classList.remove('sel'));
  el.classList.add('sel');
  window._popupSelectedStatus = status;
}

function saveDayRecord(key) {
  const status = window._popupSelectedStatus;
  if (!status) { showToast('⚠️ 상태를 선택해주세요'); return; }
  dayData[key] = {
    status,
    startTime: document.getElementById('popup-start')?.value || null,
    endTime:   document.getElementById('popup-end')?.value   || null,
    note:      document.getElementById('popup-note')?.value  || '',
  };
  saveDayData();
  document.getElementById('day-popup-overlay').style.display = 'none';
  renderCalendar();
  showToast('✅ 저장됨');
}

function deleteDayRecord(key) {
  delete dayData[key];
  saveDayData();
  document.getElementById('day-popup-overlay').style.display = 'none';
  renderCalendar();
  showToast('🗑 삭제됨');
}

// ═══════════════════════════════════════════
// 연차 계산 (근로기준법 제60조)
// ═══════════════════════════════════════════
function renderLeaveInfo() {
  const container = document.getElementById('leave-info-container');
  if (!container) return;

  const cfg = UserManager.get('config', {});
  const hireDate = cfg.hireDate ? new Date(cfg.hireDate) : null;
  if (!hireDate) {
    container.innerHTML = `<div class="leave-empty">입사일을 설정하면 연차를 자동 계산합니다</div>`;
    return;
  }

  const today   = new Date();
  const months  = monthsDiff(hireDate, today);
  const years   = Math.floor(months / 12);

  // 1년 미만: 매월 1일씩 (최대 11일)
  // 1년 이상: 15일 + 매 2년마다 1일 (최대 25일)
  let totalLeave;
  if (months < 12) {
    totalLeave = Math.min(months, 11);
  } else {
    totalLeave = Math.min(15 + Math.floor((years - 1) / 2), 25);
  }

  // 이미 사용한 연차
  let usedLeave = 0;
  const yearStr = today.getFullYear();
  for (const [k, dd] of Object.entries(dayData)) {
    if (!k.startsWith(yearStr + '-')) continue;
    if (dd.status === 'leave') usedLeave += 1;
    if (dd.status === 'half')  usedLeave += 0.5;
  }

  const remaining = totalLeave - usedLeave;

  container.innerHTML = `
    <div class="leave-card">
      <div class="leave-row">
        <span>총 연차</span><strong>${totalLeave}일</strong>
      </div>
      <div class="leave-row">
        <span>사용</span><strong style="color:var(--red)">${usedLeave}일</strong>
      </div>
      <div class="leave-row">
        <span>잔여</span><strong style="color:var(--green)">${remaining}일</strong>
      </div>
      <div class="leave-bar">
        <div class="leave-bar-fill" style="width:${Math.min((usedLeave/totalLeave)*100,100)}%"></div>
      </div>
    </div>`;
}

// ═══════════════════════════════════════════
// 헬퍼
// ═══════════════════════════════════════════
function dateKey(y, m, d) { return `${y}-${pad2(m + 1)}-${pad2(d)}`; }
function pad2(n) { return String(n).padStart(2, '0'); }

function calcWorkMinutes(dd) {
  if (!dd || !dd.startTime || !dd.endTime) return 0;
  const [sh, sm] = dd.startTime.split(':').map(Number);
  const [eh, em] = dd.endTime.split(':').map(Number);
  const cfg = UserManager.get('config', { lunchBreak: 60 });
  const lunch = cfg.lunchBreak ?? 60;
  const total = (eh * 60 + em) - (sh * 60 + sm) - lunch;
  return Math.max(0, total);
}

function calcOvertimeMinutes(dd) {
  const cfg = UserManager.get('config', { wt: 'full' });
  const standardMins = cfg.wt === 'part' ? 240 : 480;
  const worked = calcWorkMinutes(dd);
  return Math.max(0, worked - standardMins);
}

function monthsDiff(from, to) {
  return (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
}

function setEl(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

// 월 이동
function prevMonth() {
  if (curM === 0) { curY--; curM = 11; } else curM--;
  renderCalendar();
  renderLeaveInfo();
}
function nextMonth() {
  if (curM === 11) { curY++; curM = 0; } else curM++;
  renderCalendar();
  renderLeaveInfo();
}
