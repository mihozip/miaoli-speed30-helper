import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dateKey, rocToDate, deadlineStatus, safeFilename} from '../speed30-helper/shared/utils.js';
import {importTemplates, exportTemplates, recommendTemplates, DEFAULT_TEMPLATES} from '../speed30-helper/modules/templates/templates.js';
import {extractFields} from '../speed30-helper/modules/pdf/parse.js';
import {accessibleAnnouncement} from '../speed30-helper/modules/accessibility/html.js';
import {attachmentNames} from '../speed30-helper/modules/attachments/naming.js';
import {fillOpinion} from '../speed30-helper/adapters/miaoli-speed30/editor.js';
import {classifyStatus} from '../speed30-helper/adapters/miaoli-speed30/workflow.js';
import {sanitizeToken, sanitizePath} from '../speed30-helper/adapters/miaoli-speed30/diagnostics.js';
import {looksLikeLogin, parseCount} from '../speed30-helper/background/probe.js';
import {makeICS} from '../speed30-helper/modules/calendar/ics.js';
import {notifyIfMissed} from '../speed30-helper/background/scheduler.js';

test('Manifest V3 與最小權限', () => {
  const m = JSON.parse(readFileSync('speed30-helper/manifest.json'));
  assert.equal(m.manifest_version, 3);
  assert.equal(m.version, '1.0.3');
  assert.deepEqual(m.host_permissions, ['https://od30.miaoli.gov.tw/SPEED30/*']);
  assert.equal(m.content_scripts[0].all_frames, true);
  assert(!m.permissions.includes('debugger'));
  assert(!m.permissions.includes('all_urls'));
});

test('日期與期限', () => {
  assert.equal(dateKey(new Date(2026, 11, 31)), '2026-12-31');
  assert.equal(rocToDate('115年12月31日')?.getFullYear(), 2026);
  assert.equal(rocToDate('115年2月30日'), null);
  assert.equal(deadlineStatus('115/12/30', new Date(2026, 11, 31)).code, 'overdue');
  assert.equal(deadlineStatus('2027-01-02', new Date(2026, 11, 31)).code, 'soon');
});

test('範本匯入匯出與關鍵字推薦', () => {
  const items = importTemplates(exportTemplates(DEFAULT_TEMPLATES));
  assert.equal(items.length, 24);
  items[1].keywords = ['填報'];
  assert.equal(recommendTemplates('請依限填報', items)[0].id, items[1].id);
  assert(items.some(x => x.roles.length === 1 && x.roles[0] === '資訊組長'));
  assert.throws(() => importTemplates('{"bad":1}'));
});

test('PDF 文字欄位擷取', () => {
  const x = extractFields('來文機關：苗栗縣虛構教育處 發文字號：測字第001號 發文日期：115年12月31日 主旨：虛構研習活動 說明：請參加 活動地點：模擬教室');
  assert.equal(x.agency, '苗栗縣虛構教育處');
  assert.equal(x.number, '測字第001號');
  assert.equal(x.subject, '虛構研習活動');
  assert.equal(x.eventPlace, '模擬教室');
});

test('HTML 安全清理及附件命名', () => {
  const html = accessibleAnnouncement({ title: '<script>alert(1)</script>', body: '<img src=x onerror=alert(1)>', links: [{ url: 'javascript:alert(1)', label: '壞連結' }] });
  assert(!html.includes('<script>'));
  assert(!html.includes('<img'));
  assert(!html.includes('href="javascript:'));
  assert.equal(safeFilename('a<>:b?.pdf'), 'a___b_.pdf');
  const names = attachmentNames(['a.pdf', 'a.pdf'], { date: '115/12/31', agency: '測試機關', number: '測字/001' });
  assert.notEqual(names[0], names[1]);
});

test('登入失效及數量解析', () => {
  assert(looksLikeLogin('請登入 自然人憑證', '/Login'));
  assert(!looksLikeLogin('ToDoCaseHandling', '/SPEED30/'));
  assert.equal(parseCount('{"Count":"12"}', 'application/json'), 12);
  assert.equal(parseCount('<b>3</b>', 'text/html'), 3);
});

test('狀態分類含 SPEED30 DecisionDate 與去識別化遮罩', () => {
  assert.equal(classifyStatus('', '決'), 'archive');
  assert.equal(classifyStatus('', '決存'), 'archive');
  assert.equal(classifyStatus('受會辦理'), 'countersign');
  assert.equal(classifyStatus('陳核中'), 'approval');
  assert.equal(classifyStatus('辦理中'), 'todo');
  assert.equal(classifyStatus('未知狀態'), null);
  assert.equal(sanitizeToken('doc_1150037095_item'), 'doc_#_item');
  assert.equal(sanitizePath('/SPEED30/SUPERDESK/SUPERDESK/Editor?docId=1150037095'), '/SPEED30/SUPERDESK/SUPERDESK/Editor');
});

test('既有內容保護、取消及不自動送出', () => {
  const events = [];
  globalThis.Event = class { constructor(type) { this.type = type; } };
  const field = { value: '原有擬辦', dispatchEvent: e => events.push(e.type) };
  assert.equal(fillOpinion(field, '新擬辦', { confirm: () => false }).ok, false);
  assert.equal(field.value, '原有擬辦');
  assert.equal(fillOpinion(field, '新擬辦', { confirm: () => true }).ok, true);
  assert.equal(field.value, '新擬辦');
  assert.deepEqual(events, ['input', 'change']);
  const source = readFileSync('speed30-helper/adapters/miaoli-speed30/editor.js', 'utf8');
  assert(!/\.submit\(|\.click\(/.test(source));
});

test('ICS 產生', () => {
  assert.match(makeICS({ title: '虛構研習', date: '115/12/31' }), /DTSTART;VALUE=DATE:20261231/);
});

test('舊版漏檢提醒：工作日、時段與不重複', async () => {
  const state = {}, notices = [];
  globalThis.chrome = {
    storage: { local: { get: async keys => Object.fromEntries((Array.isArray(keys) ? keys : [keys]).map(k => [k, state[k]])), set: async value => Object.assign(state, value) } },
    notifications: { create: async (id, data) => notices.push({ id, data }) }
  };
  const day = new Date(2026, 11, 31, 12, 0);
  assert.equal(await notifyIfMissed('morning', day), true);
  assert.equal(await notifyIfMissed('morning', day), false);
  assert.equal(notices.length, 1);
  assert.equal(await notifyIfMissed('morning', new Date(2026, 11, 27, 12, 0)), false);
});
