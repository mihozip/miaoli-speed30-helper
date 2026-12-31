import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeDocuments, categories, decisionLevels } from './SPEED30/data.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const sleep = ms => new Promise(done => setTimeout(done, ms));
const chromeCandidates = [process.env.SIMULATOR_CHROME, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'].filter(Boolean);

test('24 筆虛構公文資料完整且無重複文號', () => {
  const docs = makeDocuments(new Date(2026, 11, 31));
  assert.equal(docs.length, 24);
  assert.equal(new Set(docs.map(doc => doc.number)).size, 24);
  assert.equal(docs.filter(doc => doc.status === '待歸檔').length, 6);
  assert.ok(docs.every(doc => doc.id.startsWith('SIM-') && doc.number.startsWith('虛測字') && doc.agency.startsWith('虛構')));
  assert.ok(docs.every(doc => categories.includes(doc.category) && decisionLevels.includes(doc.decisionLevel)));
  assert.ok(docs.some(doc => !doc.deadline));
});

test('本機靜態站瀏覽器流程', async t => {
  let browserPath;
  for (const candidate of chromeCandidates) { try { await access(candidate); browserPath = candidate; break; } catch {} }
  if (!browserPath) { t.skip('未找到 Chrome 或 Edge；設定 SIMULATOR_CHROME 後可執行瀏覽器測試'); return; }
  const server = createServer(async (request, response) => {
    try {
      const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      const target = resolve(root, `.${pathname}`, pathname.endsWith('/') ? 'index.html' : '');
      if (!target.startsWith(resolve(root) + sep)) { response.writeHead(403).end(); return; }
      const body = await readFile(target);
      response.setHeader('Content-Type', target.endsWith('.mjs') ? 'text/javascript; charset=utf-8' : target.endsWith('.css') ? 'text/css; charset=utf-8' : 'text/html; charset=utf-8');
      response.end(body);
    } catch { response.writeHead(404).end(); }
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const address = `http://127.0.0.1:${server.address().port}/SPEED30/`;
  const profile = await mkdtemp(join(tmpdir(), 'speed30-sim-test-'));
  const browser = spawn(browserPath, ['--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--disable-extensions', '--remote-debugging-port=0', `--user-data-dir=${profile}`, address], { stdio: 'ignore', windowsHide: true });
  let socket;
  try {
    let port;
    for (let i = 0; i < 100 && !port; i++) { try { port = Number((await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]); } catch { await sleep(100); } }
    assert.ok(port, '瀏覽器偵錯埠應啟動');
    let page;
    for (let i = 0; i < 100 && !page; i++) {
      try { const tabs = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); page = tabs.find(tab => tab.type === 'page' && tab.url === address); } catch {}
      if (!page) await sleep(100);
    }
    assert.ok(page, '模擬頁應在瀏覽器開啟');
    socket = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((done, reject) => { socket.addEventListener('open', done, { once: true }); socket.addEventListener('error', reject, { once: true }); });
    let nextId = 0;
    const pending = new Map();
    socket.addEventListener('message', event => {
      const message = JSON.parse(event.data);
      if (!message.id || !pending.has(message.id)) return;
      const { done, reject } = pending.get(message.id); pending.delete(message.id);
      if (message.error) reject(new Error(message.error.message)); else done(message.result);
    });
    const evaluate = expression => new Promise((done, reject) => {
      const id = ++nextId;
      pending.set(id, { done: result => {
        if (result.exceptionDetails) reject(new Error(result.exceptionDetails.text));
        else done(result.result.value);
      }, reject });
      socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, returnByValue: true, awaitPromise: true } }));
    });
    for (let i = 0; i < 50; i++) { if (await evaluate("document.querySelectorAll('#gridBody tr').length") === 8) break; await sleep(100); }
    assert.equal(await evaluate("document.querySelectorAll('#gridBody tr').length"), 8);
    assert.equal(await evaluate("document.querySelector('#resultCount').textContent"), '共 24 筆');
    assert.equal(await evaluate("document.querySelector('#ToDoGrid').classList.contains('k-grid')"), true);
    assert.equal(await evaluate("(() => { const s=document.querySelector('#search'); s.value='虛構資訊安全'; s.dispatchEvent(new Event('input',{bubbles:true})); return document.querySelector('#resultCount').textContent; })()"), '共 1 筆');
    assert.equal(await evaluate("(() => { document.querySelector('#resetFilters').click(); document.querySelector('[data-view=archive]').click(); return document.querySelector('#resultCount').textContent; })()"), '共 6 筆');
    assert.equal(await evaluate("(() => { document.querySelector('#gridBody button').click(); return !document.querySelector('#archiveChecklist').hidden; })()"), true);
    assert.equal(await evaluate("(() => { document.querySelector('#checkArchive').click(); return document.querySelector('#archiveFeedback').textContent; })()"), '尚有 3 項未核對。');
    assert.equal(await evaluate("(() => { for(const x of document.querySelectorAll('#archiveChecklist input')) x.checked=true; document.querySelector('#checkArchive').click(); return document.querySelector('#archiveFeedback').textContent.includes('核對項目已完成'); })()"), true);
    assert.equal(await evaluate("(() => { document.querySelector('#backToList').click(); document.querySelector('[data-view=inbox]').click(); document.querySelector('#search').value='虛測字第00002號'; document.querySelector('#search').dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('#gridBody button').click(); return document.querySelectorAll('#attachmentList button').length; })()"), 1);
    assert.equal(await evaluate("(() => { const note=document.querySelector('#noteEditor'); note.value='虛構測試便簽'; document.querySelector('#saveNote').click(); document.querySelector('#categoryEditor').value='人事業務'; document.querySelector('#saveClassification').click(); document.querySelector('#consultationChoices input').checked=true; document.querySelector('#saveConsultation').click(); return note.value + '|' + document.querySelector('#detailFields').textContent.includes('人事業務'); })()"), '虛構測試便簽|true');
    assert.equal(await evaluate("(() => { document.querySelector('#backToList').click(); document.querySelector('#gridBody button').click(); return document.querySelector('#noteEditor').value; })()"), '虛構測試便簽');
    assert.equal(await evaluate("(() => { document.querySelector('#expireSession').click(); return !document.querySelector('#sessionScreen').hidden && document.querySelector('#app').inert && !document.querySelector('#ToDoGrid') && !document.querySelector('[data-speed-funcid]'); })()"), true);
    assert.equal(await evaluate("(() => { document.querySelector('#restoreSession').click(); document.querySelector('#search').value='虛測字第00002號'; document.querySelector('#search').dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('#gridBody button').click(); return document.querySelector('#noteEditor').value; })()"), '');
  } finally {
    socket?.close(); browser.kill(); await new Promise(done => server.close(done));
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 });
  }
});
