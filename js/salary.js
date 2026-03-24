/**
 * salary.js - 급여 계산 모듈
 * 무료: 기본 급여 계산 (시급 × 시간)
 * 유료: 자동 세금 공제, 4대보험, 실수령액, PDF 출력
 */

// ═══════════════════════════════════════════
// 급여 계산 엔진
// ═══════════════════════════════════════════

const SalaryCalc = (() => {

  // 2024년 기준 4대보험 요율
  const INSURANCE_RATES = {
    nationalPension:   0.045,    // 국민연금 4.5%
    healthInsurance:   0.03545,  // 건강보험 3.545%
    longTermCare:      0.004591, // 장기요양 (건강보험료 × 12.95%)
    employment:        0.009,    // 고용보험 0.9%
  };

  // 2024 근로소득세 간이세액표 (월급여 기준, 부양가족 1명)
  const INCOME_TAX_TABLE = [
    { max: 1060000,  tax: 0 },
    { max: 1500000,  tax: 0.06 },
    { max: 3000000,  tax: 0.15 },
    { max: 4500000,  tax: 0.24 },
    { max: 8000000,  tax: 0.35 },
    { max: Infinity, tax: 0.38 },
  ];

  /**
   * 기본 급여 계산 (무료)
   * @returns {Object} 기본 급여 정보
   */
  function calcBasic(year, month) {
    const cfg      = UserManager.get('config', {});
    const hourly   = cfg.hourlyRate || 9860;
    const lunch    = cfg.lunchBreak ?? 60;
    const wt       = cfg.wt || 'full';

    const firstDay = new Date(year, month, 1);
    const lastDay  = new Date(year, month + 1, 0);
    const days     = dayData || {};

    let regularMins = 0, overtimeMins = 0, nightMins = 0,
        workDays    = 0, leaveDays = 0;

    for (let d = 1; d <= lastDay.getDate(); d++) {
      const key = `${year}-${pad2(month + 1)}-${pad2(d)}`;
      const dd  = days[key];
      if (!dd) continue;

      if (['work', 'sat_work', 'sun_work'].includes(dd.status)) {
        workDays++;
        const mins   = calcWorkMinutes(dd);
        const stdMin = wt === 'part' ? 240 : 480;
        const ot     = Math.max(0, mins - stdMin);
        regularMins += Math.min(mins, stdMin);
        overtimeMins += ot;
        // 야간 (22:00~06:00)
        nightMins += calcNightMinutes(dd);
      }
      if (dd.status === 'leave')  leaveDays++;
      if (dd.status === 'half')   leaveDays += 0.5;
    }

    const regularPay   = Math.round((regularMins / 60) * hourly);
    const overtimePay  = Math.round((overtimeMins / 60) * hourly * 1.5);
    const nightPay     = Math.round((nightMins / 60) * hourly * 0.5);

    // 주휴수당 계산 (주 15시간 이상 시 발생)
    const weeklyPay    = calcWeeklyAllowance(year, month, hourly, regularMins);

    // 수당
    const allowances   = cfg.allowances || {};
    const bonusPay     = (allowances.tenure || 0) + (allowances.weekly || 0) +
                         (allowances.perfect || 0) + (allowances.other || 0);

    const grossPay     = regularPay + overtimePay + nightPay + weeklyPay + bonusPay;

    return {
      regularMins, overtimeMins, nightMins,
      workDays, leaveDays,
      regularPay, overtimePay, nightPay, weeklyPay, bonusPay,
      grossPay,
      hourlyRate: hourly,
    };
  }

  /**
   * 세금 공제 계산 (유료 전용)
   * @param {number} grossPay 세전 급여
   */
  function calcDeductions(grossPay) {
    const r = INSURANCE_RATES;
    const np  = Math.round(grossPay * r.nationalPension);
    const hi  = Math.round(grossPay * r.healthInsurance);
    const ltc = Math.round(hi * 0.1295); // 장기요양 = 건강보험료 × 12.95%
    const emp = Math.round(grossPay * r.employment);
    const tax = calcIncomeTax(grossPay);
    const lte = Math.round(tax * 0.1); // 지방소득세 = 소득세 × 10%

    const total = np + hi + ltc + emp + tax + lte;
    const netPay = grossPay - total;

    return {
      nationalPension:  np,
      healthInsurance:  hi,
      longTermCare:     ltc,
      employmentInsur:  emp,
      incomeTax:        tax,
      localIncomeTax:   lte,
      totalDeductions:  total,
      netPay,
    };
  }

  function calcIncomeTax(monthly) {
    for (const row of INCOME_TAX_TABLE) {
      if (monthly <= row.max) {
        return Math.round(monthly * row.tax);
      }
    }
    return Math.round(monthly * 0.38);
  }

  function calcNightMinutes(dd) {
    if (!dd.startTime || !dd.endTime) return 0;
    const [sh, sm] = dd.startTime.split(':').map(Number);
    const [eh, em] = dd.endTime.split(':').map(Number);
    const start = sh * 60 + sm;
    const end   = eh * 60 + em;
    let night = 0;
    // 22:00(1320) ~ 24:00(1440) 구간
    if (end > 1320) night += Math.min(end, 1440) - Math.max(start, 1320);
    // 00:00(0) ~ 06:00(360) 구간 (익일로 이어지는 경우)
    if (start < 360) night += Math.min(end, 360) - start;
    return Math.max(0, night);
  }

  function calcWeeklyAllowance(year, month, hourly, regularMins) {
    // 주 소정근로시간 계산 → 15시간 이상 시 주휴수당 발생
    const weeklyHours = regularMins / 60 / 4; // 단순 근사
    if (weeklyHours < 15) return 0;
    // 주휴수당 = (주 소정근로시간 / 40) × 8 × 시급
    return Math.round(Math.min(weeklyHours, 40) / 40 * 8 * hourly * 4);
  }

  return { calcBasic, calcDeductions, INSURANCE_RATES };
})();


