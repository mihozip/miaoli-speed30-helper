import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve, extname, sep} from 'node:path';
import {chromium} from 'playwright';

const root = resolve('.');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };

const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (pathname === '/file_system/docnet/frame/CurrOpn.htm') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end('<!doctype html><html><body><textarea id="txtMemo"></textarea></body></html>');
      return;
    }
    if (pathname === '/file_system/docnet/jdocs2/jdoc.htm') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end(`<!doctype html><html><body>
        <div type="div_paragraph">主旨：虛構DocNet研習公文</div>
        <div type="div_paragraph">發文機關：虛構苗栗教育處</div>
        <div type="div_paragraph" id="niban">擬辦：</div>
        <textarea id="input_elem" style="width:20px;height:20px"></textarea>
        <script>
          document.getElementById('input_elem').addEventListener('paste', e => {
            const text = e.clipboardData?.getData('text/plain') || '';
            document.getElementById('niban').textContent += text;
          });
        </script>
      </body></html>`);
      return;
    }
    const path = resolve(root, '.' + pathname);
    if (path !== root && !path.startsWith(root + sep)) { res.writeHead(403).end(); return; }
    const final = extname(path) ? path : resolve(path, 'index.html');
    res.setHeader('Content-Type', types[extname(final)] || 'application/octet-stream');
    res.end(await readFile(final));
  } catch { res.writeHead(404).end(); }
});

