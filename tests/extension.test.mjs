import test from 'node:test';import assert from 'node:assert/strict';
import {resolve} from 'node:path';import {chromium} from 'playwright';
test('未封裝擴充功能實際載入及 Popup／設定頁',async()=>{
  const path=resolve('speed30-helper');
  const context=await chromium.launchPersistentContext('',{channel:'chromium',headless:true,args:[`--disable-extensions-except=${path}`,`--load-extension=${path}`]});
  try{
    const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker',{timeout:10000});
    assert.match(worker.url(),/^chrome-extension:\/\/[^/]+\/background\/service-worker\.js$/);
    const base=worker.url().split('/background/')[0];
    const page=await context.newPage();
    await page.goto(`${base}/popup/index.html`);await page.locator('#todoCount').waitFor();
    assert.equal(await page.locator('#todoCount').textContent(),'尚未支援');
    assert.equal(await page.locator('#morning').textContent(),'尚未檢查');
    await page.evaluate(()=>chrome.storage.session.set({speed30CurrentDocuments:{at:Date.now(),items:[{id:'test-only',subject:'虛構測試案件',agency:null,deadline:null,category:null,status:null,number:null}]}}));
    await page.reload();await page.locator('#documents .doc').waitFor();
    assert.match(await page.locator('#stats').textContent(),/尚未支援/);
    assert.equal(await page.locator('#agency').isDisabled(),true);
    assert.equal(await page.locator('#sort').isDisabled(),true);
    await page.locator('#refresh').click();
    assert.match(await page.locator('#probeStatus').textContent(),/找不到目前可讀取/);
    await page.goto(`${base}/options/index.html`);await page.locator('#templateList option').first().waitFor();
    assert.equal(await page.locator('#templateList option').count(),24);
    await page.locator('#role').selectOption('資訊組長');await page.locator('#saveSettings').click();
    const settings=await page.evaluate(()=>chrome.storage.local.get('speed30Settings'));
    assert.equal(settings.speed30Settings.role,'資訊組長');
    const site='https://od30.miaoli.gov.tw/SPEED30/';
    await page.route(site+'**',route=>route.fulfill({contentType:'text/html',body:
      route.request().url().endsWith('/Memo')?'<textarea name="Opinion"></textarea>':'<main></main>'}));
    await page.goto(site+'SUPERDESK/SUPERDESK/Editor/?mock=1');
    const host=page.locator('#speed30-helper-host');
    await host.waitFor({timeout:5000});
    await page.evaluate(url=>{
      const frame=document.createElement('iframe');
      frame.src=url;
      document.body.append(frame);
    },site+'Memo');
    const note=page.frameLocator('iframe').locator('textarea');
    await note.waitFor();
    await host.locator('#toggle').click();
    page.once('dialog',dialog=>dialog.accept());
    await host.locator('[data-action="quick"]').click();
    await page.frames()[1].waitForFunction(()=>document.querySelector('textarea').value.length>0,null,{timeout:3000});
    assert.equal(await note.inputValue(),'擬閱後存查。');
    assert.equal(await page.frameLocator('iframe').locator('#speed30-helper-host').count(),0);
    await page.evaluate(url=>history.pushState(null,'',url),site+'Home/');
    await host.waitFor({state:'detached',timeout:3000});
    await page.close();
  }finally{await context.close();}
});
