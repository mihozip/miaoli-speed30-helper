import {
  archiveChecklist, isArchivableDoc,
  partitionAutoArchiveCandidates, buildAutoArchiveRiskLines, normalizeAutoArchiveItem
} from '../adapters/miaoli-speed30/archive.js';
import {applyStoredTheme} from '../modules/theme/detect.js';
import {getSettings, getDetectedThemeHex} from '../shared/storage.js';

applyStoredTheme({ getSettings, getDetectedThemeHex }).catch(() => {});

const el = id => document.getElementById(id);
let rows = [];
let stopped = false;
let autoArchiveEnabled = false;
let batchRunning = false;
let batchAborted = false;
let pendingRiskEligible = [];
let pendingRiskSkipped = [];

function summary(note = '') {
  const readyCount = rows.filter(x => x.archiveReady && x.check.ready).length;
  const openedCount = rows.filter(x => x.opened && !x.handled).length;
  const base = `待歸檔 ${rows.length} 筆（無風險可送 ${readyCount} 筆）；已勾選 ${rows.filter(x => x.selected).length} 筆；已開啟待確認 ${openedCount} 筆；已人工核對 ${rows.filter(x => x.handled).length} 筆${stopped ? '；已中止' : ''}。`;
  el('summary').textContent = note ? `${note} ${base}` : base;
}

function formatCheck(check) {
  const parts = [];
  if (check.missing?.length) parts.push('缺少：' + check.missing.join('、'));
  if (check.warnings?.length) parts.push('提醒：' + check.warnings.join('、'));
  return parts.length ? parts.join('｜') : '資料欄位齊全，仍須人工核對原站';
}

function statusTag(row) {
  if (!row.archiveReady) return '[待確認決行註記] ';
  return row.check.ready ? '[決行註記完成・可送歸檔] ' : '[決行註記完成・請留意風險] ';
}

function updateAutoArchiveUI() {
  const btn = el('autoArchiveBtn');
  const hint = el('autoArchiveHint');
  btn.disabled = batchRunning;
  if (autoArchiveEnabled) {
    btn.textContent = '輔助自動歸檔（需風險確認）';
    hint.textContent = '已於個人設定開啟選配「輔助自動歸檔」：點擊後必先跳出風險警訊與名單，須勾選同意確認後才會執行；密件、併案、缺欄或異常一律跳過／中止交人工。';
  } else {
    btn.textContent = '輔助自動歸檔（預設關閉）';
    hint.textContent = '安全提醒：「輔助自動歸檔」目前為預設關閉狀態。如確有需求，請先至「個人設定 → 進階選配：輔助自動歸檔」主動開啟；每次執行前仍會跳出風險警訊確認。';
  }
}

async function openRow(row) {
  const result = await chrome.runtime.sendMessage({ type: 'OPEN_ARCHIVE_ITEM', id: row.id, preferArchive: true });
  if (!result?.ok) {
    summary(result?.error || '開啟失敗。');
    return false;
  }
  row.opened = true;
  const label = row.subject || '未提供主旨';
  const msg = result.action === 'archive-dialog'
    ? result.mode === 'toolbar-trigger'
      ? `已勾選並開啟「${label}」工具列「送歸檔」視窗（非決行歸檔註記、未自動送出），請核對後自行點擊原站確認鍵。`
      : `已開啟「${label}」「送歸檔」視窗（非決行歸檔註記、未自動送出），請核對後自行點擊原站確認鍵。`
    : `已開啟「${label}」公文畫面（尚未偵測到獨立「送歸檔」按鈕；已排除「決行歸檔註記」），請於原站確認後手動送歸檔。`;
  render();
  summary(msg);
  return true;
}