function samplePDF() {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'
  ];
  const stream = 'BT /F1 14 Tf 50 750 Td (Hello PDF) Tj ET';
  objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  let pdf = '%PDF-1.4\n', offsets = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const start = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map(x => String(x).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`;
  return Buffer.from(pdf);
}

function makeStoredZip(files) {
  const enc = new TextEncoder();
  const locals = [], centrals = [];
  let offset = 0;
  for (const { name, data } of files) {
    const nameBytes = enc.encode(name);
    const body = data instanceof Uint8Array ? data : enc.encode(String(data));
    const local = new Uint8Array(30 + nameBytes.length + body.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x0800, true); lv.setUint16(8, 0, true);
    lv.setUint32(18, body.length, true); lv.setUint32(22, body.length, true); lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30); local.set(body, 30 + nameBytes.length);
    locals.push(local);
    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, 0x0800, true); cv.setUint16(10, 0, true);
    cv.setUint32(20, body.length, true); cv.setUint32(24, body.length, true); cv.setUint16(28, nameBytes.length, true); cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    centrals.push(central);
    offset += local.length;
  }
  const cdSize = centrals.reduce((s, a) => s + a.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true);
  ev.setUint32(12, cdSize, true); ev.setUint32(16, offset, true);
  const total = new Uint8Array(offset + cdSize + 22);
  let p = 0;
  for (const part of [...locals, ...centrals, eocd]) { total.set(part, p); p += part.length; }
  return Buffer.from(total);
}

test('離線模擬站與擴充功能整合', async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage();
  try {
    await page.addInitScript(() => {
      window.__messages = [];
      window.__listeners = [];
      window.chrome = {
        runtime: {
          getURL: path => `http://127.0.0.1:${location.port}/speed30-helper/${path}`,
          sendMessage: async msg => { window.__messages.push(msg); return { ok: true }; },
          onMessage: { addListener: fn => window.__listeners.push(fn) }
        },
        storage: { local: { get: async () => ({}), set: async () => {} }, session: { get: async () => ({}), set: async () => {}, remove: async () => {} } }
      };
    });
    await page.goto(`http://127.0.0.1:${port}/simulator/SPEED30/`);
    await page.addScriptTag({ url: `http://127.0.0.1:${port}/speed30-helper/content/bootstrap.js` });
    await page.waitForFunction(() => window.__listeners.length);
    // 清單頁掛載精簡 3 鍵原生風內嵌工具條並直接加上限辦到期徽章（無重複側邊抽屜）
    await page.locator('#speed30-inline-bar').waitFor({ timeout: 4000 });
    assert.equal(await page.locator('#speed30-inline-bar').count(), 1);
    assert.equal(await page.locator('#speed30-helper-host').count(), 0);
    assert.equal(await page.evaluate(() => document.getElementById('speed30-inline-bar').shadowRoot.querySelectorAll('#bar button').length), 3);
    assert((await page.locator('.speed30-due-badge').count()) >= 1);
    await page.locator('#nextPage').click();
    await page.waitForTimeout(400);
    assert.equal(await page.locator('#speed30-inline-bar').count(), 1);
    assert((await page.evaluate(() => window.__messages.filter(x => x.type === 'SPEED30_DOCUMENTS').length)) >= 2);
    // 確認到期徽章文字不會污染讀出的日期欄位
    const lastItems = await page.evaluate(() => window.__messages.filter(x => x.type === 'SPEED30_DOCUMENTS').at(-1).items);
    assert(lastItems.every(x => !String(x.deadline || '').includes('逾期')));
    const diagnostic = await page.evaluate(() => new Promise(resolve => window.__listeners[0]({ type: 'SPEED30_DIAGNOSTICS' }, null, resolve)));
    assert.equal(diagnostic.grid.found, true);
    assert(diagnostic.grid.columns.some(x => x.label === '主旨'));
    assert.equal(typeof diagnostic.editor.textareas, 'number');
    assert(!JSON.stringify(diagnostic).includes('虛構研習'));
    const firstId = lastItems[0].id;
    const opened = await page.evaluate(id => new Promise(resolve => window.__listeners[0]({ type: 'SPEED30_OPEN_VISIBLE_ITEM', id }, null, resolve)), firstId);
    assert.equal(opened.ok, true);

    await page.evaluate(() => history.pushState(null, '', '/SPEED30/SUPERDESK/SUPERDESK/Editor?mock=1'));
    await page.waitForTimeout(350);
    assert.equal(await page.locator('#speed30-inline-bar').count(), 1);
    await page.locator('#noteEditor').fill('原有擬辦');
    // 直接點頂部攤開的範本按鈕 → 跳出頁內已有內容保護條（無原生 confirm 彈窗）
    await page.locator('#speed30-inline-bar button[data-tpl-id]').first().click();
    await page.locator('#speed30-inline-bar #confirmStrip').waitFor({ state: 'visible' });
    await page.locator('#speed30-inline-bar #confirmStrip button', { hasText: '取消' }).click();
    assert.equal(await page.locator('#noteEditor').inputValue(), '原有擬辦');
    // 測試「附加在後面」與「↩ 復原」
    await page.locator('#speed30-inline-bar button[data-tpl-id]').first().click();
    await page.locator('#speed30-inline-bar #confirmStrip button', { hasText: '附加在後面' }).click();
    assert.match(await page.locator('#noteEditor').inputValue(), /^原有擬辦\n/);
    await page.locator('#speed30-inline-bar #confirmStrip button', { hasText: '復原' }).click();
    assert.equal(await page.locator('#noteEditor').inputValue(), '原有擬辦');

    await page.locator('#expireSession').click();
    await page.waitForTimeout(400);
    assert.equal(await page.locator('#speed30-inline-bar').count(), 0);
    assert.equal(await page.locator('.speed30-due-badge').count(), 0);
    assert((await page.evaluate(() => window.__messages)).some(x => x.type === 'SPEED30_LOGOUT'));

    await page.goto(`http://127.0.0.1:${port}/speed30-helper/converter/`);
    await page.locator('#pdf').setInputFiles({ name: 'sample.pdf', mimeType: 'application/pdf', buffer: samplePDF() });
    await page.locator('#parse').click();
    await page.waitForFunction(() => !document.querySelector('#parseStatus').textContent.includes('解析中'));
    assert.match(await page.locator('#parseStatus').textContent(), /擷取完成/);

    // 測試純文字開會通知單擷取
    await page.locator('#rawText').fill('速　別：最速件\n開 會 事 由：虛構資訊會議\n開 會 時 間：115/12/31 10:00\n開 會 地 點：虛構會議室\n說　明：請詳見 https://example.edu.tw/info');
    await page.locator('#parseText').click();
    assert.equal(await page.locator('#title').inputValue(), '虛構資訊會議');
    assert.equal(await page.locator('#speed').inputValue(), '最速件');
    assert.equal(await page.locator('#eventPlace').inputValue(), '虛構會議室');
    assert.equal(await page.locator('#links').inputValue(), 'https://example.edu.tw/info');

    // 測試本機 ZIP 解壓分揀與 ODT 頁內安全預覽
    const odtZip = makeStoredZip([{ name: 'content.xml', data: '<?xml version="1.0" encoding="UTF-8"?><office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"><office:body><office:text><text:p>虛構ODT計畫內文</text:p></office:text></office:body></office:document-content>' }]);
    const gongwenZip = makeStoredZip([
      { name: '115E0001-1.pdf', data: samplePDF() },
      { name: '115E0001.di', data: '<di/>' },
      { name: '虛構實施計畫.odt', data: odtZip }
    ]);
    await page.locator('#zipFile').setInputFiles({ name: 'gongwen.zip', mimeType: 'application/zip', buffer: gongwenZip });
    await page.locator('#parseZip').click();
    await page.waitForFunction(() => document.querySelector('#parseStatus').textContent.includes('ZIP 解壓完成'));
    assert.match(await page.locator('#parseStatus').textContent(), /附件 1 份/);
    assert.match(await page.locator('#attachments').inputValue(), /虛構實施計畫\.odt/);
    assert.match(await page.locator('#swCompliance').textContent(), /附件合規檢查通過/);
    // 模擬輸入未含中文且缺 odt 的 docx 附件，應立刻提示校網退件風險
    await page.locator('#attachments').fill('attach01.docx');
    assert.match(await page.locator('#swCompliance').textContent(), /校網附件退件風險/);
    assert.match(await page.locator('#swCompliance').textContent(), /odt/);
    assert.equal(await page.locator('#swOffDate').inputValue(), '2026-12-31');
    await page.locator('#zipFilesList .doc').nth(1).locator('button', { hasText: '頁內預覽' }).click();
    await page.waitForFunction(() => document.querySelector('#filePreviewBox').textContent.includes('虛構ODT計畫內文'));
    assert.equal(await page.locator('#previewCard').isVisible(), true);
    await page.locator('#closePreview').click();
    assert.equal(await page.locator('#previewCard').isHidden(), true);

    // Kendo 鎖定欄 + 分離表頭 + DecisionDate（決存）+ 民國 7 碼日期
    const lockedParsed = await page.evaluate(async () => {
      const grid = document.createElement('div');
      grid.id = 'ToDoGrid';
      grid.className = 'k-grid';
      grid.innerHTML = `
        <div class="k-grid-header">
          <div class="k-grid-header-locked"><table><thead><tr><th data-field="DocNumber">公文文號</th></tr></thead></table></div>
          <div class="k-grid-header-wrap"><table><thead><tr>
            <th data-field="SubjectDisplay"><a class="k-link">案件主旨 ▲</a></th>
            <th data-field="SourceDepartment">來源機關</th>
            <th data-field="Deadline">限辦日</th>
            <th data-field="DecisionDate">決</th>
          </tr></thead></table></div>
        </div>
        <div class="k-grid-content-locked"><table><tbody><tr><td><a data-speed-id="docNumber" href="#">1150037095 (線)</a></td></tr></tbody></table></div>
        <div class="k-grid-content"><table><tbody><tr data-uid="u-1">
          <td>虛構鎖定欄研習通知</td><td>虛構教育處</td><td>1151231</td><td>決存</td>
        </tr></tbody></table></div>`;
      document.body.append(grid);
      const {readGrid} = await import('/speed30-helper/adapters/miaoli-speed30/grid.js');
      const {classifyStatus} = await import('/speed30-helper/adapters/miaoli-speed30/workflow.js');
      const row = readGrid()[0];
      return { row, cls: classifyStatus(row.status, row.decision) };
    });
    assert.equal(lockedParsed.row.number, '1150037095');
    assert.equal(lockedParsed.row.subject, '虛構鎖定欄研習通知');
    assert.equal(lockedParsed.row.agency, '虛構教育處');
    assert.equal(lockedParsed.row.deadline, '115/12/31');
    assert.equal(lockedParsed.row.decision, '決存');
    assert.equal(lockedParsed.cls, 'archive');

    // 苗栗 SPEED30 實機 14 欄表頭（文/速/密/併/列管/決/公文文號/主旨/承辦單位/承辦人員/來文單位/限辦日期）
    const miaoliParsed = await page.evaluate(async () => {
      document.body.innerHTML = `<div id="ToDoGrid" class="k-grid">
        <div class="k-grid-header"><table><thead><tr>
          <th>選單</th><th>選取</th><th>文</th><th>速</th><th>密</th><th>併</th><th>列管</th><th>決</th>
          <th>↕ 公文文號</th><th>主旨</th><th>承辦單位</th><th>承辦人員</th><th>來文單位</th><th>↕ 限辦日期</th>
        </tr></thead></table></div>
        <div class="k-grid-content"><table><tbody>
          <tr>
            <td>≡</td><td>☐</td><td>函</td><td>速</td><td></td><td></td><td></td><td>決</td>
            <td>1150045678 (線)</td><td>虛構苗栗一般公文</td><td>模擬總務處</td><td>模擬人員</td><td>虛構苗栗教育處</td><td>115/12/31</td>
          </tr>
          <tr>
            <td>≡</td><td>☐</td><td>函</td><td>最</td><td>密</td><td></td><td></td><td></td>
            <td>1150045679 (線)</td><td>虛構密件案件</td><td>模擬人事室</td><td>模擬人員</td><td>虛構人事處</td><td>115/12/30</td>
          </tr>
        </tbody></table></div>
      </div>`;
      const {readGrid} = await import('/speed30-helper/adapters/miaoli-speed30/grid.js');
      return readGrid();
    });
    assert.equal(miaoliParsed.length, 2);
    assert.equal(miaoliParsed[0].agency, '虛構苗栗教育處');
    assert.equal(miaoliParsed[0].category, '函');
    assert.equal(miaoliParsed[0].speed, '速');
    assert.equal(miaoliParsed[0].decision, '決');
    assert.equal(miaoliParsed[0].restricted, false);
    assert.equal(miaoliParsed[1].restricted, true);
    assert.equal(miaoliParsed[1].agency, '虛構人事處');

    // SPEED30 /Editor 原函、個人/單位意見、附件、會辦、已決行與密件、去識別化診斷
    const editorCheck = await page.evaluate(async () => {
      document.body.innerHTML = `
        <div class="desktop-title">公文文號：1150098765</div>
        <ul class="nav-list"><li class="sg-btn"><a href="#">會辦</a></li></ul>
        <div class="ContentEditor">
          <p>發文機關：虛構苗栗縣政府</p>
          <p>主旨：虛構校安演練填報通知</p>
          <p>速別：最速件</p>
          <p>辦理期限：115/12/31</p>
          <p>說明：請各校依限回報。</p>
        </div>
        <div class="doc-item-info"><ul class="doc-sub-list">
          <li class="doc-sub-list-item"><span class="doc-sub-list-content"><span class="doc-sub-list-label">來文附件：</span><a href="/SPEED30/ODManagerFileIO/Download/?fileName=演練實施計畫.pdf">附件1</a></span></li>
          <li class="doc-sub-list-item"><span class="doc-sub-list-content"><span class="doc-sub-list-label">參考附件：</span><a download="補充說明.odt" href="/SPEED30/ODManagerFileIO/Download/?id=2">附件2</a></span></li>
          <li class="doc-sub-list-item"><span class="doc-sub-list-content"><span class="doc-sub-list-label">來文附件：</span><a href="#">待上傳.pdf</a> 上傳中</span></li>
        </ul></div>
        <div id="flow-opinion-input" contenteditable="true"><br></div>
        <div id="unit-opinion-input" contenteditable="true"></div>
        <form id="aspnetForm">
          <select id="ctl00_SubPlace_cdrpDept_drpCodeName"><option>教務處</option><option>學務處</option></select>
          <select id="ctl00_SubPlace_dlReadUsr_RightListBox"><option>t001_王小明</option></select>
          <input type="radio" id="ctl00_SubPlace_rdoFlow" checked>
        </form>`;
      document.body.className = 'editor-normal';
      const docMod = await import('/speed30-helper/adapters/miaoli-speed30/document.js');
      const edMod = await import('/speed30-helper/adapters/miaoli-speed30/editor.js');
      const wfMod = await import('/speed30-helper/adapters/miaoli-speed30/workflow.js');
      const diagMod = await import('/speed30-helper/adapters/miaoli-speed30/diagnostics.js');

      const doc = docMod.currentDocument();
      const attachments = docMod.readAttachments();
      const candidates = edMod.opinionCandidatesInfo();
      const primary = edMod.opinionField();
      const filled = edMod.fillOpinion(primary, '擬依限填報後存查。\n第二行說明。', { confirm: () => true });
      const readBack = edMod.getOpinion(primary);
      const countersign = wfMod.inspectCountersign();
      const diagJson = JSON.stringify(diagMod.collectDiagnostics(document, { page: 'editor' }));

      // 測試已決行阻擋
      document.querySelector('.desktop-title').textContent = '公文文號：1150098765 公文已決行';
      const blockedDecided = edMod.fillOpinion(primary, '不應寫入', { confirm: () => true });

      // 測試密件阻擋
      document.querySelector('.ContentEditor').innerHTML = '<p>密等：密</p><p>主旨：虛構密件主旨</p>';
      const secretDoc = docMod.currentDocument();

      return { doc, attachments, candidateKinds: candidates.map(c => c.kind), primaryId: primary?.id, filled, readBack, countersign, diagJson, blockedDecided, secretDoc };
    });

    assert.equal(editorCheck.doc.number, '1150098765');
    assert.equal(editorCheck.doc.subject, '虛構校安演練填報通知');
    assert.equal(editorCheck.doc.agency, '虛構苗栗縣政府');
    assert.equal(editorCheck.doc.speed, '最速件');
    assert.equal(editorCheck.attachments.length, 3);
    assert.equal(editorCheck.attachments.filter(a => !a.pending).map(a => a.name).join(','), '演練實施計畫.pdf,補充說明.odt');
    assert.deepEqual(editorCheck.candidateKinds, ['flow-opinion', 'unit-opinion']);
    assert.equal(editorCheck.primaryId, 'flow-opinion-input');
    assert.equal(editorCheck.filled.ok, true);
    assert.equal(editorCheck.readBack, '擬依限填報後存查。\n第二行說明。');
    assert.equal(editorCheck.countersign.hasEntry, true);
    assert.equal(editorCheck.countersign.hasForm, true);
    assert.equal(editorCheck.countersign.mode, '順會');
    assert.equal(editorCheck.countersign.selectedUnits[0], 't001_王小明');
    assert.equal(editorCheck.blockedDecided.ok, false);
    assert.match(editorCheck.blockedDecided.reason, /已決行/);
    assert.equal(editorCheck.secretDoc.restricted, true);
    assert.equal(editorCheck.secretDoc.subject, '');
    // 嚴格去識別化檢查：絕不包含公文主旨、機關、10 碼文號、附件名、人名
    for (const sensitive of ['虛構校安演練填報通知', '虛構苗栗縣政府', '1150098765', '演練實施計畫.pdf', '王小明']) {
      assert(!editorCheck.diagJson.includes(sensitive), `診斷輸出不應包含敏感內容：${sensitive}`);
    }

    // DocNet 同源 /file_system/docnet/ 巢狀框架（CurrOpn.htm + jdoc.htm）
    const docnetCheck = await page.evaluate(async () => {
      document.body.className = '';
      document.body.innerHTML = `
        <iframe id="fMemo" src="/file_system/docnet/frame/CurrOpn.htm" style="width:200px;height:120px"></iframe>
        <iframe id="fJdoc" src="/file_system/docnet/jdocs2/jdoc.htm" style="width:300px;height:200px"></iframe>`;
      await Promise.all([...document.querySelectorAll('iframe')].map(f => new Promise(r => f.addEventListener('load', r, { once: true }))));
      const docMod = await import('/speed30-helper/adapters/miaoli-speed30/document.js');
      const edMod = await import('/speed30-helper/adapters/miaoli-speed30/editor.js');
      const doc = docMod.currentDocument();
      const candidates = edMod.opinionCandidatesInfo();
      const memo = candidates.find(c => c.kind === 'docnet-memo');
      const jdoc = candidates.find(c => c.kind === 'docnet-jdoc');
      const memoRes = edMod.fillOpinion(memo.field, '擬閱後存查。', { confirm: () => true, mode: memo.mode });
      const jdocRes = edMod.fillOpinion(jdoc.field, '擬依規定辦理。', { confirm: () => true, mode: jdoc.mode });
      const jdocAfter = edMod.getOpinion(jdoc.field, { mode: 'jdoc' });
      // 驗證頂層頁面出現「公文已決行」時，子框架 DocNet 欄位也會被阻擋寫入
      const topTitle = document.createElement('div');
      topTitle.className = 'desktop-title';
      topTitle.textContent = '公文文號：1150098765 公文已決行';
      document.body.prepend(topTitle);
      const blockedChild = edMod.fillOpinion(memo.field, '不應寫入', { confirm: () => true, mode: memo.mode });
      return { doc, kinds: candidates.map(c => c.kind), memoRes, memoVal: memo.field.value, jdocRes, jdocAfter, blockedChild };
    });
    assert.equal(docnetCheck.doc.subject, '虛構DocNet研習公文');
    assert.equal(docnetCheck.doc.agency, '虛構苗栗教育處');
    assert.deepEqual(docnetCheck.kinds, ['docnet-memo', 'docnet-jdoc']);
    assert.equal(docnetCheck.memoRes.ok, true);
    assert.equal(docnetCheck.memoVal, '擬閱後存查。');
    assert.equal(docnetCheck.jdocRes.ok, true);
    assert.equal(docnetCheck.jdocAfter, '擬依規定辦理。');
    assert.equal(docnetCheck.blockedChild.ok, false);
    assert.match(docnetCheck.blockedChild.reason, /已決行/);

    // 離線模擬苗栗校網（ssin.mlc.edu.tw /Manage/NewsData/AD_Data.php）草稿帶入、多筆連結、既有內容保護與復原（絕不自動送出）
    await page.goto(`http://127.0.0.1:${port}/simulator/schoolweb/Manage/NewsData/AD_Data.html`);
    await page.evaluate(() => {
      window.__swCleared = false;
      window.chrome = {
        runtime: {
          getURL: path => `http://127.0.0.1:${location.port}/speed30-helper/${path}`,
          sendMessage: async msg => {
            if (msg.type === 'GET_SCHOOLWEB_DRAFT') {
              return {
                ok: true,
                result: {
                  title: '【最速件】虛構苗栗校網研習公告',
                  content: '請各處室依期限完成報名。\n\n活動／開會時間：115年12月31日 14:00',
                  range: '內',
                  offDate: '2026-12-31',
                  links: [
                    { title: '線上報名表', url: 'https://example.edu.tw/apply' },
                    { title: '實施計畫說明頁', url: 'https://example.edu.tw/plan' }
                  ],
                  jobName: '資訊組長',
                  attachments: ['attach01.docx'],
                  compliance: { errors: ['「attach01.docx」檔名不含中文字（校網會退件）。'] }
                }
              };
            }
            if (msg.type === 'CLEAR_SCHOOLWEB_DRAFT') {
              window.__swCleared = true;
              return { ok: true };
            }
            return { ok: true };
          }
        }
      };
    });
    await page.addScriptTag({ type: 'module', url: `http://127.0.0.1:${port}/speed30-helper/adapters/miaoli-schoolweb/content.js` });
    const swBar = page.locator('#speed30-schoolweb-bar');
    await swBar.waitFor({ timeout: 4000 });
    assert.match(await swBar.locator('#complianceBox').textContent(), /檔名不含中文字/);
    assert.equal(await swBar.locator('#rangePick').inputValue(), '內');
    await swBar.locator('#btnFill').click();
    assert.equal(await page.locator('input[name="News_Title"]').inputValue(), '【最速件】虛構苗栗校網研習公告');
    assert.match(await page.locator('#News_Content').inputValue(), /請各處室依期限完成報名/);
    assert.equal(await page.locator('#News_Range').inputValue(), '內');
    assert.equal(await page.locator('#News_OffDate').inputValue(), '2026-12-31');
    assert.equal(await page.locator('#JobName').inputValue(), '資訊組長');
    assert.equal(await page.locator('#UrlBlock input[name="WebUrl_Link[]"]').count(), 2);
    assert.equal(await page.locator('#UrlBlock input[name="WebUrl_Title[]"]').nth(1).inputValue(), '實施計畫說明頁');
    assert.equal(await page.locator('#UrlBlock input[name="WebUrl_Link[]"]').nth(1).inputValue(), 'https://example.edu.tw/plan');
    assert.equal(await page.evaluate(() => window.__submitted), false);
    assert.equal(await page.locator('#authenticity_token').inputValue(), 'mock-csrf-token-0000');
    assert.equal(await page.evaluate(() => window.__swCleared), true);

    // 測試既有內容覆蓋保護與復原
    await swBar.locator('#btnFill').click();
    await swBar.locator('#confirmStrip').waitFor({ state: 'visible' });
    await swBar.locator('#btnCancelOverwrite').click();
    await swBar.locator('#btnUndo').click();
    assert.equal(await page.locator('input[name="News_Title"]').inputValue(), '');
    assert.equal(await page.locator('#News_Range').inputValue(), '外');
  } finally {
    await browser.close();
    await new Promise(r => server.close(r));
  }
});
