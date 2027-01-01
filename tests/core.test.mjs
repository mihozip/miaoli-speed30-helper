import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {dateKey, rocToDate, deadlineStatus, safeFilename} from '../speed30-helper/shared/utils.js';
import {importTemplates, exportTemplates, recommendTemplates, isSupervisorRole, DEFAULT_TEMPLATES} from '../speed30-helper/modules/templates/templates.js';
import {extractFields} from '../speed30-helper/modules/pdf/parse.js';
import {accessibleAnnouncement} from '../speed30-helper/modules/accessibility/html.js';
import {attachmentNames} from '../speed30-helper/modules/attachments/naming.js';
import {unzipBuffer, classifyZipEntries} from '../speed30-helper/modules/attachments/zip.js';
import {detectFileKind, extractOdfTextBlocks} from '../speed30-helper/modules/preview/viewer.js';
import {createDraft, emailDraft} from '../speed30-helper/modules/announcement/draft.js';
import {
  hasChineseChar, suggestChineseFilename, validateSchoolWebFiles, normalizeSchoolWebDate, buildSchoolWebDraft
} from '../speed30-helper/modules/announcement/schoolweb.js';
import {
  compareVersions, isAllowedReleaseUrl, parseReleasePayload, checkLatestRelease
} from '../speed30-helper/modules/update/checker.js';
import {
  parseCssColor, isUsableThemeColor, buildThemePalette, resolveThemePalette
} from '../speed30-helper/modules/theme/detect.js';
import {assertLocalEndpoint, redactWithReport, resolveAiMode, extractDraftOptions, parseComposeSections, OPINION_AI_TASKS, COMPOSE_AI_TASKS, buildPromptPayload, DisabledProvider, LocalProvider, createProvider} from '../speed30-helper/modules/ai/provider.js';
import {fillOpinion, applyOpinionConfirmed, applyDocumentBodyConfirmed} from '../speed30-helper/adapters/miaoli-speed30/editor.js';
import {classifyStatus, hasDecisionArchiveNote, hasDecisionWithoutNote, isDecisionPending, isArchiveStatusText, isArchivableDoc, findArchiveAction, executeAutoArchiveOne, waitForRowRemoval} from '../speed30-helper/adapters/miaoli-speed30/workflow.js';
import {checkArchive, partitionAutoArchiveCandidates, buildAutoArchiveRiskLines, normalizeAutoArchiveItem} from '../speed30-helper/adapters/miaoli-speed30/archive.js';
import {sanitizeToken, sanitizePath} from '../speed30-helper/adapters/miaoli-speed30/diagnostics.js';
import {looksLikeLogin, parseCount} from '../speed30-helper/background/probe.js';
import {makeICS, googleCalendarUrl} from '../speed30-helper/modules/calendar/ics.js';
import {
  DEFAULT_SETTINGS, isExtensionContextInvalidated,
  getSettings, setSettings, getTemplates, setTemplates,
  getSchoolWebDraft, setSchoolWebDraft, getPendingOpinionDraft,
  consumeConverterDraft, getDocuments, getUpdateState,
  getLocalAiToken, getDetectedThemeHex, setDetectedThemeHex, todayStatus
} from '../speed30-helper/shared/storage.js';
import {notifyIfMissed} from '../speed30-helper/background/scheduler.js';