function render() {
  el('list').replaceChildren();
  if (!rows.length) {
    const empty = document.createElement('p');
    empty.className = 'muted';
    empty.textContent = '目前可見清單沒有已完成決行歸檔註記或待歸檔的公文。';
    el('list').append(empty);
    summary();
    return;
  }
  for (const row of rows) {
    const wrap = document.createElement('div');
    wrap.className = 'doc';

    const check = document.createElement('input');
    check.type = 'checkbox';
    check.checked = !!row.selected;
    check.disabled = stopped || batchRunning;
    check.setAttribute('aria-label', `選取 ${row.subject || row.number || row.id}`);
    check.onchange = () => {
      row.selected = check.checked;
      summary();
    };

    const title = document.createElement('strong');
    title.textContent = statusTag(row) + (row.subject || '未提供主旨');

    const meta = [
      row.number ? `文號：${row.number}` : '',
      row.decision ? `決行欄：${row.decision}` : '',
      row.opened && !row.handled ? '已開啟待人工確認' : '',
      formatCheck(row.check)
    ].filter(Boolean).join('｜');
    const detail = document.createElement('small');
    detail.textContent = meta;

    const done = document.createElement('button');
    done.className = 'secondary';
    done.textContent = row.handled ? '已人工核對' : '標記已人工核對';
    done.disabled = stopped || batchRunning;
    done.onclick = () => {
      row.handled = !row.handled;
      done.textContent = row.handled ? '已人工核對' : '標記已人工核對';
      summary();
    };

    const open = document.createElement('button');
    open.className = 'secondary';
    open.textContent = row.hasArchiveLink ? '開啟歸檔視窗' : '在原站開啟';
    open.disabled = stopped || batchRunning;
    open.onclick = () => openRow(row);

    wrap.append(check, title, detail, done, open);
    el('list').append(wrap);
  }
  summary();
}

async function loadRows({ refreshGrid = false } = {}) {
  if (refreshGrid) {
    const refreshed = await chrome.runtime.sendMessage({ type: 'REFRESH_DOCUMENTS' });
    if (!refreshed?.ok) summary(refreshed?.error || '無法重新讀取目前畫面，仍顯示上次清單。');
  }
  const [r, settings] = await Promise.all([
    chrome.runtime.sendMessage({ type: 'GET_DOCUMENTS' }),
    getSettings().catch(() => ({ autoArchiveEnabled: false }))
  ]);
  autoArchiveEnabled = !!settings?.autoArchiveEnabled;
  updateAutoArchiveUI();
  const prevMap = new Map(rows.map(x => [x.id, { selected: x.selected, handled: x.handled, opened: x.opened }]));
  rows = archiveChecklist((r.result?.items || []).filter(isArchivableDoc)).map(x => {
    const prev = prevMap.get(x.id);
    return {
      ...x,
      selected: !!prev?.selected,
      handled: !!prev?.handled,
      opened: !!prev?.opened
    };
  });
  stopped = false;
  render();
}

function closeRiskModal() {
  el('riskModal').hidden = true;
  el('riskAck').checked = false;
  el('riskConfirmGo').disabled = true;
  pendingRiskEligible = [];
  pendingRiskSkipped = [];
}

function openRiskModal(eligible, skipped) {
  pendingRiskEligible = eligible;
  pendingRiskSkipped = skipped;
  const riskUl = el('riskLines');
  riskUl.replaceChildren(...buildAutoArchiveRiskLines(eligible, skipped).map(line => {
    const li = document.createElement('li');
    li.textContent = line;
    return li;
  }));
  el('riskEligibleTitle').textContent = `本次將自動送歸檔之合格案件（${eligible.length} 筆）`;
  const eligBox = el('riskEligibleList');
  eligBox.replaceChildren(...eligible.map(row => {
    const div = document.createElement('div');
    div.textContent = `${row.number || '無文號'}｜決行：${row.decision || '待歸檔'}｜${row.subject || '未提供主旨'}`;
    return div;
  }));
  el('riskSkippedTitle').textContent = `本次將自動跳過、交由人工接管之案件（${skipped.length} 筆）`;
  const skipBox = el('riskSkippedList');
  if (!skipped.length) {
    const div = document.createElement('div');
    div.textContent = '無跳過案件。';
    skipBox.replaceChildren(div);
  } else {
    skipBox.replaceChildren(...skipped.map(({ row, reasons }) => {
      const div = document.createElement('div');
      div.textContent = `${row.number || '無文號'}｜${row.subject || '未提供主旨'} — ${reasons.join('、')}`;
      return div;
    }));
  }
  el('riskAck').checked = false;
  el('riskConfirmGo').disabled = true;
  el('riskModal').hidden = false;
  el('riskAck').focus();
}

