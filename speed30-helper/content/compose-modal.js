import {currentDocument} from '../adapters/miaoli-speed30/document.js';
import {documentBodyCandidates, getDocumentBodyText, applyDocumentBodyConfirmed} from '../adapters/miaoli-speed30/editor.js';
import {COMPOSE_AI_TASKS, buildPromptPayload, parseComposeSections} from '../modules/ai/provider.js';
import {detectHostThemeColor, resolveThemePalette, applyPaletteVars} from '../modules/theme/detect.js';
import {getSettings, getDetectedThemeHex, isContextInvalidatedError, isExtensionContextInvalidated} from '../shared/storage.js';

const MODAL_ID = 'speed30-compose-modal';
let escHandler = null;

async function copyText(value) {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}

async function sendRuntime(msg) {
  if (isExtensionContextInvalidated()) {
    return { ok: false, error: '擴充功能剛剛更新或重新載入，請先按 F5 重新整理此公文分頁。' };
  }
  try {
    return await chrome.runtime.sendMessage(msg);
  } catch (e) {
    return {
      ok: false,
      error: isContextInvalidatedError(e)
        ? '擴充功能剛剛更新或重新載入，請先按 F5 重新整理此公文分頁。'
        : '無法連線至擴充功能背景服務'
    };
  }
}

export function closeComposeModal() {
  document.getElementById(MODAL_ID)?.remove();
  if (escHandler) {
    document.removeEventListener('keydown', escHandler, true);
    escHandler = null;
  }
}

