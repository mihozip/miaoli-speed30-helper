import {SELECTORS, first, isVisible, walkSameOriginDocs} from './selectors.js';
import {text} from '../../shared/utils.js';

const RESTRICTED_RE = /(?:^|[：:，。、；\n])(?:本案|本文|本件)?(?:機密|一般公務機密|極機密|絕對機密|限閱|限制閱覽|密件)(?=$|[，。、；\n])|^密$|^密等(?:及解密條件或保密期限)?[：:][【（(「]?(?:密|保密|機密|一般公務機密|極機密|絕對機密|限閱)/;
const WORKFLOW_NOISE_RE = /(?:^|[、。，,；;:：)）.])(?:簽核(?:意見|流程|歷程)?|核判|會辦|決行|擬辦|簽辦|處理歷程|電子簽章|加簽|簽收時間|收文日期|內會|(?:個人|單位|承辦|主管|內部)意見)[：:]/;
const LABEL_RE = /^(主\s*旨|開\s*會\s*事\s*由|說\s*明|速\s*別|密\s*等(?:及解密條件或保密期限)?|發\s*文\s*機\s*關|來\s*文\s*機\s*關|發\s*文\s*字\s*號|發\s*文\s*日\s*期|辦\s*理\s*期\s*限|限\s*辦\s*日\s*期)\s*[：:]\s*/;

const plain = s => String(s || '').normalize('NFKC').replace(/\s+/g, '');