function makeStoredZip(files) {
  const enc = new TextEncoder();
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const { name, data } of files) {
    const nameBytes = enc.encode(name);
    const body = data instanceof Uint8Array ? data : enc.encode(String(data));
    const local = new Uint8Array(30 + nameBytes.length + body.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint32(18, body.length, true);
    lv.setUint32(22, body.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    local.set(body, 30 + nameBytes.length);
    locals.push(local);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(20, body.length, true);
    cv.setUint32(24, body.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    centrals.push(central);
    offset += local.length;
  }
  const cdSize = centrals.reduce((s, a) => s + a.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  const total = new Uint8Array(offset + cdSize + 22);
  let p = 0;
  for (const part of [...locals, ...centrals, eocd]) { total.set(part, p); p += part.length; }
  return total;
}

test('Manifest V3 與最小權限', () => {
  const m = JSON.parse(readFileSync('speed30-helper/manifest.json'));
  assert.equal(m.manifest_version, 3);
  assert.equal(m.version, '1.3.3');
  assert.equal(m.author, '苗栗縣永貞國小彭智標');
  assert.deepEqual(Object.keys(m.icons).sort(), ['128', '16', '32', '48']);
  for (const rel of Object.values(m.icons)) {
    assert(readFileSync(`speed30-helper/${rel}`).byteLength > 100);
  }
  assert.deepEqual(m.host_permissions, ['https://od30.miaoli.gov.tw/SPEED30/*']);
  assert.deepEqual(m.optional_host_permissions, ['http://127.0.0.1/*', 'http://localhost/*', 'https://ssin.mlc.edu.tw/*']);
  assert(m.permissions.includes('scripting'));
  assert.equal(m.content_scripts[0].all_frames, true);
  assert(!m.permissions.includes('debugger'));
  assert(!m.permissions.includes('all_urls'));
  assert(!m.permissions.includes('nativeMessaging'));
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
  assert.equal(isSupervisorRole('總務主任'), true);
  assert.equal(isSupervisorRole('校長'), true);
  assert.equal(isSupervisorRole('資訊組長'), false);
  const dirReview = recommendTemplates('請依限填報', items, '總務主任', { reviewMode: true });
  assert.equal(dirReview[0].name, '如擬並依限辦理');
  assert(dirReview.slice(0, 4).some(t => t.content === '如擬。'));
  const priReview = recommendTemplates('一般通知', items, '校長', { reviewMode: true });
  assert(priReview.slice(0, 3).some(t => t.content === '准予辦理。'));
  const autoReview = resolveAiMode({ task: 'auto', role: '總務主任', priorOpinions: ['擬依限填報後陳核。'] });
  assert.equal(autoReview.effectiveTask, 'approval');
  assert.equal(autoReview.mode, 'review');
  const autoDraft = resolveAiMode({ task: 'auto', role: '總務主任', priorOpinions: [] });
  assert.equal(autoDraft.effectiveTask, 'opinion');
  assert.equal(autoDraft.mode, 'draft');
  const extracted = extractDraftOptions('【核稿判斷】建議可直接如擬。\n【建議批示】\n1. 如擬，陳請核示。\n2. 如擬，請依限完成填報。');
  assert.deepEqual(extracted, ['如擬，陳請核示。', '如擬，請依限完成填報。']);
  const reviewPrompt = buildPromptPayload({
    task: 'auto',
    role: '總務主任',
    subject: '虛構研習通知',
    priorOpinions: ['組長擬辦：擬請聯絡人王小明於期限前填報，手機 0912345678。']
  });
  assert.equal(reviewPrompt.task, 'approval');
  assert(reviewPrompt.redactedPreview.includes('主管核稿把關'));
  assert(!reviewPrompt.redactedPreview.includes('0912345678'));
  assert.throws(() => importTemplates('{"bad":1}'));
});

test('PDF 與純文字欄位擷取（含寬字距、開會通知單與網址）', () => {
  const x = extractFields('來文機關：苗栗縣虛構教育處 發文字號：測字第001號 發文日期：115年12月31日 主旨：虛構研習活動 說明：請參加 活動地點：模擬教室');
  assert.equal(x.agency, '苗栗縣虛構教育處');
  assert.equal(x.number, '測字第001號');
  assert.equal(x.subject, '虛構研習活動');
  assert.equal(x.eventPlace, '模擬教室');

  const meeting = extractFields('速　別：最速件\n發 文 機 關：虛構苗栗教育處\n開 會 事 由：虛構校務會議\n開 會 時 間：115年12月31日 14:00\n開 會 地 點：虛構視聽教室\n說　明：請至 https://example.edu.tw/register 報名。');
  assert.equal(meeting.speed, '最速件');
  assert.equal(meeting.subject, '虛構校務會議');
  assert.equal(meeting.eventDate, '115年12月31日 14:00');
  assert.equal(meeting.eventPlace, '虛構視聽教室');
  assert.deepEqual(meeting.links, ['https://example.edu.tw/register']);
});

test('本機 ZIP 解壓與公文附件分揀', async () => {
  const mainBytes = new TextEncoder().encode('%PDF-1.4 main');
  const zip = makeStoredZip([
    { name: '115E0001-1.pdf', data: mainBytes },
    { name: '115E0001-2.pdf', data: mainBytes },
    { name: '115E0001.di', data: '<di/>' },
    { name: '實施計畫.odt', data: 'fake-odt' }
  ]);
  const entries = await unzipBuffer(zip);
  assert.equal(entries.length, 4);
  const { mainPdf, attachments, skipped } = classifyZipEntries(entries);
  assert.equal(mainPdf.name, '115E0001-1.pdf');
  assert.deepEqual(attachments.map(a => a.name), ['實施計畫.odt']);
  assert.equal(skipped.length, 2);
});

test('檔案類型辨識與 ODF 文字安全抽取', () => {
  assert.equal(detectFileKind('a.bin', new Uint8Array([0x25, 0x50, 0x44, 0x46])), 'pdf');
  assert.equal(detectFileKind('a.bin', new Uint8Array([0x89, 0x50, 0x4e, 0x47])), 'image');
  assert.equal(detectFileKind('計畫.odt', new Uint8Array([1, 2, 3, 4])), 'odt');
  assert.equal(detectFileKind('test.exe', new Uint8Array([0, 0, 0, 0])), 'unsupported');
  const blocks = extractOdfTextBlocks('<office:document-content><text:p>虛構計畫第一段</text:p><text:p>虛構計畫第二段</text:p></office:document-content>', 'odt');
  assert.deepEqual(blocks.paragraphs, ['虛構計畫第一段', '虛構計畫第二段']);
});

test('HTML 安全清理、附件命名與 Email 轉寄草稿', () => {
  const html = accessibleAnnouncement({ title: '<script>alert(1)</script>', body: '<img src=x onerror=alert(1)>', links: [{ url: 'javascript:alert(1)', label: '壞連結' }] });
  assert(!html.includes('<script>'));
  assert(!html.includes('<img'));
  assert(!html.includes('href="javascript:'));
  assert.equal(safeFilename('a<>:b?.pdf'), 'a___b_.pdf');
  const names = attachmentNames(['a.pdf', 'a.pdf'], { date: '115/12/31', agency: '測試機關', number: '測字/001' });
  assert.notEqual(names[0], names[1]);

  const draft = createDraft({ title: '虛構填報', speed: '最速件', agency: '虛構教育處', attachments: ['簡章.pdf'] });
  const mail = emailDraft(draft, { recipients: 'a@example.edu.tw、b@example.edu.tw，bad-email' });
  assert.equal(mail.subject, '【最速件】虛構填報');
  assert.deepEqual(mail.to, ['a@example.edu.tw', 'b@example.edu.tw']);
  assert.match(mail.mailtoUrl, /^mailto:a%40example\.edu\.tw,b%40example\.edu\.tw\?/);
});

test('苗栗校網公告整備、中文檔名／ODF／10MB 合規檢查與禁止自動送出', () => {
  assert.equal(hasChineseChar('attach01.pdf'), false);
  assert.equal(hasChineseChar('實施計畫_01.pdf'), true);
  assert.equal(suggestChineseFilename('attach01.docx', '研習簡章'), '研習簡章_attach01.docx');
  assert.equal(normalizeSchoolWebDate('115/12/31'), '2026-12-31');
  assert.equal(normalizeSchoolWebDate('115年12月31日 14:00'), '2026-12-31');
  assert.equal(normalizeSchoolWebDate('2026-12-31'), '2026-12-31');

  const badFiles = validateSchoolWebFiles([
    { name: '20260415.docx', size: 2 * 1024 * 1024 },
    { name: '大型簡報.pptx', size: 12 * 1024 * 1024 },
    { name: '執行檔.exe', size: 100 }
  ]);
  assert.equal(badFiles.ok, false);
  assert(badFiles.missingOdf.includes('odt'));
  assert(badFiles.missingOdf.includes('odp'));
  assert(badFiles.errors.some(e => e.includes('不含中文字')));
  assert(badFiles.errors.some(e => e.includes('超過校網單檔 10 MB')));
  assert(badFiles.errors.some(e => e.includes('不受校網支援')));

  const goodFiles = validateSchoolWebFiles([
    { name: '研習報名表.docx', size: 1024 },
    { name: '研習報名表.odt', size: 1024 },
    { name: '活動簡章.pdf', size: 2048 }
  ]);
  assert.equal(goodFiles.ok, true);
  assert.equal(goodFiles.missingOdf.length, 0);

  const swDraft = buildSchoolWebDraft({
    title: '虛構校安演練公告',
    speed: '最速件',
    agency: '虛構苗栗教育處',
    number: '測字第001號',
    body: '請各班依時程配合演練。',
    registrationDeadline: '115/12/31',
    links: [{ url: 'javascript:alert(1)' }, { url: 'https://example.edu.tw/form', label: '線上報名表' }],
    attachments: [{ name: 'plan.docx', size: 100 }]
  }, { jobName: '總務主任' });
  assert.equal(swDraft.title, '【最速件】虛構校安演練公告');
  assert.equal(swDraft.range, '內');
  assert.equal(swDraft.offDate, '2026-12-31');
  assert.equal(swDraft.links.length, 1);
  assert.equal(swDraft.links[0].title, '線上報名表');
  assert(!swDraft.content.includes('<'));
  assert.equal(swDraft.compliance.ok, false);

  const newsFormSrc = readFileSync('speed30-helper/adapters/miaoli-schoolweb/news-form.js', 'utf8');
  assert(!/\.submit\(/.test(newsFormSrc));
  assert(!/BtnAdd|確定新增/.test(newsFormSrc));
});

test('版本更新檢查：語意化版本比較、官方網址白名單與模擬 API', async () => {
  assert.equal(compareVersions('1.10.0', '1.2.1'), 1);
  assert.equal(compareVersions('v1.2.1', '1.2.1'), 0);
  assert.equal(compareVersions('1.2.0', '1.2.1'), -1);

  assert.equal(isAllowedReleaseUrl('https://github.com/mihozip/miaoli-speed30-helper/releases/download/v1.3.0/speed30-helper-miaoli-v1.3.0.zip'), true);
  assert.equal(isAllowedReleaseUrl('https://evil.example.com/fake.zip'), false);
  assert.equal(isAllowedReleaseUrl('javascript:alert(1)'), false);

  const parsedNew = parseReleasePayload({
    tag_name: 'v1.3.0',
    name: 'v1.3.0',
    html_url: 'https://github.com/mihozip/miaoli-speed30-helper/releases/tag/v1.3.0',
    assets: [
      {
        name: 'speed30-helper-miaoli-v1.3.0.zip',
        browser_download_url: 'https://github.com/mihozip/miaoli-speed30-helper/releases/download/v1.3.0/speed30-helper-miaoli-v1.3.0.zip'
      },
      {
        name: 'Miaoli-SPEED30-Updater.cmd',
        browser_download_url: 'https://github.com/mihozip/miaoli-speed30-helper/releases/download/v1.3.0/Miaoli-SPEED30-Updater.cmd'
      }
    ],
    body: '更新重點測試'
  }, '1.2.1');
  assert.equal(parsedNew.hasUpdate, true);
  assert.equal(parsedNew.latestVersion, '1.3.0');
  assert.match(parsedNew.downloadUrl, /v1\.3\.0\.zip$/);
  assert.match(parsedNew.updaterUrl, /Miaoli-SPEED30-Updater\.cmd$/);

  const upToDate = await checkLatestRelease({
    currentVersion: '1.2.1',
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({
        tag_name: 'v1.2.1',
        html_url: 'https://github.com/mihozip/miaoli-speed30-helper/releases/tag/v1.2.1',
        assets: []
      })
    })
  });
  assert.equal(upToDate.ok, true);
  assert.equal(upToDate.hasUpdate, false);

  const failed = await checkLatestRelease({
    currentVersion: '1.2.1',
    fetchImpl: async () => { throw Error('network down'); }
  });
  assert.equal(failed.ok, false);
  assert.match(failed.error, /無法連線/);
  assert.equal(isAllowedReleaseUrl(failed.releaseUrl), true);
});

test('動態主題配色：過濾灰白背景、自動跟隨原站主色與手動色票切換', () => {
  assert.equal(isUsableThemeColor(parseCssColor('#ffffff')), false);
  assert.equal(isUsableThemeColor(parseCssColor('rgb(240, 240, 240)')), false);
  assert.equal(isUsableThemeColor(parseCssColor('rgba(0, 0, 0, 0)')), false);
  assert.equal(isUsableThemeColor(parseCssColor('#2a6f4e')), true);

  const detected = resolveThemePalette({ preset: 'auto', detectedHex: '#2a6f4e' });
  assert.equal(detected.source, 'detected');
  assert.equal(detected.primary, '#2a6f4e');
  assert.equal(detected.onPrimary, '#ffffff');

  const manual = resolveThemePalette({ preset: 'purple', detectedHex: '#2a6f4e' });
  assert.equal(manual.source, 'purple');
  assert.equal(manual.primary, '#63479a');

  const fallback = buildThemePalette('#2c4f85');
  assert.equal(fallback.primary, '#2c4f85');
});

test('登入失效及數量解析', () => {
  assert(looksLikeLogin('請登入 自然人憑證', '/Login'));
  assert(!looksLikeLogin('ToDoCaseHandling', '/SPEED30/'));
  assert.equal(parseCount('{"Count":"12"}', 'application/json'), 12);
  assert.equal(parseCount('<b>3</b>', 'text/html'), 3);
});

test('狀態分類含 SPEED30 DecisionDate、決行歸檔註記與安全開啟篩選', () => {
  // 明確完成歸檔註記／決存／存查：允許視為 archiveReady
  for (const done of ['決存', '存查', '已存查', '決行存查', '註記完成', '已註記', '歸檔註記完成', '決行歸檔註記完成', '可送歸檔', '決存(線)']) {
    assert.equal(hasDecisionArchiveNote(done), true, `expected done: ${done}`);
    assert.equal(hasDecisionWithoutNote(done), false, `expected not decision-only: ${done}`);
    assert.equal(classifyStatus('辦理中', done), 'archive', `expected archive for status=辦理中 decision=${done}`);
  }
  // 僅有決行日期、「決」、「決行」、「已決行」：不得自動歸檔，但仍供人工核對清單提醒
  for (const decisionOnly of ['決', '存', '決行', '已決', '已決行', '決行歸檔', '決(紙)', '115/12/30', '1151230']) {
    assert.equal(hasDecisionArchiveNote(decisionOnly), false, `expected NOT note-done: ${decisionOnly}`);
    assert.equal(hasDecisionWithoutNote(decisionOnly), true, `expected decision-only: ${decisionOnly}`);
    assert.notEqual(classifyStatus('辦理中', decisionOnly), 'archive', `must not auto-classify archive: ${decisionOnly}`);
    assert.equal(isArchivableDoc({ status: '辦理中', decision: decisionOnly, archiveReady: false }), true, `still visible for manual check: ${decisionOnly}`);
  }
  for (const pending of ['', '-', '—', '無', '未決', '尚未註記', '未註記', '未完成', '無註記', '免歸檔', '不歸檔', '退回', '撤回', '待決行 115/12/30', '陳核中']) {
    assert.equal(hasDecisionArchiveNote(pending), false, `expected not done: ${pending}`);
    assert.equal(hasDecisionWithoutNote(pending), false, `expected not decision-only: ${pending}`);
  }
  assert.equal(isDecisionPending('尚未註記'), true);
  assert.equal(isDecisionPending('免歸檔'), true);
  assert.equal(isDecisionPending('註記完成'), false);
  assert.equal(isArchiveStatusText('待歸檔'), true);
  assert.equal(isArchiveStatusText('送歸檔'), true);
  assert.equal(isArchiveStatusText('決行存查'), true);
  assert.equal(isArchiveStatusText('待歸檔註記'), false);
  assert.equal(isArchiveStatusText('尚未送歸檔'), false);
  assert.equal(isArchiveStatusText('免歸檔'), false);
  assert.equal(isArchiveStatusText('不歸檔'), false);
  assert.equal(classifyStatus('待決行', ''), 'approval');
  assert.equal(classifyStatus('待歸檔', '尚未註記'), null);
  assert.equal(isArchivableDoc({ status: '辦理中', decision: '決行歸檔註記完成', archiveReady: true }), true);
  assert.equal(isArchivableDoc({ status: '待歸檔', decision: '尚未註記', archiveReady: false }), false);
  assert.equal(isArchivableDoc({ status: '待歸檔', decision: null, archiveReady: true }), true);
  assert.equal(classifyStatus('受會辦理'), 'countersign');
  assert.equal(classifyStatus('陳核中'), 'approval');
  assert.equal(classifyStatus('辦理中'), 'todo');
  assert.equal(classifyStatus('未知狀態'), null);
  assert.equal(sanitizeToken('doc_1150037095_item'), 'doc_#_item');
  assert.equal(sanitizePath('/SPEED30/SUPERDESK/SUPERDESK/Editor?docId=1150037095'), '/SPEED30/SUPERDESK/SUPERDESK/Editor');
  assert.equal(checkArchive({ subject: '虛構公文', number: '1150001234', category: '收文' }).ready, true);
  assert.equal(checkArchive({ subject: '虛構已註記公文', number: '1150001236', category: '收文', decision: '決行歸檔註記完成', archiveReady: true }).ready, true);
  const unconfirmedArchive = checkArchive({ subject: '虛構未註記公文', number: '1150001237', category: '收文', decision: '尚未註記', archiveReady: false });
  assert.equal(unconfirmedArchive.ready, false);
  assert(unconfirmedArchive.warnings.some(w => w.includes('決行歸檔註記')));
  const warnArchive = checkArchive({ subject: '虛構併案密件', number: '1150001235', category: '收文', restricted: true, merged: true });
  assert.equal(warnArchive.ready, false);
  assert.equal(warnArchive.warnings.length, 2);
  // 驗證 findArchiveAction 絕不選取「決行歸檔註記」前置按鈕或最終確認送出按鈕，僅選取真正的「送歸檔」入口
  const fakeSaveBtn = { textContent: '確定送歸檔', getAttribute: () => 'SaveArchive' };
  const fakeNoteBtn = { id: '', textContent: '決行歸檔註記', getAttribute: k => (k === 'data-speed-id' ? 'DecisionArchiveNotes' : '') };
  const fakeSendLink = { id: '', textContent: '送歸檔', getAttribute: k => (k === 'data-speed-id' ? 'SendToArchive' : '') };
  const fakeRow = {
    querySelector: () => null,
    querySelectorAll: () => [fakeSaveBtn, fakeNoteBtn]
  };
  assert.equal(findArchiveAction(fakeRow), null);
  const noteOnlyRow = {
    querySelector: sel => sel.includes('SendToArchive') ? null : fakeNoteBtn,
    querySelectorAll: () => [fakeNoteBtn]
  };
  assert.equal(findArchiveAction(noteOnlyRow), null);
  const sendRow = {
    querySelector: sel => sel.includes('SendToArchive') ? fakeSendLink : null,
    querySelectorAll: () => [fakeNoteBtn, fakeSendLink]
  };
  assert.equal(findArchiveAction(sendRow), fakeSendLink);
});

test('選配自動歸檔：預設關閉、風險名單分流與未確認拒絕執行', async () => {
  assert.equal(DEFAULT_SETTINGS.autoArchiveEnabled, false);
  const { eligible, skipped } = partitionAutoArchiveCandidates([
    { id: '1', number: '1150000001', subject: '合格案件', category: '函', archiveReady: true, hasArchiveLink: true, check: { ready: true, missing: [], warnings: [] } },
    { id: '2', number: '1150000002', subject: '密件', category: '函', archiveReady: true, hasArchiveLink: true, restricted: true, check: { ready: false, missing: [], warnings: ['密件／限閱，請特別人工確認'] } },
    { id: '3', number: '1150000003', subject: '併案', category: '函', archiveReady: true, hasArchiveLink: true, merged: true, check: { ready: false, missing: [], warnings: ['併案公文，請確認主併案與附件齊全'] } },
    { id: '4', number: '1150000004', subject: '缺類別', category: '', archiveReady: true, hasArchiveLink: true, check: { ready: false, missing: ['公文類別'], warnings: [] } },
    { id: '5', number: '1150000005', subject: '未註記', category: '函', archiveReady: false, hasArchiveLink: true, check: { ready: false, missing: [], warnings: ['尚未確認完成決行歸檔註記，請先於原站確認'] } },
    { id: '6', number: '1150000006', subject: '無入口', category: '函', archiveReady: true, hasArchiveLink: false, check: { ready: true, missing: [], warnings: [] } }
  ]);
  assert.deepEqual(eligible.map(x => x.id), ['1']);
  assert.equal(skipped.length, 5);
  const warningText = buildAutoArchiveRiskLines(eligible, skipped).join('\n');
  assert.match(warningText, /誤歸檔/);
  assert.match(warningText, /難以撤回/);
  assert.match(warningText, /尚未實機驗證/);
  assert.equal(normalizeAutoArchiveItem({ id: '1', number: '1150000001', subject: '合格', category: '函', restricted: false, merged: false, archiveReady: true }).number, '1150000001');

  let clicked = false;
  const dummyEntry = { row: { querySelector: () => ({ click: () => { clicked = true; } }), querySelectorAll: () => [] }, lockedRow: null };
  const unconfirmed = await executeAutoArchiveOne(dummyEntry, null, { id: '1', number: '1150000001', subject: '合格', category: '函', archiveReady: true }, { riskConfirmed: false });
  assert.equal(unconfirmed.status, 'aborted');
  assert.equal(clicked, false);

  const secretSkip = await executeAutoArchiveOne(dummyEntry, null, { id: '2', number: '1150000002', subject: '密件', category: '函', archiveReady: true, restricted: true }, { riskConfirmed: true });
  assert.equal(secretSkip.status, 'skipped');
  assert.equal(clicked, false);

  const abortedEarly = await executeAutoArchiveOne(dummyEntry, null, { id: '1', number: '1150000001', subject: '合格', category: '函', archiveReady: true }, { riskConfirmed: true, shouldAbort: () => true });
  assert.equal(abortedEarly.status, 'aborted');
  assert.equal(clicked, false);

  // 驗證彈窗讀不到文號時一律中止且絕不點擊送出鍵
  let savedWhenNoDocNo = false;
  const fakeForm = {
    id: 'SendToArchiveDialog',
    isConnected: true,
    getAttribute: () => '',
    textContent: '',
    querySelector: sel => {
      if (sel.includes('DocNumber')) return { value: '', tagName: 'INPUT' };
      if (sel.includes('SendToArchive')) return { disabled: false, hasAttribute: () => false, getAttribute: () => '', classList: { contains: () => false }, isConnected: true, closest: () => null, click: () => { savedWhenNoDocNo = true; } };
      return null;
    },
    closest: sel => (sel?.includes('.k-window') ? fakeForm : null)
  };
  const fakeRoot = {
    querySelectorAll: sel => sel.includes('SendToArchiveDialog') || sel.includes('SendToArchive') ? [fakeForm] : [],
    querySelector: () => null
  };
  const noDocNoEntry = {
    row: {
      querySelector: sel => sel.includes('SendToArchive') ? { textContent: '送歸檔', getAttribute: k => (k === 'data-speed-id' ? 'SendToArchive' : ''), hasAttribute: () => false, classList: { contains: () => false }, click: () => {} } : null,
      querySelectorAll: () => []
    },
    lockedRow: null
  };
  const noDocNoRes = await executeAutoArchiveOne(noDocNoEntry, null, { id: '1', number: '1150000001', subject: '合格', category: '函', archiveReady: true }, { root: fakeRoot, riskConfirmed: true, waitFormMs: 100, pollMs: 10 });
  assert.equal(noDocNoRes.status, 'aborted');
  assert.match(noDocNoRes.reason, /讀不到文號/);
  assert.equal(savedWhenNoDocNo, false);
});

test('自動歸檔移出驗證：清單讀不到不得誤判為已移出，空有效陣列與輪詢刷新可正確判斷', async () => {
  const unavailable = await waitForRowRemoval(() => null, '1150000001', { waitMs: 30, pollMs: 10 });
  assert.equal(unavailable.verifiedRemoved, false);
  assert.equal(unavailable.removalStatus, 'grid-unavailable');

  const stillThere = await waitForRowRemoval(() => [{ id: '1150000001' }], '1150000001', { waitMs: 30, pollMs: 10 });
  assert.equal(stillThere.verifiedRemoved, false);
  assert.equal(stillThere.removalStatus, 'still-present');

  const emptyValid = await waitForRowRemoval(() => [], '1150000001', { waitMs: 60, pollMs: 10 });
  assert.equal(emptyValid.verifiedRemoved, true);
  assert.equal(emptyValid.removalStatus, 'removed');

  // 僅讀到 1 次空清單後隨即重現或逾時：不得誤判為已移出
  let flickerCalls = 0;
  const flickerEmpty = await waitForRowRemoval(() => {
    flickerCalls++;
    return flickerCalls === 1 ? [] : [{ id: '1150000001' }];
  }, '1150000001', { waitMs: 40, pollMs: 10 });
  assert.equal(flickerEmpty.verifiedRemoved, false);
  assert.equal(flickerEmpty.removalStatus, 'still-present');

  let singleEmptyHit = 0;
  const unconfirmedSingleEmpty = await waitForRowRemoval(() => {
    singleEmptyHit++;
    return singleEmptyHit === 1 ? [] : null;
  }, '1150000001', { waitMs: 40, pollMs: 10 });
  assert.equal(unconfirmedSingleEmpty.verifiedRemoved, false);
  assert.equal(unconfirmedSingleEmpty.removalStatus, 'grid-unavailable');

  // 連續 2 次讀到空清單才算確認移出；若時限內僅讀到 1 次空清單回報 grid-empty-unconfirmed
  const singleEmptyOnly = await waitForRowRemoval(() => [], '1150000001', { waitMs: 0, pollMs: 10 });
  assert.equal(singleEmptyOnly.verifiedRemoved, false);
  assert.equal(singleEmptyOnly.removalStatus, 'grid-empty-unconfirmed');
  let emptyCount = 0;
  const doubleEmpty = await waitForRowRemoval(() => {
    emptyCount++;
    return [];
  }, '1150000001', { waitMs: 60, pollMs: 10 });
  assert.equal(doubleEmpty.verifiedRemoved, true);
  assert(emptyCount >= 2);

  let calls = 0;
  const eventuallyRemoved = await waitForRowRemoval(() => {
    calls++;
    return calls === 1 ? null : calls === 2 ? [{ id: '1150000001' }] : [{ id: '1150000002' }];
  }, '1150000001', { waitMs: 150, pollMs: 10 });
  assert.equal(eventuallyRemoved.verifiedRemoved, true);
  assert.equal(eventuallyRemoved.removalStatus, 'removed');
});

test('既有內容保護、取消及不自動送出', () => {
  const events = [];
  globalThis.Event = class { constructor(type) { this.type = type; } };
  const field = { value: '原有擬辦', dispatchEvent: e => events.push(e.type) };
  assert.equal(fillOpinion(field, '新擬辦', { confirm: () => false }).ok, false);
  assert.equal(field.value, '原有擬辦');
  assert.equal(fillOpinion(field, '新擬辦', { confirm: () => true }).ok, true);
  assert.equal(field.value, '新擬辦');
  const appended = applyOpinionConfirmed(field, '第二段擬辦', { strategy: 'append' });
  assert.equal(appended.ok, true);
  assert.equal(appended.previous, '新擬辦');
  assert.equal(field.value, '新擬辦\n第二段擬辦');
  assert.deepEqual(events.slice(0, 2), ['input', 'change']);
  const source = readFileSync('speed30-helper/adapters/miaoli-speed30/editor.js', 'utf8');
  assert(!/\.submit\(|\.click\(/.test(source));
});

test('ICS 與 Google 日曆連結產生', () => {
  const ics = makeICS({ title: '虛構研習', date: '115年12月31日 14:00', location: '虛構教室' });
  assert.match(ics, /DTSTART;VALUE=DATE:20261231/);
  assert.match(ics, /LOCATION:虛構教室/);
  const gcal = googleCalendarUrl({ title: '虛構研習', date: '115/12/31', location: '虛構教室' });
  assert.match(gcal, /^https:\/\/calendar\.google\.com\/calendar\/render\?/);
  assert.match(gcal, /dates=20261231%2F20270101/);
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

test('storage.js：擴充功能重載失效（Extension context invalidated）防護', async () => {
  const prevChrome = globalThis.chrome;
  try {
    // 1. chrome.runtime.getURL('') 拋出 invalidated：讀取安全回傳預設值，使用者儲存維持拋錯避免假成功
    globalThis.chrome = {
      runtime: {
        id: undefined,
        getURL: () => { throw new Error('Extension context invalidated.'); },
        getManifest: () => ({ version: '1.3.3' })
      },
      storage: {
        local: {
          get: async () => { throw new Error('Extension context invalidated.'); },
          set: async () => { throw new Error('Extension context invalidated.'); },
          remove: async () => { throw new Error('Extension context invalidated.'); }
        },
        session: {
          get: async () => { throw new Error('Extension context invalidated.'); },
          set: async () => { throw new Error('Extension context invalidated.'); },
          remove: async () => { throw new Error('Extension context invalidated.'); }
        }
      }
    };
    assert.equal(isExtensionContextInvalidated(), true);
    assert.equal(await getSchoolWebDraft(), null);
    assert.equal(await getPendingOpinionDraft(), null);
    assert.equal(await consumeConverterDraft(), null);
    assert.deepEqual(await getDocuments(), { at: null, items: [] });
    assert.deepEqual(await getSettings(), DEFAULT_SETTINGS);
    assert.equal(await getTemplates(), undefined);
    assert.equal(await getLocalAiToken(), '');
    assert.equal(await getDetectedThemeHex(), '');
    assert.equal(await setDetectedThemeHex('#2a6f4e'), false);
    assert.equal((await getUpdateState()).latestVersion, '');
    assert.deepEqual((await todayStatus(new Date(2026, 11, 31))).events, []);
    await assert.rejects(() => setSettings({ role: '校長' }), /Extension context invalidated/);
    await assert.rejects(() => setTemplates([]), /Extension context invalidated/);

    // 2. runtime 仍看似正常但 storage 同步／非同步拋出 invalidated（含過期草稿清理）
    const sessionData = { speed30SchoolWebDraft: { at: 1, title: '已過期草稿' } };
    globalThis.chrome = {
      runtime: {
        id: 'mock-id',
        getURL: () => 'chrome-extension://mock-id/',
        getManifest: () => ({ version: '1.3.3' })
      },
      storage: {
        local: {
          get: () => { throw new Error('Extension context invalidated.'); },
          set: async () => {},
          remove: async () => {}
        },
        session: {
          get: async () => sessionData,
          set: async v => Object.assign(sessionData, v),
          remove: async () => { throw new Error('Extension context invalidated.'); }
        }
      }
    };
    assert.equal(isExtensionContextInvalidated(), false);
    assert.equal(await getSchoolWebDraft(), null);
    assert.deepEqual(await getSettings(), DEFAULT_SETTINGS);

    // 3. 正常寫入與讀取不影響既有行為
    await setSchoolWebDraft({ title: '虛構校網公告' });
    assert.equal((await getSchoolWebDraft()).title, '虛構校網公告');

    // 4. 非 invalidated 的真實錯誤不得被吞掉
    globalThis.chrome.storage.session.get = async () => { throw new Error('QUOTA_BYTES exceeded'); };
    await assert.rejects(() => getSchoolWebDraft(), /QUOTA_BYTES exceeded/);
  } finally {
    globalThis.chrome = prevChrome;
  }
});

test('本機 AI Provider：拒絕外部雲端端點、強制去識別化與本機模擬 API 呼叫', async () => {
  assert.throws(() => assertLocalEndpoint('https://api.openai.com/v1'), /僅允許本機模型端點/);
  assert.throws(() => assertLocalEndpoint('https://generativelanguage.googleapis.com/v1beta'), /僅允許本機模型端點/);
  assert.throws(() => new LocalProvider('https://example.com'), /僅允許本機模型端點/);
  assert(createProvider({ aiEnabled: false }) instanceof DisabledProvider);

  const report = redactWithReport('承辦人：王小明，文號 1150037095，身分證 A123456789，手機 0912-345-678，信箱 test@example.edu.tw');
  assert(!report.redacted.includes('王小明'));
  assert(!report.redacted.includes('1150037095'));
  assert(!report.redacted.includes('A123456789'));
  assert(!report.redacted.includes('0912-345-678'));
  assert(!report.redacted.includes('test@example.edu.tw'));
  assert(report.hits.length >= 5);

  const received = [];
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = Buffer.concat(chunks).toString('utf8');
    received.push({ method: req.method, url: req.url, auth: req.headers.authorization || '', body });
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/api/tags') return res.end(JSON.stringify({ models: [{ name: 'gemma3:4b' }] }));
    if (req.url === '/api/chat') return res.end(JSON.stringify({ message: { content: '**1. 擬依來文說明配合辦理。**\n2. 擬公告周知本校教職員工。' } }));
    if (req.url === '/v1/models') return res.end(JSON.stringify({ data: [{ id: 'local-qwen' }] }));
    if (req.url === '/v1/chat/completions') return res.end(JSON.stringify({ choices: [{ message: { content: '擬請教務處及資訊組會同研處。' } }] }));
    res.writeHead(404).end('{}');
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const ollama = new LocalProvider(base, { protocol: 'ollama', model: 'gemma3:4b' });
    const conn1 = await ollama.testConnection();
    assert.equal(conn1.ok, true);
    assert.deepEqual(conn1.models, ['gemma3:4b']);
    const res1 = await ollama.suggest({ task: 'opinion', role: '資訊組長', subject: '虛構研習通知，承辦人：王小明，手機 0912345678' });
    assert.equal(res1.ok, true);
    assert.equal(res1.isDraft, true);
    assert.match(res1.label, /AI 建議草稿/);
    assert.match(res1.content, /擬依來文說明配合辦理/);
    assert(!res1.content.includes('**'));
    const sentOllama = received.find(r => r.url === '/api/chat');
    assert(!sentOllama.body.includes('王小明'));
    assert(!sentOllama.body.includes('0912345678'));
    assert(sentOllama.body.includes('受文學校端'));

    const openaiLocal = new LocalProvider(base, { protocol: 'openai-local', model: 'local-qwen', token: 'local-secret-123' });
    const conn2 = await openaiLocal.testConnection();
    assert.deepEqual(conn2.models, ['local-qwen']);
    const res2 = await openaiLocal.suggest({ task: 'countersign', role: '教務主任', subject: '虛構跨處室研習活動' });
    assert.equal(res2.isDraft, true);
    assert.match(res2.content, /資訊組/);
    const sentOpenAi = received.find(r => r.url === '/v1/chat/completions');
    assert.equal(sentOpenAi.auth, 'Bearer local-secret-123');

    // 驗證創簽／創稿（試用功能）分段解析、去識別化與提示詞區隔
    const memoPayload = buildPromptPayload({
      task: 'composeMemo',
      role: '教學組長',
      userBrief: '擬辦教師數位研習，聯絡人：王小明，手機 0912345678'
    });
    assert.equal(memoPayload.mode, 'compose');
    assert.match(memoPayload.redactedPreview, /創簽稿需求要點/);
    assert(!memoPayload.redactedPreview.includes('0912345678'));
    assert(!memoPayload.redactedPreview.includes('王小明'));
    const letterPayload = buildPromptPayload({
      task: 'composeLetter',
      role: '總務主任',
      userBrief: '函請協助檢視場地借用事宜'
    });
    assert.match(letterPayload.system, /對外行文之「函」稿/);
    const sections = parseComposeSections('主旨：擬辦理虛構數位教學研習，請核示。\n說明：\n一、依年度計畫辦理。\n二、預計辦理 2 小時。\n擬辦：如奉核可，擬依說明辦理。');
    assert.equal(sections.length, 3);
    assert.deepEqual(sections.map(s => s.label), ['主旨', '說明', '擬辦']);
    assert.match(sections[1].text, /一、依年度計畫辦理/);
    const letterSections = parseComposeSections('【主旨】函送虛構活動計畫，請查照。\n【說明】詳如附件。\n【辦法】請依限辦理。');
    assert.deepEqual(letterSections.map(s => s.label), ['主旨', '說明', '辦法']);
    // 驗證意見 AI 與本文創簽稿任務嚴格分流，且本文寫入硬性拒絕簽核意見欄
    assert.equal('composeMemo' in OPINION_AI_TASKS, false);
    assert.equal('composeLetter' in OPINION_AI_TASKS, false);
    assert.deepEqual(Object.keys(COMPOSE_AI_TASKS).sort(), ['composeLetter', 'composeMemo']);
    const fakeOpinionField = { closest: sel => sel.includes('#flow-opinion-input') ? {} : null };
    const rejected = applyDocumentBodyConfirmed(fakeOpinionField, '主旨：測試本文');
    assert.equal(rejected.ok, false);
    assert.match(rejected.reason, /簽核意見欄/);
    const fakeBodyField = { closest: () => null };
    const rejectedEmpty = applyDocumentBodyConfirmed(fakeBodyField, '   ', { strategy: 'replace' });
    assert.equal(rejectedEmpty.ok, false);
    assert.match(rejectedEmpty.reason, /空白內容/);
  } finally {
    await new Promise(r => server.close(r));
  }
});