// ═══════════════════════════════════════════
// 급여 페이지 렌더링
// ═══════════════════════════════════════════
function renderSalaryPage() {
  const container = document.getElementById('salary-container');
  if (!container) return;

  const basic = SalaryCalc.calcBasic(curY, curM);
  const isPro = PremiumManager.isPremium();

  let html = `
    <div class="sal-header">
      <h2>${curY}년 ${curM + 1}월 급여 계산서</h2>
      ${isPro ? '<span class="pro-tag">👑 Pro</span>' : '<span class="free-tag">🆓 기본</span>'}
    </div>

    <!-- 기본 급여 (무료) -->
    <div class="sal-section">
      <div class="sal-section-title">💵 기본 급여 내역</div>
      <div class="sal-row">
        <span>기본 근무 시간</span>
        <span>${(basic.regularMins / 60).toFixed(1)}h</span>
      </div>
      <div class="sal-row">
        <span>기본급</span>
        <strong>${basic.regularPay.toLocaleString()}원</strong>
      </div>
      ${basic.overtimePay > 0 ? `
      <div class="sal-row">
        <span>초과근무수당 (×1.5)</span>
        <strong>${basic.overtimePay.toLocaleString()}원</strong>
      </div>` : ''}
      ${basic.nightPay > 0 ? `
      <div class="sal-row">
        <span>야간근무수당 (×0.5)</span>
        <strong>${basic.nightPay.toLocaleString()}원</strong>
      </div>` : ''}
      ${basic.weeklyPay > 0 ? `
      <div class="sal-row">
        <span>주휴수당</span>
        <strong>${basic.weeklyPay.toLocaleString()}원</strong>
      </div>` : ''}
      ${basic.bonusPay > 0 ? `
      <div class="sal-row">
        <span>각종 수당</span>
        <strong>${basic.bonusPay.toLocaleString()}원</strong>
      </div>` : ''}
      <div class="sal-row sal-total">
        <span>세전 합계</span>
        <strong style="font-size:20px;color:var(--accent)">${basic.grossPay.toLocaleString()}원</strong>
      </div>
    </div>`;

  // 세금 공제 (유료)
  if (isPro) {
    const ded = SalaryCalc.calcDeductions(basic.grossPay);
    html += `
      <div class="sal-section">
        <div class="sal-section-title">🧾 세금·공제 내역 <span class="pro-tag">Pro</span></div>
        <div class="sal-row">
          <span>국민연금 (4.5%)</span>
          <span class="deduct">-${ded.nationalPension.toLocaleString()}원</span>
        </div>
        <div class="sal-row">
          <span>건강보험 (3.545%)</span>
          <span class="deduct">-${ded.healthInsurance.toLocaleString()}원</span>
        </div>
        <div class="sal-row">
          <span>장기요양보험</span>
          <span class="deduct">-${ded.longTermCare.toLocaleString()}원</span>
        </div>
        <div class="sal-row">
          <span>고용보험 (0.9%)</span>
          <span class="deduct">-${ded.employmentInsur.toLocaleString()}원</span>
        </div>
        <div class="sal-row">
          <span>근로소득세</span>
          <span class="deduct">-${ded.incomeTax.toLocaleString()}원</span>
        </div>
        <div class="sal-row">
          <span>지방소득세</span>
          <span class="deduct">-${ded.localIncomeTax.toLocaleString()}원</span>
        </div>
        <div class="sal-row sal-total">
          <span>총 공제액</span>
          <span class="deduct" style="font-size:18px">-${ded.totalDeductions.toLocaleString()}원</span>
        </div>
        <div class="sal-row sal-net">
          <span>🎯 실수령액</span>
          <strong style="font-size:24px;color:var(--green)">${ded.netPay.toLocaleString()}원</strong>
        </div>
      </div>

      <button class="sal-pdf-btn" onclick="exportSalaryPDF()">
        📄 급여명세서 PDF 출력
      </button>`;
  } else {
    // 유료 기능 잠금 UI
    html += `
      <div class="sal-section premium-locked-section" onclick="showUpgradeModal('salary_tax')">
        <div class="premium-lock-overlay">
          <div class="lock-badge">👑 Pro 전용</div>
          <div class="lock-title">자동 세금 계산</div>
          <div class="lock-desc">4대보험·소득세 자동 공제<br>실수령액까지 정확하게</div>
          <button class="lock-upgrade-btn">업그레이드하기 →</button>
        </div>
        <div class="sal-section-title" style="filter:blur(4px)">🧾 세금·공제 내역</div>
        <div class="sal-row" style="filter:blur(4px)">
          <span>국민연금</span><span>-???원</span>
        </div>
        <div class="sal-row" style="filter:blur(4px)">
          <span>건강보험</span><span>-???원</span>
        </div>
        <div class="sal-row sal-net" style="filter:blur(4px)">
          <span>실수령액</span><strong>???원</strong>
        </div>
      </div>`;
  }

  container.innerHTML = html;
}