function renderBatchResult({ submitted, verifiedRemoved, skipped, aborted, details }) {
  const box = el('batchResult');
  box.replaceChildren();
  const heading = document.createElement('strong');
  heading.textContent = `自動歸檔執行摘要：已點擊送出 ${submitted} 筆（其中 ${verifiedRemoved} 筆已確認自清單移出）｜跳過交人工 ${skipped} 筆｜中止／異常 ${aborted} 筆`;
  const ul = document.createElement('ul');
  for (const item of details) {
    const li = document.createElement('li');
    li.textContent = item;
    ul.append(li);
  }
  box.append(heading, ul);
  box.hidden = false;
}

async function runAutoArchiveBatch(eligible, initialSkipped) {
  batchRunning = true;
  batchAborted = false;
  el('batchResult').hidden = true;
  el('batchProgress').hidden = false;
  updateAutoArchiveUI();
  render();

  let submitted = 0;
  let verifiedRemoved = 0;
  let skipped = initialSkipped.length;
  let aborted = 0;
  const details = initialSkipped.map(({ row, reasons }) => `[跳過] ${row.number || row.id} ${row.subject || ''}：${reasons.join('、')}`);

  try {
    for (let i = 0; i < eligible.length; i++) {
      if (batchAborted) {
        aborted++;
        details.push(`[已中止] 尚餘 ${eligible.length - i} 筆未執行，已交由人工接管。`);
        break;
      }
      const row = eligible[i];
      el('batchProgressText').textContent = `自動歸檔處理中 ${i + 1} / ${eligible.length}：${row.number || ''} ${row.subject || ''}…`;
      const payloadItem = normalizeAutoArchiveItem(row);
      const res = await chrome.runtime.sendMessage({
        type: 'EXECUTE_AUTO_ARCHIVE_ITEM',
        item: payloadItem,
        riskConfirmed: true
      });
      if (res?.status === 'submitted') {
        submitted++;
        if (res.verifiedRemoved) {
          verifiedRemoved++;
          row.handled = true;
          row.opened = true;
          details.push(`[已送出] ${row.number || row.id} ${row.subject || ''}：已確認自清單移出`);
        } else {
          row.opened = true;
          aborted++;
          const statusNote = res.removalStatus === 'grid-unavailable'
            ? '目前讀不到待辦清單，無法確認是否已移出'
            : res.removalStatus === 'grid-empty-unconfirmed'
              ? '僅短暫讀到空清單，尚未連續確認已移出'
              : res.removalStatus === 'still-present'
                ? '該筆仍顯示於待辦清單中，無法確認是否歸檔成功'
                : '尚未確認是否已自清單移出';
          details.push(`[暫停人工接管] ${row.number || row.id} ${row.subject || ''}：已點擊送出，但${statusNote}；已暫停後續筆數，請先人工核對原站狀態。`);
          break;
        }
      } else if (res?.status === 'skipped') {
        skipped++;
        details.push(`[跳過] ${row.number || row.id} ${row.subject || ''}：${res.reason || '不符合條件'}`);
      } else {
        aborted++;
        details.push(`[中止人工接管] ${row.number || row.id} ${row.subject || ''}：${res?.reason || '發生異常，已停在原站視窗'}`);
        break;
      }
    }
  } finally {
    batchRunning = false;
    el('batchProgress').hidden = true;
    updateAutoArchiveUI();
    renderBatchResult({ submitted, verifiedRemoved, skipped, aborted, details });
    render();
    summary('本次自動歸檔作業已結束，下一次執行仍須重新確認風險警訊。');
  }
}

el('autoArchiveBtn').onclick = async () => {
  const settings = await getSettings().catch(() => ({ autoArchiveEnabled: false }));
  autoArchiveEnabled = !!settings?.autoArchiveEnabled;
  updateAutoArchiveUI();
  if (!autoArchiveEnabled) {
    summary('「輔助自動歸檔」目前為預設關閉狀態；請先至「個人設定 → 進階選配：輔助自動歸檔」主動開啟後再試。');
    return;
  }
  if (stopped) {
    summary('已中止，請點「重新讀取清單」後再繼續。');
    return;
  }
  const hasSelected = rows.some(x => x.selected);
  const pool = hasSelected ? rows.filter(x => x.selected) : rows;
  const { eligible, skipped } = partitionAutoArchiveCandidates(pool);
  if (!eligible.length) {
    const scope = hasSelected ? '已勾選項目中' : '目前清單中';
    summary(`${scope}沒有符合自動歸檔條件之一般案件（已排除 ${skipped.length} 筆密件／併案／缺欄／未註記／無開啟入口案件）。`);
    return;
  }
  openRiskModal(eligible, skipped);
};

