# 알바냥 Pro — SaaS 구조 설명서

## 📁 파일 구조

```
albanyang-pro/
├── index.html          ← 메인 진입점 (PWA 껍데기)
├── manifest.json       ← PWA 설정
├── sw.js               ← Service Worker (오프라인 지원)
│
├── css/
│   └── main.css        ← 전체 스타일 (라이트/다크 테마, 프리미엄 UI)
│
├── js/
│   ├── premium.js      ← 🔑 프리미엄/계정 관리 핵심 모듈
│   ├── attendance.js   ← 📅 근태 달력·연차 계산 (무료)
│   ├── salary.js       ← 💵 급여 계산 + 세금 공제 (세금=유료)
│   ├── budget.js       ← 💰 가계부·잔고 분석 (전체 유료)
│   ├── backup.js       ← ☁️ 데이터 백업·복원 (유료)
│   └── main.js         ← 🚀 앱 초기화, 네비게이션, 설정, 온보딩
│
└── assets/
    ├── icon-192.png    ← PWA 아이콘
    └── icon-512.png    ← PWA 아이콘 (대형)
```

---

## 🔒 무료 / 유료 기능 분리

| 기능               | 무료 | Pro |
|--------------------|:----:|:---:|
| 근태 달력 기록     | ✅  | ✅  |
| 기본 급여 계산     | ✅  | ✅  |
| 주휴수당 계산      | ✅  | ✅  |
| 연차 자동 계산     | ✅  | ✅  |
| 4대보험 자동 공제  | ❌  | ✅  |
| 소득세 계산        | ❌  | ✅  |
| 실수령액 계산      | ❌  | ✅  |
| PDF 급여명세서     | ❌  | ✅  |
| 가계부·잔고 분석   | ❌  | ✅  |
| 저축 목표 설정     | ❌  | ✅  |
| 데이터 백업·복원   | ❌  | ✅  |

---

## 💳 수익화 구조

### 가격 설계
- **월 구독**: ₩2,900/월 — 낮은 진입 장벽
- **연 구독**: ₩19,900/년 — 월 대비 43% 절약 (₩1,658/월)
- **평생 이용권**: ₩9,900 일회 — 가성비 포인트 마케팅

### 전환 포인트 (업그레이드 유도 시점)
1. 급여 계산 화면에서 "세금 공제" 섹션 클릭 시
2. 가계부 탭 진입 시
3. 사이드바 하단 상시 업그레이드 배너
4. 설정 → 데이터 백업 클릭 시

### 추후 결제 연동
- **아임포트(PortOne)**: KakaoPay, Toss, 카드 통합
- `proceedPayment()` 함수 → 결제 성공 콜백 → `PremiumManager.activate()` 호출
- 서버 검증 추가 시 `/api/verify-payment` 엔드포인트 연결

---

## 👤 사용자 데이터 구조

### 현재 (localStorage 기반)
```
localStorage key 패턴:
  albapro_u_{userId}_{suffix}

예시:
  albapro_u_guest_config      ← 설정
  albapro_u_guest_dayData     ← 근태 기록
  albapro_u_guest_premium     ← 프리미엄 상태
  albapro_u_guest_budgetExpenses ← 지출 내역
```

### 계정 기반 확장 방법
`UserManager.getCurrentUserId()` → 서버 JWT 토큰의 userId로 교체하면  
localStorage 데이터가 자동으로 사용자별로 분리됨.

---

## 🚀 배포 가이드

### Netlify (권장)
1. GitHub에 push
2. Netlify → New Site → GitHub 연결
3. Build command: (없음), Publish directory: `/`
4. 완료 → 자동 HTTPS + CDN

### Vercel
```bash
npx vercel deploy
```

### 앱스토어 등록 (추후)
- **PWA to APK**: [Bubblewrap](https://github.com/GoogleChromeLabs/bubblewrap) 또는 TWA
- **iOS**: WKWebView 래퍼 앱 (Swift 10줄)
- Google Play: TWA(Trusted Web Activity)로 등록 가능

---

## 🔧 개발 메모

### isPremium 플래그 (현재)
```javascript
// premium.js
PremiumManager.isPremium()  // true/false 반환
PremiumManager.activate('lifetime')  // 활성화
PremiumManager.toggleDemo()  // 개발 테스트용 토글
```

### 유료 기능 추가 방법
```javascript
// 새 유료 기능에 gate 적용
function myPremiumFeature() {
  PremiumManager.gate('featureKey', () => {
    // 유료 기능 실행
  });
}
```

### 다크 모드
```javascript
UserManager.set('theme', 'dark')  // 저장
document.documentElement.setAttribute('data-theme', 'dark')  // 적용
```
