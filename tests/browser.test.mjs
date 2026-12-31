import test from 'node:test';import assert from 'node:assert/strict';
import {createServer} from 'node:http';import {readFile} from 'node:fs/promises';import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';
const root=resolve('.');const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png'};
const server=createServer(async(req,res)=>{try{const path=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(path!==root&&!path.startsWith(root+sep)){res.writeHead(403).end();return;}const final=extname(path)?path:resolve(path,'index.html');res.setHeader('Content-Type',types[extname(final)]||'application/octet-stream');res.end(await readFile(final));}catch{res.writeHead(404).end();}});
function samplePDF(){const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];const stream='BT /F1 14 Tf 50 750 Td (Hello PDF) Tj ET';objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);let pdf='%PDF-1.4\n',offsets=[0];for(let i=0;i<objects.length;i++){offsets.push(Buffer.byteLength(pdf));pdf+=`${i+1} 0 obj\n${objects[i]}\nendobj\n`;}const start=Buffer.byteLength(pdf);pdf+=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n${offsets.slice(1).map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`;return Buffer.from(pdf);}
test('離線模擬站與擴充功能整合',async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;
  const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
  const page=await browser.newPage();
  try{
    await page.addInitScript(()=>{window.__messages=[];window.__listeners=[];window.chrome={runtime:{getURL:path=>`http://127.0.0.1:${location.port}/speed30-helper/${path}`,sendMessage:async msg=>{window.__messages.push(msg);return {ok:true};},onMessage:{addListener:fn=>window.__listeners.push(fn)}},storage:{local:{get:async()=>({}),set:async()=>{}},session:{get:async()=>({}),set:async()=>{}}}};});
    await page.goto(`http://127.0.0.1:${port}/simulator/SPEED30/`);
    await page.addScriptTag({url:`http://127.0.0.1:${port}/speed30-helper/content/bootstrap.js`});
    await page.waitForFunction(()=>window.__listeners.length);
    assert.equal(await page.locator('#speed30-helper-host').count(),0);
    await page.locator('#nextPage').click();
    await page.waitForTimeout(400);
    assert.equal(await page.locator('#speed30-helper-host').count(),0);
    assert((await page.evaluate(()=>window.__messages.filter(x=>x.type==='SPEED30_DOCUMENTS').length))>=2);
    const diagnostic=await page.evaluate(()=>new Promise(resolve=>window.__listeners[0]({type:'SPEED30_DIAGNOSTICS'},null,resolve)));
    assert.equal(diagnostic.grid.found,true);assert(diagnostic.grid.columns.some(x=>x.label==='主旨'));assert.equal(typeof diagnostic.editor.textareas,'number');assert(!JSON.stringify(diagnostic).includes('虛構研習'));
    const firstId=await page.evaluate(()=>window.__messages.filter(x=>x.type==='SPEED30_DOCUMENTS').at(-1).items[0].id);
    const opened=await page.evaluate(id=>new Promise(resolve=>window.__listeners[0]({type:'SPEED30_OPEN_VISIBLE_ITEM',id},null,resolve)),firstId);
    assert.equal(opened.ok,true);
    await page.evaluate(()=>history.pushState(null,'','/SPEED30/SUPERDESK/SUPERDESK/Editor?mock=1'));
    await page.locator('#speed30-helper-host').waitFor({timeout:4000});
    assert.equal(await page.locator('#speed30-helper-host').count(),1);
    await page.locator('#noteEditor').fill('原有擬辦');
    await page.evaluate(()=>document.getElementById('speed30-helper-host').shadowRoot.getElementById('toggle').click());
    page.once('dialog',d=>d.dismiss());
    await page.evaluate(()=>document.getElementById('speed30-helper-host').shadowRoot.querySelector('[data-action="quick"]').click());
    await page.waitForTimeout(200);
    assert.equal(await page.locator('#noteEditor').inputValue(),'原有擬辦');
    await page.locator('#expireSession').click();
    await page.waitForTimeout(400);
    assert.equal(await page.locator('#speed30-helper-host').count(),0);
    assert((await page.evaluate(()=>window.__messages)).some(x=>x.type==='SPEED30_LOGOUT'));
    await page.goto(`http://127.0.0.1:${port}/speed30-helper/converter/`);
    await page.locator('#pdf').setInputFiles({name:'sample.pdf',mimeType:'application/pdf',buffer:samplePDF()});
    await page.locator('#parse').click();
    await page.waitForFunction(()=>!document.querySelector('#parseStatus').textContent.includes('解析中'));
    assert.match(await page.locator('#parseStatus').textContent(),/擷取完成/);
    const parsed=await page.evaluate(async()=>{const grid=document.createElement('div');grid.id='ToDoGrid';grid.innerHTML='<div class="k-grid-header"><table><thead><tr><th data-field="DocNumber">代碼</th><th data-field="SubjectDisplay">案件</th><th data-field="SourceDepartment">來源</th><th data-field="Deadline">辦理日</th></tr></thead></table></div><div class="k-grid-content"><table><tbody><tr data-id="mock-1"><td>虛構字001</td><td>虛構研習通知</td><td>虛構教育處</td><td>115/12/31</td></tr></tbody></table></div>';document.body.append(grid);return (await import('/speed30-helper/adapters/miaoli-speed30/grid.js')).readGrid()[0];});
    assert.equal(parsed.subject,'虛構研習通知');assert.equal(parsed.agency,'虛構教育處');assert.equal(parsed.deadline,'115/12/31');
  }finally{await browser.close();await new Promise(r=>server.close(r));}
});