// ═══════════════════════════════════════════
// PDF 출력 (유료)
// ═══════════════════════════════════════════
function exportSalaryPDF() {
  PremiumManager.gate('pdf_export', () => {
    const cfg     = UserManager.get('config', {});
    const basic   = SalaryCalc.calcBasic(curY, curM);
    const ded     = SalaryCalc.calcDeductions(basic.grossPay);
    const company = cfg.company || '회사명';
    const worker  = cfg.workerName || '직원명';

    const printWin = window.open('', '_blank');
    printWin.document.write(buildPayslipHTML({ company, worker, basic, ded, year: curY, month: curM }));
    printWin.document.close();
    printWin.print();
  });
}

function buildPayslipHTML({ company, worker, basic, ded, year, month }) {
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<title>급여명세서_${year}_${pad2(month+1)}</title>
<style>
  body { font-family: 'Malgun Gothic', sans-serif; max-width: 700px; margin: 0 auto; padding: 24px; color: #222; }
  h1 { text-align: center; font-size: 22px; border-bottom: 2px solid #333; padding-bottom: 12px; margin-bottom: 20px; }
  .info { display: flex; justify-content: space-between; margin-bottom: 20px; font-size: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
  th, td { border: 1px solid #ccc; padding: 10px 14px; font-size: 14px; }
  th { background: #f5f5f5; text-align: left; }
  td:last-child { text-align: right; font-weight: 600; }
  .total-row td { background: #eef3ff; font-weight: 700; font-size: 16px; }
  .net-row td { background: #e8f8ee; font-weight: 900; font-size: 18px; color: #1a7a3c; }
  .footer { text-align: center; font-size: 12px; color: #999; margin-top: 30px; }
  @media print { button { display: none; } }
</style>
</head>
<body>
<h1>급 여 명 세 서</h1>
<div class="info">
  <div>🏢 ${company}</div>
  <div>👤 ${worker}</div>
  <div>📅 ${year}년 ${month + 1}월분</div>
</div>

<table>
  <tr><th colspan="2">지급 내역</th></tr>
  <tr><td>기본급</td><td>${basic.regularPay.toLocaleString()}원</td></tr>
  ${basic.overtimePay > 0 ? `<tr><td>초과근무수당</td><td>${basic.overtimePay.toLocaleString()}원</td></tr>` : ''}
  ${basic.nightPay > 0    ? `<tr><td>야간근무수당</td><td>${basic.nightPay.toLocaleString()}원</td></tr>` : ''}
  ${basic.weeklyPay > 0   ? `<tr><td>주휴수당</td><td>${basic.weeklyPay.toLocaleString()}원</td></tr>` : ''}
  ${basic.bonusPay > 0    ? `<tr><td>각종 수당</td><td>${basic.bonusPay.toLocaleString()}원</td></tr>` : ''}
  <tr class="total-row"><td>세전 합계</td><td>${basic.grossPay.toLocaleString()}원</td></tr>
</table>

<table>
  <tr><th colspan="2">공제 내역</th></tr>
  <tr><td>국민연금 (4.5%)</td><td>-${ded.nationalPension.toLocaleString()}원</td></tr>
  <tr><td>건강보험 (3.545%)</td><td>-${ded.healthInsurance.toLocaleString()}원</td></tr>
  <tr><td>장기요양보험</td><td>-${ded.longTermCare.toLocaleString()}원</td></tr>
  <tr><td>고용보험 (0.9%)</td><td>-${ded.employmentInsur.toLocaleString()}원</td></tr>
  <tr><td>근로소득세</td><td>-${ded.incomeTax.toLocaleString()}원</td></tr>
  <tr><td>지방소득세</td><td>-${ded.localIncomeTax.toLocaleString()}원</td></tr>
  <tr class="total-row"><td>총 공제액</td><td>-${ded.totalDeductions.toLocaleString()}원</td></tr>
</table>

<table>
  <tr class="net-row"><td>🎯 실수령액</td><td>${ded.netPay.toLocaleString()}원</td></tr>
</table>

<div class="footer">본 명세서는 알바냥 Pro에서 자동 생성되었습니다 · ${new Date().toLocaleDateString('ko-KR')}</div>
</body>
</html>`;
}