export async function openComposeModal() {
  closeComposeModal();
  if (isExtensionContextInvalidated()) return;

  const doc = currentDocument();
  if (doc.restricted) return;
  const settings = await getSettings();
  if (!settings.aiEnabled) return;

  const host = document.createElement('div');
  host.id = MODAL_ID;
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
    :host{--s30-primary:#2c4f85;--s30-primary-hover:#223f6b;--s30-soft:#edf4fc;--s30-border:#cddceb;--s30-text:#244476;--s30-on-primary:#ffffff;font-family:'Microsoft JhengHei','Noto Sans TC',system-ui,sans-serif;color:#17334a}
    *{box-sizing:border-box}
    .backdrop{position:fixed;inset:0;z-index:2147483000;background:rgba(15,23,42,.5);display:flex;align-items:center;justify-content:center;padding:18px}
    .panel{width:min(780px,96vw);max-height:90vh;background:#fff;border:1px solid var(--s30-border);border-radius:12px;box-shadow:0 20px 55px rgba(15,30,50,.28);display:flex;flex-direction:column;overflow:hidden}
    .hd{background:var(--s30-primary);color:var(--s30-on-primary);padding:12px 16px;display:flex;align-items:center;gap:10px}
    .hd h2{margin:0;font-size:16px;flex:1}
    .hd small{display:block;font-size:11.5px;opacity:.9;font-weight:400;margin-top:2px}
    .x{background:transparent;border:1px solid rgba(255,255,255,.45);color:var(--s30-on-primary);border-radius:6px;padding:4px 10px;cursor:pointer;font:inherit}
    .bd{padding:14px 16px;overflow:auto;display:flex;flex-direction:column;gap:10px;font-size:13px}
    .warn{margin:0;padding:8px 10px;border-radius:8px;background:#fff8eb;border:1px solid #f0c36d;color:#7a4b00;line-height:1.45;font-size:12.5px}
    .info{margin:0;padding:8px 10px;border-radius:8px;background:var(--s30-soft);border:1px solid var(--s30-border);color:var(--s30-text);line-height:1.45;font-size:12.5px}
    .row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
    label{font-weight:700;font-size:12.5px;color:#244476}
    select,textarea{font:inherit;font-size:13px;padding:7px 9px;border:1px solid #bfd2e6;border-radius:6px;background:#fff;color:#14283b}
    textarea{width:100%;resize:vertical}
    #cBrief{min-height:66px}
    #cPreview{min-height:68px;background:#f8fbff;font-size:12px}
    #cOutput{min-height:150px}
    .btn{display:inline-flex;align-items:center;gap:4px;padding:6px 12px;border-radius:6px;border:1px solid var(--s30-border);background:#fff;color:var(--s30-primary);font:600 12.5px/1.3 inherit;cursor:pointer;white-space:nowrap}
    .btn:hover:not(:disabled){background:var(--s30-soft);border-color:var(--s30-primary)}
    .btn.primary{background:var(--s30-primary);border-color:var(--s30-primary);color:var(--s30-on-primary)}
    .btn.primary:hover:not(:disabled){background:var(--s30-primary-hover)}
    .btn:disabled{opacity:.55;cursor:not-allowed}
    .meta{margin:0;font-size:12px;color:#48637a;line-height:1.45}
    .sec-card{border:1px solid var(--s30-border);border-radius:8px;padding:8px 10px;background:#f8fbff;display:flex;flex-direction:column;gap:5px}
    .sec-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
    #cStrip{padding:8px 10px;border-radius:8px;background:#fffbeb;border:1px solid #f6d379;font-size:12.5px;display:flex;flex-wrap:wrap;gap:8px;align-items:center}
    #cStrip.done{background:#f0fdf4;border-color:#bbf7d0}
    #cStrip[hidden]{display:none}
    #cResult{display:flex;flex-direction:column;gap:8px}
    #cResult[hidden]{display:none!important}
    @media(prefers-color-scheme:dark){
      .panel{background:#1b2938;border-color:#354d66;color:#eef4f8}
      label,.meta{color:#c6daed}
      select,textarea,#cPreview{background:#101923;color:#eef4f8;border-color:#445e78}
      .btn{background:#233548;border-color:#3d5875;color:#dce9f7}
      .sec-card{background:#162230;border-color:#354d66}
      .warn{background:#2c2413;border-color:#8a6a1f;color:#fef3c7}
      .info{background:#1f3348;border-color:#355670;color:#d8e9fa}
    }
  </style>
  <div class="backdrop" id="backdrop">
    <div class="panel" role="dialog" aria-modal="true" aria-labelledby="cTitle">
      <div class="hd">
        <div style="flex:1">
          <h2 id="cTitle">AI 創簽稿（公文本文草稿・試用）</h2>
          <small>專用於起草「簽／函」之公文本文（主旨／說明／擬辦或辦法）；不會填入右欄簽核意見欄。</small>
        </div>
        <button type="button" class="x" id="cClose" aria-label="關閉視窗">關閉 ✕</button>
      </div>
      <div class="bd">
        <p class="warn">試用功能提醒：請勿輸入機密或真實個資。本機模型產出僅供公文本文草稿參考，日期、金額、文號與法條一律須由承辦人人工核對；絕不自動存檔或送出。</p>
        <div class="row">
          <label for="cTask">草擬類型</label>
          <select id="cTask"></select>
        </div>
        <label for="cBrief">公文本文需求要點（簡述要簽陳或發文的內容）</label>
        <textarea id="cBrief" placeholder="例如：擬辦理 115 學年度教師數位教學研習，預計 2 小時，邀請外聘講師 1 名，經費由相關計畫支應。"></textarea>
        <label for="cPreview">即將送至本機模型之去識別化內容預覽</label>
        <textarea id="cPreview" readonly></textarea>
        <p class="meta" id="cRedactedHint"></p>
        <div class="row">
          <button type="button" class="btn primary" id="cRun">確認送至本機模型產出本文草稿</button>
          <span class="meta" id="cRunStatus" role="status"></span>
        </div>
        <div id="cResult" hidden>
          <p class="meta" id="cResultLabel"></p>
          <div id="cSections" style="display:flex;flex-direction:column;gap:6px"></div>
          <label for="cOutput">公文本文全文草稿（可直接修改）</label>
          <textarea id="cOutput"></textarea>
          <p class="info" id="cBodyTargetHint"></p>
          <div class="row" id="cTargetRow">
            <select id="cTargetSelect" aria-label="公文本文目標欄位" hidden></select>
            <button type="button" class="btn primary" id="cCopyAll">複製全文</button>
            <button type="button" class="btn" id="cFillBody">帶入公文本文</button>
          </div>
          <div id="cStrip" hidden role="status"></div>
        </div>
      </div>
    </div>
  </div>`;

  const $ = id => root.getElementById(id);
  const taskSelect = $('cTask');
  for (const [k, v] of Object.entries(COMPOSE_AI_TASKS)) {
    taskSelect.append(new Option(v.label, k));
  }

  const savedHex = await getDetectedThemeHex().catch(() => '');
  const liveHex = detectHostThemeColor(document) || savedHex || '';
  applyPaletteVars(host, resolveThemePalette({ preset: settings.themePreset || 'auto', detectedHex: liveHex }));

  const refreshPreview = () => {
    const built = buildPromptPayload({
      task: taskSelect.value,
      role: settings.role,
      subject: doc.subject,
      agency: doc.agency,
      deadline: doc.deadline,
      body: doc.body,
      userBrief: $('cBrief').value.trim()
    });
    $('cPreview').value = built.redactedPreview || '';
    $('cRedactedHint').textContent = built.redactedHits.length
      ? `已去識別化：${built.redactedHits.map(h => `${h.label} ${h.count} 處`).join('、')}（僅送至本機 ${settings.aiEndpoint}）`
      : `僅傳送至本機端點（${settings.aiEndpoint}），絕不外傳雲端。`;
  };
  taskSelect.onchange = refreshPreview;
  $('cBrief').oninput = refreshPreview;
  refreshPreview();

  const refreshBodyTargets = () => {
    const targets = documentBodyCandidates(document);
    const sel = $('cTargetSelect');
    sel.replaceChildren();
    if (targets.length) {
      targets.forEach((t, idx) => sel.append(new Option(`本文目標：${t.label}`, String(idx))));
      sel.hidden = targets.length <= 1;
      $('cFillBody').disabled = false;
      $('cBodyTargetHint').textContent = `已偵測到 ${targets.length} 個可編輯的「公文本文」區域（已硬性排除右欄簽核意見欄）。若原站有既有文字，帶入前會先確認。苗栗正式站創簽稿編輯區仍待實機核對 [!]。`;
    } else {
      sel.hidden = true;
      $('cFillBody').disabled = true;
      $('cBodyTargetHint').textContent = '目前畫面未偵測到可編輯的「公文本文」編輯區（已排除右欄簽核意見欄，絕不會將本文填入簽核意見）。請使用上方分段複製或「複製全文」貼入創簽稿本文區。';
    }
    return targets;
  };

  const showStrip = (text, cls = '', buttons = []) => {
    const strip = $('cStrip');
    strip.replaceChildren();
    strip.className = cls;
    const span = document.createElement('span');
    span.style.flex = '1';
    span.textContent = text;
    strip.append(span, ...buttons);
    strip.hidden = false;
  };
  const makeStripBtn = (label, cls, fn) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls ? `btn ${cls}` : 'btn';
    b.textContent = label;
    b.onclick = fn;
    return b;
  };

  const renderSections = sections => {
    const box = $('cSections');
    box.replaceChildren();
    sections.forEach(part => {
      const card = document.createElement('div');
      card.className = 'sec-card';
      const head = document.createElement('div');
      head.className = 'sec-head';
      const title = document.createElement('strong');
      title.textContent = part.label;
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'btn';
      copyBtn.textContent = `複製「${part.label}」`;
      copyBtn.onclick = async () => {
        const ok = await copyText(part.text);
        showStrip(
          ok ? `已複製「${part.label}」至剪貼簿，請貼入公文本文區並核對內容。` : '無法存取剪貼簿，請手動選取複製。',
          ok ? 'done' : '',
          [makeStripBtn('關閉', '', () => { $('cStrip').hidden = true; })]
        );
      };
      const ta = document.createElement('textarea');
      ta.style.minHeight = part.key === 'body' ? '68px' : '42px';
      ta.value = part.text;
      ta.oninput = () => { part.text = ta.value; };
      head.append(title, copyBtn);
      card.append(head, ta);
      box.append(card);
    });
  };

  $('cCopyAll').onclick = async () => {
    const ok = await copyText($('cOutput').value);
    showStrip(
      ok ? '已複製公文本文全文草稿至剪貼簿，請貼入創簽稿本文區並人工核對。' : '無法存取剪貼簿，請手動選取複製。',
      ok ? 'done' : '',
      [makeStripBtn('關閉', '', () => { $('cStrip').hidden = true; })]
    );
  };

  $('cFillBody').onclick = () => {
    const content = $('cOutput').value;
    if (!content.trim()) {
      showStrip('目前尚無公文本文草稿，已取消帶入以免清空原本文。', '', [makeStripBtn('關閉', '', () => { $('cStrip').hidden = true; })]);
      return;
    }
    const targets = documentBodyCandidates(document);
    const target = targets[Number($('cTargetSelect').value) || 0] || targets[0];
    if (!target) {
      showStrip('未偵測到可編輯之「公文本文」編輯區（絕不寫入簽核意見欄），請改用分段複製貼入。', '', [makeStripBtn('關閉', '', () => { $('cStrip').hidden = true; })]);
      return;
    }
    const existing = getDocumentBodyText(target.field, { mode: target.mode });
    const doApply = strategy => {
      const res = applyDocumentBodyConfirmed(target.field, content, { mode: target.mode, strategy });
      if (!res.ok) {
        showStrip(res.reason || '無法帶入公文本文區，請改用複製按鈕手動貼入。', '', [makeStripBtn('關閉', '', () => { $('cStrip').hidden = true; })]);
        return;
      }
      const btns = [];
      if (target.mode !== 'jdoc') {
        btns.push(makeStripBtn('↩ 復原', '', () => {
          applyDocumentBodyConfirmed(target.field, res.previous || '', { mode: target.mode, strategy: 'replace', allowEmpty: true });
          showStrip('已復原公文本文原內容。', 'done', [makeStripBtn('關閉', '', () => { $('cStrip').hidden = true; })]);
        }));
      }
      btns.push(makeStripBtn('關閉', '', () => { $('cStrip').hidden = true; }));
      showStrip(`已帶入「${target.label}」（未存檔／未送出），請逐段核對原站畫面。`, 'done', btns);
    };
    if (existing.trim() && target.mode === 'jdoc') {
      showStrip(`⚠️ 偵測到「${target.label}」目前已有內容；貼入將插在游標處且無法一鍵復原，請先確認游標位置或改用上方分段複製手動貼上。`, '', [
        makeStripBtn('仍要嘗試貼入', 'primary', () => doApply('replace')),
        makeStripBtn('取消', '', () => { $('cStrip').hidden = true; })
      ]);
    } else if (existing.trim()) {
      showStrip(`「${target.label}」已有本文內容，請選擇帶入方式：`, '', [
        makeStripBtn('附加在後面', 'primary', () => doApply('append')),
        makeStripBtn('覆蓋原文', '', () => doApply('replace')),
        makeStripBtn('取消', '', () => { $('cStrip').hidden = true; })
      ]);
    } else {
      showStrip(`即將帶入「${target.label}」（不會觸碰右欄簽核意見欄，亦不自動送出）：`, '', [
        makeStripBtn('確認帶入公文本文', 'primary', () => doApply('replace')),
        makeStripBtn('取消', '', () => { $('cStrip').hidden = true; })
      ]);
    }
  };

  $('cRun').onclick = async () => {
    const userBrief = $('cBrief').value.trim();
    if (!userBrief && !doc.subject && !doc.body) {
      $('cRunStatus').textContent = '請先輸入幾句公文本文需求要點（或於公文畫面使用）。';
      $('cBrief').focus();
      return;
    }
    $('cRun').disabled = true;
    $('cRun').textContent = '本機模型草擬中…';
    let sec = 0;
    $('cRunStatus').textContent = `由本機模型（${settings.aiModel}）草擬公文本文，純 CPU 電腦約需 15～60 秒…`;
    const tick = setInterval(() => {
      sec++;
      $('cRunStatus').textContent = `本機模型運算中，已等待 ${sec} 秒…`;
    }, 1000);
    try {
      const res = await sendRuntime({
        type: 'AI_SUGGEST',
        task: taskSelect.value,
        restricted: !!doc.restricted,
        subject: doc.subject,
        agency: doc.agency,
        deadline: doc.deadline,
        body: doc.body,
        userBrief
      });
      if (!res?.ok) throw Error(res?.error || '本機模型呼叫失敗');
      $('cOutput').value = res.result.content;
      $('cResultLabel').textContent = `${res.result.label}（耗時 ${sec || 1} 秒）`;
      const sections = Array.isArray(res.result.sections) && res.result.sections.length
        ? res.result.sections
        : parseComposeSections(res.result.content);
      renderSections(sections);
      refreshBodyTargets();
      $('cStrip').hidden = true;
      $('cResult').hidden = false;
      $('cRunStatus').textContent = '已產出公文本文試用草稿，請逐段核對。';
    } catch (err) {
      $('cRunStatus').textContent = `呼叫失敗：${err.message || err}`;
    } finally {
      clearInterval(tick);
      $('cRun').disabled = false;
      $('cRun').textContent = '確認送至本機模型產出本文草稿';
    }
  };

  $('cClose').onclick = closeComposeModal;
  $('backdrop').onclick = e => { if (e.target === $('backdrop')) closeComposeModal(); };
  escHandler = e => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeComposeModal();
    }
  };
  document.addEventListener('keydown', escHandler, true);
  document.body.append(host);
  $('cBrief').focus();
}
