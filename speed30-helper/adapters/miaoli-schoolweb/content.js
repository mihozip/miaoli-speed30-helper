import {isSchoolWebNewsPage, findNewsFormFields, fillNewsDraft, restoreNewsForm} from './news-form.js';

const HOST_ID = 'speed30-schoolweb-bar';

async function sendRuntime(msg) {
  try {
    return await chrome.runtime.sendMessage(msg);
  } catch {
    return { ok: false };
  }
}

export async function mountSchoolWebHelper(doc = document) {
  if (!isSchoolWebNewsPage(doc, globalThis.location)) return null;
  const existing = doc.getElementById(HOST_ID);
  if (existing) return existing;

  const res = await sendRuntime({ type: 'GET_SCHOOLWEB_DRAFT' });
  const draft = res?.ok ? res.result : null;
  if (!draft || (!draft.title && !draft.content)) return null;

  const fields = findNewsFormFields(doc);
  if (!fields?.form) return null;

  const host = doc.createElement('div');
  host.id = HOST_ID;
  host.style.cssText = 'display:block;max-width:1100px;margin:8px auto 12px;text-align:left';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
    :host{font-family:'Microsoft JhengHei','Noto Sans TC',system-ui,sans-serif;color:#14283b}
    *{box-sizing:border-box}
    .wrap{background:#f3f7fc;border:1px solid #b9d0ea;border-left:4px solid #2c4f85;border-radius:8px;padding:10px 14px;display:flex;flex-direction:column;gap:8px;box-shadow:0 2px 8px rgba(44,79,133,.08)}
    .top{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
    .brand{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;background:#2c4f85;color:#fff;font-size:12.5px;font-weight:700}
    .title{font-size:13.5px;font-weight:700;color:#1a365d;flex:1;min-width:200px}
    .meta{font-size:12px;color:#35516c;display:flex;flex-wrap:wrap;gap:10px}
    .actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
    select{padding:5px 8px;border:1px solid #b5cce4;border-radius:5px;font:inherit;font-size:12.5px;background:#fff;color:#14283b}
    button{border:1px solid #c5d7ea;border-radius:5px;padding:6px 12px;background:#fff;color:#2c4f85;font:600 12.5px/1.2 inherit;cursor:pointer}
    button:hover{background:#edf4fc;border-color:#2c4f85}
    button.primary{background:#2c4f85;color:#fff;border-color:#2c4f85}
    button.primary:hover{background:#223f6b}
    button.warn{background:#b45309;color:#fff;border-color:#b45309}
    button[hidden]{display:none}
    .strip{background:#fff8eb;border:1px solid #f0c980;border-radius:6px;padding:8px 10px;font-size:12.5px;color:#5c3a00;display:flex;flex-wrap:wrap;align-items:center;gap:8px}
    .strip[hidden]{display:none}
    .compliance{background:#fff3f2;border:1px solid #efb4ae;border-radius:6px;padding:7px 10px;font-size:12px;color:#8c2318;line-height:1.5}
    .compliance[hidden]{display:none}
    .status{margin:0;font-size:12.5px;color:#1e4620;font-weight:600;line-height:1.5}
    .status[hidden]{display:none}
  </style>
  <div class="wrap" role="region" aria-label="公文小助手校網公告帶入條">
    <div class="top">
      <span class="brand">公文小助手｜校網草稿</span>
      <span class="title" id="draftTitle"></span>
    </div>
    <div class="meta" id="draftMeta"></div>
    <div class="compliance" id="complianceBox" hidden></div>
    <div class="actions">
      <label style="font-size:12.5px;font-weight:600;color:#244476">帶入發布範圍：
        <select id="rangePick">
          <option value="內">內部（安全預設，建議確認後再改外部）</option>
          <option value="外">外部（對外公開於學校前台）</option>
        </select>
      </label>
      <button type="button" class="primary" id="btnFill">帶入公告草稿</button>
      <button type="button" id="btnUndo" hidden>↩ 復原帶入</button>
      <button type="button" id="btnClear">清除暫存草稿</button>
      <button type="button" id="btnHide">收合</button>
    </div>
    <div class="strip" id="confirmStrip" hidden>
      <span id="confirmMsg"></span>
      <button type="button" class="warn" id="btnOverwrite">覆蓋填入</button>
      <button type="button" id="btnCancelOverwrite">取消</button>
    </div>
    <p class="status" id="statusMsg" role="status" hidden></p>
  </div>`;

  const $ = id => root.getElementById(id);
  $('draftTitle').textContent = draft.title || '（未提供標題）';
  $('rangePick').value = draft.range === '外' ? '外' : '內';

  const metaParts = [];
  if (draft.offDate) metaParts.push(`建議下架日：${draft.offDate}`);
  if (draft.links?.length) metaParts.push(`相關連結：${draft.links.length} 筆`);
  if (draft.attachments?.length) metaParts.push(`待手動上傳附件：${draft.attachments.length} 份`);
  if (draft.jobName) metaParts.push(`建議職稱：${draft.jobName}`);
  metaParts.push('絕不自動按下「確定新增」，請人工核對後送出');
  $('draftMeta').textContent = metaParts.join(' ｜ ');

  const issues = Array.isArray(draft.compliance?.errors) ? draft.compliance.errors : [];
  if (issues.length) {
    $('complianceBox').hidden = false;
    $('complianceBox').textContent = `附件上傳前提醒：${issues.join(' ')}`;
  }

  let lastPrevious = null;

  const applyFill = async (overwrite = false) => {
    $('confirmStrip').hidden = true;
    const chosenRange = $('rangePick').value === '外' ? '外' : '內';
    const result = fillNewsDraft({ ...draft, range: chosenRange }, { doc, overwrite });
    if (!result.ok && result.needsConfirm) {
      $('confirmMsg').textContent = result.reason;
      $('confirmStrip').hidden = false;
      return;
    }
    if (!result.ok) {
      $('statusMsg').hidden = false;
      $('statusMsg').style.color = '#8c2318';
      $('statusMsg').textContent = result.reason || '無法帶入草稿。';
      return;
    }
    lastPrevious = result.previous;
    $('btnUndo').hidden = false;
    await sendRuntime({ type: 'CLEAR_SCHOOLWEB_DRAFT' });
    const reminders = [];
    if (result.categoryNeedsPick) reminders.push('請人工選擇「分類」');
    reminders.push(`確認「發布範圍」（目前已設為${chosenRange === '外' ? '外部' : '內部'}）`);
    if (draft.attachments?.length) reminders.push(`手動上傳 ${draft.attachments.length} 份合規附件`);
    reminders.push('核對無誤後自行點擊底部「確定新增」');
    $('statusMsg').hidden = false;
    $('statusMsg').style.color = '#1e4620';
    $('statusMsg').textContent = `已帶入：${result.filledFields.join('、')}（已清除暫存草稿）。下一步：${reminders.join('、')}。`;
    if (result.categoryNeedsPick && fields.categorySelect) {
      fields.categorySelect.focus();
    }
  };

  $('btnFill').onclick = () => applyFill(false);
  $('btnOverwrite').onclick = () => applyFill(true);
  $('btnCancelOverwrite').onclick = () => { $('confirmStrip').hidden = true; };
  $('btnUndo').onclick = () => {
    if (!lastPrevious) return;
    restoreNewsForm(lastPrevious, doc);
    lastPrevious = null;
    $('btnUndo').hidden = true;
    $('statusMsg').hidden = false;
    $('statusMsg').style.color = '#35516c';
    $('statusMsg').textContent = '已還原帶入前的表單內容。';
  };
  $('btnClear').onclick = async () => {
    await sendRuntime({ type: 'CLEAR_SCHOOLWEB_DRAFT' });
    host.remove();
  };
  $('btnHide').onclick = () => host.remove();

  fields.form.parentElement?.insertBefore(host, fields.form);
  return host;
}

if (typeof document !== 'undefined' && typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
  mountSchoolWebHelper(document).catch(() => {});
}
