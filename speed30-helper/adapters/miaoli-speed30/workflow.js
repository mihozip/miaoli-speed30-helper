import {SELECTORS, isVisible, walkSameOriginDocs} from './selectors.js';
import {text} from '../../shared/utils.js';

export function classifyStatus(status, decision = '') {
  const value = text(status);
  const dec = text(decision);
  if (/^(決|決存)$/.test(dec) || /歸檔|存查/.test(value)) return 'archive';
  if (/會辦|受會|順會|並會/.test(value)) return 'countersign';
  if (/決行|待決|核判|陳核/.test(value)) return 'approval';
  if (/待辦|未處理|承辦|辦理中|擬辦/.test(value)) return 'todo';
  return null;
}

export function openDocument(row) {
  if (!row) return false;
  const link = row.querySelector('a[data-speed-id="docNumber"]')
    || row.querySelector('a[data-speed-action="HandleDocument"]')
    || [...row.querySelectorAll('a[href],button')].find(x => /^(開啟|檢視)$/.test(text(x.textContent)));
  if (!link) return false;
  link.click();
  return true;
}

export function previewDocument(row) {
  if (!row) return false;
  const slideLink = row.querySelector('a.page-slide-click')
    || row.querySelector('a[data-speed-id="subject"]');
  if (!slideLink) return false;
  slideLink.click();
  return true;
}

export function inspectCountersign(root = document) {
  let hasEntry = false;
  let hasForm = false;
  let mode = '';
  let departmentCount = 0;
  const selectedUnits = [];

  for (const { doc } of walkSameOriginDocs(root, { visibleOnly: true })) {
    const entryButtons = [...doc.querySelectorAll('ul.nav-list > li.sg-btn > a, a[data-speed-action*="Countersign" i], a[data-speed-id*="Countersign" i], button, a[role="button"]')]
      .filter(el => isVisible(el) && !el.closest('.ContentEditor,#speed30-helper-host') && /^(?:會辦|送會辦|加會)$/.test(text(el.textContent)));
    if (entryButtons.length) hasEntry = true;

    const dept = SELECTORS.countersign.deptSelect.map(s => doc.querySelector(s)).find(el => el && isVisible(el));
    const right = SELECTORS.countersign.rightList.map(s => doc.querySelector(s)).find(el => el && isVisible(el));
    const left = SELECTORS.countersign.leftList.map(s => doc.querySelector(s)).find(el => el && isVisible(el));
    const serial = SELECTORS.countersign.serial.map(s => doc.querySelector(s)).find(el => el && isVisible(el));
    const parallel = SELECTORS.countersign.parallel.map(s => doc.querySelector(s)).find(el => el && isVisible(el));

    if (dept || right || left) {
      hasForm = true;
      if (dept?.options) departmentCount = Math.max(departmentCount, [...dept.options].filter(o => text(o.textContent) && !/請選擇/.test(o.textContent)).length);
      if (right?.options) {
        for (const opt of right.options) {
          const label = text(opt.textContent);
          if (label && !selectedUnits.includes(label)) selectedUnits.push(label);
        }
      }
      if (serial?.checked) mode = '順會';
      else if (parallel?.checked) mode = '並會';
    }
  }

  return {
    hasEntry,
    hasForm,
    mode: mode || (selectedUnits.length > 1 ? '建議並會' : selectedUnits.length === 1 ? '建議順會' : ''),
    departmentCount,
    selectedUnits,
    message: hasForm
      ? `已偵測到會辦名單表單（目前右欄 ${selectedUnits.length} 位）；請由人工確認對象與方式後自行送出。`
      : hasEntry
        ? '已偵測到原站「會辦」入口按鈕；請於 SPEED30 畫面自行點選會辦並人工確認送出。'
        : '目前畫面未偵測到會辦控制項；請於 SPEED30 原站人工選擇會辦單位並確認。'
  };
}