function beforeContent(el, view) {
  try {
    const css = view?.getComputedStyle?.(el, '::before')?.content || '';
    if (!css || /^(none|normal)$/i.test(css)) return '';
    return css.replace(/^["']|["']$/g, '').trim();
  } catch {
    return '';
  }
}

function readDesktopTitle(doc) {
  const titleEl = [...doc.querySelectorAll(SELECTORS.desktopTitle.join(','))].find(el => isVisible(el, { ignoreAriaHidden: true }));
  const raw = text(titleEl?.innerText ?? titleEl?.textContent);
  if (!raw) return { number: '', decided: false };
  const number = raw.match(/公\s*文\s*文\s*號(?:\s*[：:]\s*|\s+)(\d{8,12})(?!\d)/)?.[1]
    || raw.match(/\b(\d{10})\b/)?.[1]
    || '';
  return { number, decided: /公\s*文\s*已\s*決\s*行/.test(raw) };
}

function readContentEditor(doc) {
  const view = doc.defaultView || globalThis;
  const editors = [...doc.querySelectorAll(SELECTORS.contentEditor.join(','))].filter(el => isVisible(el));
  if (editors.length !== 1) return null;
  const editor = editors[0];
  const rows = [...editor.querySelectorAll(':scope > *, li')].filter(el => isVisible(el) && !el.closest('input,textarea,button,select,[contenteditable="true"],.comment-text-input,#flow-opinion-input,#unit-opinion-input'));

  let subject = '';
  let agency = '';
  let number = '';
  let issuedDate = '';
  let deadline = '';
  let speed = '';
  let restricted = false;
  const bodyLines = [];
  let inNote = false;

  for (const el of rows) {
    const aria = text(el.getAttribute('aria-label'));
    const before = beforeContent(el, view);
    const prefix = plain(aria || before).replace(/[：:]$/, '');
    const rawText = el.tagName === 'UL' ? '' : text(el.innerText ?? el.textContent);
    if (!rawText && !prefix) continue;

    if ((/^密等/.test(prefix) && RESTRICTED_RE.test(plain(`${prefix}：${rawText}`)))
      || (/^密等/.test(plain(rawText)) && RESTRICTED_RE.test(plain(rawText)))) {
      restricted = true;
      break;
    }

    const literal = LABEL_RE.exec(rawText);
    const inlineKind = literal ? plain(literal[1]) : '';
    const kind = inlineKind || prefix;
    const value = literal ? rawText.slice(literal[0].length).trim() : rawText.replace(/^[：:]\s*/, '').trim();

    if (kind === '主旨' || kind === '開會事由') {
      if (!subject && value && !WORKFLOW_NOISE_RE.test(plain(value))) subject = value;
      inNote = false;
      continue;
    }
    if (kind === '發文機關' || kind === '來文機關') {
      if (!agency && value) agency = value;
      continue;
    }
    if (kind === '發文字號') {
      if (!number && value) number = value;
      continue;
    }
    if (kind === '發文日期') {
      if (!issuedDate && value) issuedDate = value;
      continue;
    }
    if (kind === '辦理期限' || kind === '限辦日期') {
      if (!deadline && value) deadline = value;
      continue;
    }
    if (kind === '速別') {
      if (!speed && /^(最速件|速件|普通件)$/.test(plain(value))) speed = plain(value);
      continue;
    }
    if (kind === '說明') {
      inNote = true;
      if (value && !WORKFLOW_NOISE_RE.test(plain(value))) bodyLines.push(value);
      continue;
    }
    if (/^(正本|副本|抄本|附件|辦法|署名|簽名)$/.test(kind) || el.matches('.RecipientLineheight,.Signature')) {
      inNote = false;
      continue;
    }
    if (inNote && rawText && !el.querySelector('ul') && !WORKFLOW_NOISE_RE.test(plain(rawText))) {
      bodyLines.push(rawText);
    }
  }

  if (restricted) {
    return { subject: '', agency: '', number: '', issuedDate: '', deadline: '', speed: '', body: '', restricted: true, source: 'content-editor' };
  }
  if (!subject && !agency && !bodyLines.length) return null;
  return {
    subject,
    agency,
    number,
    issuedDate,
    deadline,
    speed,
    body: bodyLines.join('\n'),
    restricted: false,
    source: 'content-editor'
  };
}

function readDocNetFields(doc) {
  const result = { subject: '', agency: '', number: '', issuedDate: '', deadline: '', body: '', restricted: false };
  const named = name => text(doc.querySelector(`td[name="${name}"]`)?.textContent);
  const infoText = named('管理整合資訊');
  if (infoText) {
    result.number = infoText.match(/(?:公文文號|文號)[：:\s]*(\d{8,12})/)?.[1] || infoText.match(/\b(\d{10})\b/)?.[1] || '';
  }
  result.subject = named('主旨');
  result.agency = named('發文機關') || named('來文機關');

  const paras = [...doc.querySelectorAll('div[type="div_paragraph"]')].map(p => text(p.textContent)).filter(Boolean);
  for (const line of paras) {
    if (/^密等[：:]/.test(plain(line)) && RESTRICTED_RE.test(plain(line))) {
      result.restricted = true;
      return { ...result, subject: '', agency: '', body: '' };
    }
    if (!result.subject && /^主\s*旨[：:]/.test(line)) result.subject = line.replace(/^主\s*旨[：:]\s*/, '').trim();
    if (!result.agency && /^(?:來文|發文)機關[：:]/.test(line)) result.agency = line.replace(/^(?:來文|發文)機關[：:]\s*/, '').trim();
    if (!result.number && /^發文字號[：:]/.test(line)) result.number = line.replace(/^發文字號[：:]\s*/, '').trim();
    if (!result.issuedDate && /^發文日期[：:]/.test(line)) result.issuedDate = line.replace(/^發文日期[：:]\s*/, '').trim();
    if (!result.deadline && /^(?:辦理期限|限辦日期)[：:]/.test(line)) result.deadline = line.replace(/^(?:辦理期限|限辦日期)[：:]\s*/, '').trim();
    if (!result.body && /^說\s*明[：:]/.test(line)) result.body = line.replace(/^說\s*明[：:]\s*/, '').trim();
  }
  return result.subject || result.agency || result.number || result.restricted ? { ...result, source: 'docnet' } : null;
}

function readSlideDetail(doc) {
  const panels = [...doc.querySelectorAll('#detailView:not([hidden]), .page-slide:not([hidden]), .slide-panel:not([hidden]), .k-window-content:not([hidden])')]
    .filter(el => isVisible(el) && !el.closest('#speed30-helper-host'));
  if (!panels.length) return null;
  const panel = panels[0];
  const rawAll = text(panel.innerText ?? panel.textContent);
  if (RESTRICTED_RE.test(plain(rawAll))) {
    return { subject: '', agency: '', number: '', issuedDate: '', deadline: '', body: '', restricted: true, source: 'detail-panel' };
  }
  const titleEl = panel.querySelector('#detailTitle, .document-subject, [data-field="Subject"], h1, h2');
  const summaryEl = panel.querySelector('#detailSummary, .document-body, [data-field="Content"], [data-field="Description"]');
  let subject = text(titleEl?.textContent);
  let agency = '';
  let number = '';
  let deadline = '';
  let body = text(summaryEl?.textContent);
  const dts = [...panel.querySelectorAll('dt')];
  for (const dt of dts) {
    const k = plain(dt.textContent).replace(/[：:]$/, '');
    const v = text(dt.nextElementSibling?.textContent);
    if (!v || v === '—') continue;
    if (!number && /文號/.test(k)) number = v;
    if (!agency && /機關|單位/.test(k)) agency = v;
    if (!deadline && /期限|限辦/.test(k)) deadline = v;
    if (!subject && /主旨/.test(k)) subject = v;
  }
  if (!subject && !body && !number) return null;
  return { subject, agency, number, issuedDate: '', deadline, body, restricted: false, source: 'detail-panel' };
}

export function readPriorOpinions(root = document) {
  const results = [];
  const seen = new Set();
  const push = raw => {
    const cleaned = text(raw).replace(/^(?:擬辦(?:意見)?|承辦(?:人)?意見|前關意見|組長意見|簽辦意見|單位意見)[：:\s]*/, '').trim();
    if (!cleaned || cleaned.length < 2 || cleaned.length > 300) return;
    if (/^(?:無|尚無|尚未填寫|請輸入|擬辦|意見)$/.test(cleaned)) return;
    if (seen.has(cleaned)) return;
    seen.add(cleaned);
    results.push(cleaned);
  };

  for (const { doc } of walkSameOriginDocs(root, { visibleOnly: true })) {
    // 1. SPEED30 簽核歷程／歷史意見區塊（排除可編輯輸入框與擴充功能自身 DOM）
    const opinionNodes = doc.querySelectorAll([
      '.comment-list .comment-item',
      '.comment-list .comment-content',
      '.opinion-list .opinion-item',
      '.flow-opinion-list li',
      '.sign-history tbody tr',
      '[class*="opinion-history"] li',
      '[class*="flow-history"] tr',
      '[data-field="Opinion"]',
      '[data-field="SignOpinion"]'
    ].join(','));
    for (const node of opinionNodes) {
      if (!isVisible(node)) continue;
      if (node.closest('#speed30-inline-bar,#speed30-settings-modal,.ContentEditor')) continue;
      if (node.matches('input,textarea,[contenteditable="true"],th') || node.querySelector('input,textarea,[contenteditable="true"]')) continue;
      push(node.innerText ?? node.textContent);
    }

    // 2. DocNet 頁面上「擬辦：」已有非空文字者（排除空「擬辦：」）
    for (const p of doc.querySelectorAll('div[type="div_paragraph"]')) {
      const line = text(p.textContent);
      if (/^擬\s*辦[：:]/.test(line)) {
        const val = line.replace(/^擬\s*辦[：:]\s*/, '').trim();
        if (val) push(val);
      }
    }

    // 3. 明確標示前手意見之唯讀列（例如「承辦意見：…」「組長意見：…」）
    for (const el of doc.querySelectorAll('.doc-sub-list-item, .opinion-row, dd, p')) {
      if (!isVisible(el)) continue;
      if (el.closest('#speed30-inline-bar,#speed30-settings-modal,.ContentEditor,input,textarea,[contenteditable="true"]')) continue;
      const line = text(el.innerText ?? el.textContent);
      if (/^(?:承辦(?:人)?意見|前關意見|組長意見|前手意見)[：:]\s*\S+/.test(line)) {
        push(line);
      }
    }
    // 4. SPEED30 右欄（div.aside .right-panel-wrapper）下半部「簽核意見」歷史卡片
    const rightPanels = doc.querySelectorAll('.aside .right-panel-wrapper, .aside');
    for (const panel of rightPanels) {
      if (!isVisible(panel)) continue;
      for (const el of panel.querySelectorAll('div, li, p')) {
        if (!isVisible(el)) continue;
        if (el.closest('#speed30-inline-bar,#speed30-settings-modal,.comment-content,.comment-text-input,.aside-tab')) continue;
        if (el.matches('input,textarea,[contenteditable="true"],button,a') || el.querySelector('input,textarea,[contenteditable="true"]')) continue;
        const raw = text(el.innerText ?? el.textContent);
        if (!raw || raw.length > 260) continue;
        if (/^擬\s*[：:]\s*\S+/.test(raw) || /(?:^|\n)\s*擬(?:辦)?\s*[：:]\s*\S+/.test(raw)) {
          // 僅取最深層文字節點，避免外層大容器重複整塊納入
          const hasChildMatch = [...el.querySelectorAll('div,li,p')].some(c => {
            const ct = text(c.innerText ?? c.textContent);
            return /^擬\s*[：:]\s*\S+/.test(ct) || /(?:^|\n)\s*擬(?:辦)?\s*[：:]\s*\S+/.test(ct);
          });
          if (hasChildMatch) continue;
          const m = raw.match(/(?:^|\n)\s*擬(?:辦)?\s*[：:]\s*([^\n]+)/);
          if (m?.[1]) push(m[1].replace(/\.\.\.顯示全部|顯示全部/g, '').trim());
        }
      }
    }
  }
  return results.slice(0, 5);
}

export function currentDocument(root = document) {
  const titleMeta = readDesktopTitle(root);
  const readOnly = !!root.body?.matches?.('.editor-read-doc:not(.editor-normal)');
  const docs = walkSameOriginDocs(root, { visibleOnly: true });

  let merged = {
    subject: '',
    agency: '',
    number: titleMeta.number || '',
    issuedDate: '',
    deadline: '',
    speed: '',
    body: '',
    restricted: false,
    decided: titleMeta.decided,
    readOnly,
    source: 'generic'
  };

  for (const { doc } of docs) {
    const ce = readContentEditor(doc);
    if (ce) {
      if (ce.restricted) return { ...merged, subject: '', agency: '', body: '', restricted: true, source: ce.source };
      merged = {
        ...merged,
        subject: merged.subject || ce.subject,
        agency: merged.agency || ce.agency,
        number: merged.number || ce.number,
        issuedDate: merged.issuedDate || ce.issuedDate,
        deadline: merged.deadline || ce.deadline,
        speed: merged.speed || ce.speed,
        body: merged.body || ce.body,
        source: ce.source
      };
    }
    const dn = readDocNetFields(doc);
    if (dn) {
      if (dn.restricted) return { ...merged, subject: '', agency: '', body: '', restricted: true, source: dn.source };
      merged = {
        ...merged,
        subject: merged.subject || dn.subject,
        agency: merged.agency || dn.agency,
        number: merged.number || dn.number,
        issuedDate: merged.issuedDate || dn.issuedDate,
        deadline: merged.deadline || dn.deadline,
        body: merged.body || dn.body,
        source: merged.source === 'generic' ? dn.source : merged.source
      };
    }
    const slide = readSlideDetail(doc);
    if (slide) {
      if (slide.restricted) return { ...merged, subject: '', agency: '', body: '', restricted: true, source: slide.source };
      merged = {
        ...merged,
        subject: merged.subject || slide.subject,
        agency: merged.agency || slide.agency,
        number: merged.number || slide.number,
        deadline: merged.deadline || slide.deadline,
        body: merged.body || slide.body,
        source: merged.source === 'generic' ? slide.source : merged.source
      };
    }
    const sEl = first(doc, SELECTORS.subject);
    const aEl = first(doc, SELECTORS.agency);
    const nEl = first(doc, SELECTORS.number);
    if (!merged.subject && sEl) merged.subject = text(sEl.value || sEl.textContent);
    if (!merged.agency && aEl) merged.agency = text(aEl.value || aEl.textContent);
    if (!merged.number && nEl) merged.number = text(nEl.value || nEl.textContent);
  }

  if (!merged.restricted) {
    const priorOpinions = readPriorOpinions(root);
    merged.priorOpinions = priorOpinions;
    merged.hasPriorOpinion = priorOpinions.length > 0;
  } else {
    merged.priorOpinions = [];
    merged.hasPriorOpinion = false;
  }

  return merged;
}

function sameOriginSpeedUrl(anchor, doc) {
  const href = anchor?.getAttribute?.('href');
  if (!href || href === '#' || /^javascript:/i.test(href)) return null;
  try {
    const url = new URL(href, doc.baseURI || location.href);
    const baseOrigin = doc.location?.origin;
    if (baseOrigin && url.origin !== baseOrigin) return null;
    if (!/^\/(?:SPEED30|simulator\/SPEED30)\//i.test(url.pathname)) return null;
    return url.href;
  } catch {
    return null;
  }
}

function nameFromAnchor(anchor, doc) {
  const explicit = text(anchor.getAttribute('data-attachment-name') || anchor.getAttribute('download'));
  if (explicit) return explicit;
  const href = anchor.getAttribute('href');
  if (href) {
    try {
      const url = new URL(href, doc.baseURI || location.href);
      const param = text(url.searchParams.get('fileName') || url.searchParams.get('filename'));
      if (param) return param;
    } catch {}
  }
  return text(anchor.textContent);
}

export function readAttachments(root = document) {
  const items = [];
  const seen = new Set();
  const push = item => {
    const name = text(item.name);
    if (!name) return;
    const key = `${item.kind}|${name.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    items.push({ ...item, name });
  };

  for (const { doc } of walkSameOriginDocs(root, { visibleOnly: false })) {
    // 1. SPEED30 /Editor 左側或上方附件列（來文附件／參考附件）
    for (const row of doc.querySelectorAll(SELECTORS.attachmentListItems)) {
      if (row.closest('.ContentEditor,.comment-list,[aria-busy="true"]')) continue;
      const labels = [...row.querySelectorAll('.doc-sub-list-label')].map(el => plain(el.textContent).replace(/[：:]$/, ''));
      const kind = labels.find(l => /^(?:來文附件|(?:電子)?參考附件|附件)$/.test(l)) || '';
      if (!kind) continue;
      const pending = /上傳中|未上傳|待上傳|上傳失敗|待存檔|刪除中/.test(text(row.textContent));
      const anchor = row.querySelector('a[download], a[href*="fileName="], a[href*="Download"], a[href]');
      const name = anchor ? nameFromAnchor(anchor, doc) : text(row.querySelector('.doc-sub-list-content')?.textContent).replace(/^(?:來文附件|(?:電子)?參考附件)[：:\s]*/, '');
      push({ name, kind, source: 'speed30-list', sameOriginUrl: sameOriginSpeedUrl(anchor, doc), pending });
    }

    // 2. SPEED30 附件 Kendo Grid（FileNameDisplay / Description）
    for (const grid of doc.querySelectorAll('.k-grid, table')) {
      const ths = [...grid.querySelectorAll('thead th')];
      const fileIdx = ths.findIndex(th => /FileNameDisplay|FileName/i.test(th.getAttribute('data-field') || ''));
      if (fileIdx < 0) continue;
      const descIdx = ths.findIndex(th => /Description/i.test(th.getAttribute('data-field') || ''));
      const bodyTable = grid.matches('table') ? grid : grid.querySelector('.k-grid-content table') || grid.querySelector('table');
      const rows = [...(bodyTable?.querySelectorAll(':scope > tbody > tr') || [])];
      for (const tr of rows) {
        const name = text(tr.cells[fileIdx]?.textContent) || (descIdx >= 0 ? text(tr.cells[descIdx]?.textContent) : '');
        if (name) push({ name, kind: '附件清單', source: 'speed30-grid', sameOriginUrl: null, pending: false });
      }
    }

    // 3. 通用附件選擇器與 DocNet td[name="附件檔案"]
    for (const node of doc.querySelectorAll(SELECTORS.attachments.join(','))) {
      if (node.closest('.ContentEditor,.doc-sub-list-item')) continue;
      const name = node.tagName === 'A' ? nameFromAnchor(node, doc) : text(node.getAttribute('data-attachment-name') || node.textContent);
      push({
        name,
        kind: node.closest('td[name="附件檔案"]') ? 'DocNet附件' : '一般附件',
        source: node.closest('td[name="附件檔案"]') ? 'docnet' : 'generic',
        sameOriginUrl: node.tagName === 'A' ? sameOriginSpeedUrl(node, doc) : null,
        pending: false
      });
    }

    // 4. SPEED30 左側來文／參考附件列表（未包在 .doc-sub-list-item 之清單列）
    for (const el of doc.querySelectorAll('li, div, tr')) {
      if (!isVisible(el)) continue;
      if (el.closest('#speed30-inline-bar,#speed30-settings-modal,.ContentEditor,.aside,.doc-sub-list-item')) continue;
      if (el.children.length > 5) continue;
      const raw = text(el.innerText ?? el.textContent);
      if (!raw || raw.length > 160) continue;
      const m = raw.match(/^(來文附件|參考附件|電子參考附件)\s+(.+)$/);
      if (!m) continue;
      const candidateName = m[2].trim();
      if (candidateName && candidateName.length >= 3) {
        const anchor = el.querySelector('a[href]');
        push({
          name: anchor ? (nameFromAnchor(anchor, doc) || candidateName) : candidateName,
          kind: m[1],
          source: 'speed30-left-panel',
          sameOriginUrl: anchor ? sameOriginSpeedUrl(anchor, doc) : null,
          pending: /上傳中|待上傳/.test(raw)
        });
      }
    }
  }

  return items;
}

export function attachmentNames(root = document) {
  return readAttachments(root).filter(item => !item.pending).map(item => item.name);
}
