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
    await page.goto(`${base}/options/index.html`);await page.locator('#templateList option').first().waitFor();
    assert.equal(await page.locator('#templateList option').count(),24);
    await page.locator('#role').selectOption('資訊組長');await page.locator('#saveSettings').click();
    const settings=await page.evaluate(()=>chrome.storage.local.get('speed30Settings'));
    assert.equal(settings.speed30Settings.role,'資訊組長');
    await page.close();
  }finally{await context.close();}
});
