/**
 * backup.js - 데이터 백업·복원 (유료)
 */

function exportBackup() {
  PremiumManager.gate('backup', () => {
    const userId = UserManager.getCurrentUserId();
    const allData = {};

    // 모든 사용자 데이터 수집
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.includes(`_u_${userId}_`)) {
        try { allData[k] = JSON.parse(localStorage.getItem(k)); }
        catch { allData[k] = localStorage.getItem(k); }
      }
    }

    allData.__version    = '3.0';
    allData.__exportedAt = new Date().toISOString();
    allData.__userId     = userId;

    const json     = JSON.stringify(allData, null, 2);
    const now      = new Date();
    const fileName = `알바냥_백업_${now.getFullYear()}${pad2(now.getMonth()+1)}${pad2(now.getDate())}.json`;

    const isIOS    = /ipad|iphone|ipod/i.test(navigator.userAgent) && !window.MSStream;
    const isSafari = /^((?!chrome|android).)*safari/i.test(navigator.userAgent);

    if (isIOS || isSafari) {
      // iOS: 클립보드 복사
      if (navigator.clipboard) {
        navigator.clipboard.writeText(json)
          .then(() => showToast('📋 백업 데이터가 복사됐습니다. 메모장에 붙여넣어 저장하세요.'))
          .catch(() => showToast('⚠️ 복사 실패 - 브라우저 설정을 확인해주세요'));
      }
      return;
    }

    // Android/Desktop: 파일 다운로드
    try {
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement('a');
      a.href = url; a.download = fileName;
      document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(url); document.body.removeChild(a); }, 3000);
      showToast('💾 백업 파일 다운로드 중...');
    } catch (err) {
      showToast('❌ 백업 실패: ' + err.message);
    }
  });
}

function openRestoreDialog() {
  PremiumManager.gate('backup', () => {
    const isIOS    = /ipad|iphone|ipod/i.test(navigator.userAgent) && !window.MSStream;
    const isSafari = /^((?!chrome|android).)*safari/i.test(navigator.userAgent);

    if (isIOS || isSafari) {
      showPasteRestorePopup();
    } else {
      document.getElementById('restore-file-inp')?.click();
    }
  });
}

function showPasteRestorePopup() {
  let el = document.getElementById('restore-paste-overlay');
  if (!el) {
    el = document.createElement('div');
    el.id = 'restore-paste-overlay';
    el.className = 'overlay';
    el.onclick = e => { if (e.target === el) el.style.display = 'none'; };
    document.body.appendChild(el);
  }
  el.innerHTML = `
    <div class="popup">
      <h3>📂 백업 데이터 복원</h3>
      <p style="font-size:13px;color:var(--text2);margin-bottom:12px;">
        백업 시 복사한 JSON을 붙여넣어 주세요.
      </p>
      <textarea id="restore-paste-area" placeholder='{"__version":"3.0",...}'
        style="width:100%;height:140px;background:var(--surface2);border:1px solid var(--border);
               color:var(--text);border-radius:8px;padding:10px;font-size:12px;
               font-family:'JetBrains Mono';outline:none;resize:none;"></textarea>
      <div style="display:flex;gap:8px;margin-top:12px;">
        <button class="btn btn-ghost" onclick="document.getElementById('restore-paste-overlay').style.display='none'"
          style="flex:1">취소</button>
        <button class="btn btn-primary" onclick="restoreFromPaste()" style="flex:2">복원하기</button>
      </div>
    </div>`;
  el.style.display = 'flex';
}

function restoreFromPaste() {
  const text = document.getElementById('restore-paste-area')?.value?.trim();
  if (!text) { showToast('⚠️ 붙여넣을 데이터가 없습니다'); return; }
  applyRestoreData(text);
  document.getElementById('restore-paste-overlay').style.display = 'none';
}

function handleRestoreFile(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => applyRestoreData(ev.target.result);
  reader.readAsText(file);
  e.target.value = '';
}

function applyRestoreData(jsonText) {
  try {
    const data = JSON.parse(jsonText);
    if (!data || typeof data !== 'object') throw new Error('잘못된 형식');
    if (!data.__version) throw new Error('백업 파일이 아닙니다');

    const confirm = window.confirm(`📦 ${data.__exportedAt?.slice(0,10) || '?'} 백업을 복원하시겠습니까?\n현재 데이터가 덮어씌워집니다.`);
    if (!confirm) return;

    Object.entries(data).forEach(([k, v]) => {
      if (k.startsWith('__')) return; // 메타 스킵
      try { localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); }
      catch {}
    });

    showToast('✅ 복원 완료! 페이지를 새로고침합니다');
    setTimeout(() => location.reload(), 1500);
  } catch (err) {
    showToast('❌ 복원 실패: ' + err.message);
  }
}