el('riskAck').onchange = () => {
  el('riskConfirmGo').disabled = !el('riskAck').checked;
};
el('riskCancel').onclick = () => {
  closeRiskModal();
  summary('已取消自動歸檔，未執行任何送出動作。');
};
el('riskConfirmGo').onclick = async () => {
  if (!el('riskAck').checked || !pendingRiskEligible.length) return;
  const eligible = [...pendingRiskEligible];
  const skipped = [...pendingRiskSkipped];
  closeRiskModal();
  await runAutoArchiveBatch(eligible, skipped);
};
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !el('riskModal').hidden) {
    e.preventDefault();
    e.stopPropagation();
    closeRiskModal();
    summary('已取消自動歸檔，未執行任何送出動作。');
  }
});
el('abortBatch').onclick = async () => {
  batchAborted = true;
  el('batchProgressText').textContent = '中止訊號已送出，等待目前步驟停住…';
  await chrome.runtime.sendMessage({ type: 'ABORT_AUTO_ARCHIVE' }).catch(() => {});
};

el('openNext').onclick = async () => {
  if (stopped) {
    summary('已中止，請點「重新讀取清單」或重開本頁後再繼續。');
    return;
  }
  const hasSelected = rows.some(x => x.selected);
  const pool = hasSelected ? rows.filter(x => x.selected) : rows;
  const next = pool.find(x => !x.handled && !x.opened && x.archiveReady && x.check.ready);
  if (!next) {
    const alreadyOpened = pool.filter(x => !x.handled && x.opened && x.archiveReady && x.check.ready).length;
    const skipped = pool.filter(x => !x.handled && (!x.archiveReady || !x.check.ready)).length;
    const scope = hasSelected ? '已勾選項目中' : '';
    if (alreadyOpened) {
      summary(`${scope}其餘安全待歸檔案件皆已開啟過（${alreadyOpened} 筆待確認）；請先人工核對並標記「已人工核對」，或單筆點擊「開啟歸檔視窗」。`);
    } else if (skipped) {
      summary(`${scope}無其他無風險案件（已跳過 ${skipped} 筆未完成註記／缺欄／密件／併案案件，請逐筆人工檢視）。`);
    } else {
      summary(`${scope}目前沒有待開啟的案件。`);
    }
    return;
  }
  await openRow(next);
};

el('refresh').onclick = () => loadRows({ refreshGrid: true });
el('selectAll').onclick = () => {
  if (stopped || batchRunning) return;
  rows.forEach(x => { x.selected = true; });
  render();
};
el('clear').onclick = () => {
  if (batchRunning) return;
  rows.forEach(x => { x.selected = false; });
  render();
};
el('stop').onclick = () => {
  stopped = true;
  batchAborted = true;
  render();
};
el('copy').onclick = async () => {
  const lines = rows.map(x => [
    x.selected ? '已勾選' : '未勾選',
    x.handled ? '已核對' : (x.opened ? '已開啟待確認' : '未核對'),
    x.archiveReady ? '決行註記完成' : '待確認註記',
    x.number || '',
    x.decision || '',
    x.subject || '',
    formatCheck(x.check)
  ].join('\t')).join('\n');
  try {
    await navigator.clipboard.writeText(lines);
    summary('已複製核對摘要至剪貼簿。');
  } catch {
    summary('無法存取剪貼簿，請手動選取內容複製。');
  }
};

try {
  chrome.storage?.onChanged?.addListener((changes, area) => {
    if (area !== 'local' || !changes.speed30Settings) return;
    autoArchiveEnabled = !!changes.speed30Settings.newValue?.autoArchiveEnabled;
    updateAutoArchiveUI();
  });
} catch {}

loadRows();
