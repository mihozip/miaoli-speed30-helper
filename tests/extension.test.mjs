import test from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {chromium} from 'playwright';

test('未封裝擴充功能實際載入及 Popup／設定頁／Editor 整合', async () => {
  const path = resolve('speed30-helper');
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    args: [`--disable-extensions-except=${path}`, `--load-extension=${path}`]
  });
  try {
    const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker', { timeout: 10000 });
    assert.match(worker.url(), /^chrome-extension:\/\/[^/]+\/background\/service-worker\.js$/);
    const base = worker.url().split('/background/')[0];
    const page = await context.newPage();

    await page.goto(`${base}/popup/index.html`);
    await page.locator('#todoCount').waitFor();
    assert.equal(await page.locator('#todoCount').textContent(), '尚未支援');
    assert.equal(await page.locator('#morning').textContent(), '尚未檢查');
    await page.evaluate(() => chrome.storage.session.set({
      speed30CurrentDocuments: {
        at: Date.now(),
        items: [{ id: 'test-only', subject: '虛構測試案件', agency: null, deadline: null, category: null, status: null, decision: null, number: null }]
      }
    }));
    await page.reload();
    await page.locator('#documents .doc').waitFor();
    assert.match(await page.locator('#stats').textContent(), /尚未支援/);
    assert.equal(await page.locator('#agency').isDisabled(), true);
    assert.equal(await page.locator('#sort').isDisabled(), true);
    await page.locator('#refresh').click();
    assert.match(await page.locator('#probeStatus').textContent(), /找不到目前可讀取/);

    // 驗證 DecisionDate「決存」可正確歸類為待歸檔
    await page.evaluate(() => chrome.storage.session.set({
      speed30CurrentDocuments: {
        at: Date.now(),
        items: [{ id: '1150037095', subject: '虛構決存案件', agency: '虛構教育處', deadline: '115/12/31', category: '函', status: null, decision: '決存', number: '1150037095' }]
      }
    }));
    await page.reload();
    await page.locator('#documents .doc').waitFor();
    assert.match(await page.locator('#stats').textContent(), /待歸檔：1/);

    await page.goto(`${base}/options/index.html`);
    await page.locator('#templateList option').first().waitFor();
    assert.equal(await page.locator('#templateList option').count(), 24);
    await page.locator('#role').selectOption('資訊組長');
    await page.locator('#saveSettings').click();
    const settings = await page.evaluate(() => chrome.storage.local.get('speed30Settings'));
    assert.equal(settings.speed30Settings.role, '資訊組長');

    // 模擬苗栗 SPEED30 Editor（含同源 Memo iframe）
    const site = 'https://od30.miaoli.gov.tw/SPEED30/';
    await page.route(site + '**', route => {
      const url = route.request().url();
      if (url.endsWith('/Memo')) {
        return route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<textarea name="Opinion"></textarea>' });
      }
      if (url.includes('/SUPERDESK/SUPERDESK/Editor/Rich')) {
        return route.fulfill({
          contentType: 'text/html; charset=utf-8',
          body: `<!doctype html><html lang="zh-Hant"><body class="editor-normal">
            <div class="desktop-title">公文文號：1150012345</div>
            <ul class="nav-list"><li class="sg-btn"><a href="#">會辦</a></li></ul>
            <div class="ContentEditor">
              <p>發文機關：虛構縣府教育處</p>
              <p>主旨：虛構資訊安全研習通知</p>
              <p>辦理期限：115/12/31</p>
            </div>
            <div class="doc-item-info"><ul class="doc-sub-list">
              <li class="doc-sub-list-item"><span class="doc-sub-list-content"><span class="doc-sub-list-label">來文附件：</span><a href="/SPEED30/ODManagerFileIO/Download/?fileName=研習簡章.pdf">附件1</a></span></li>
            </ul></div>
            <div id="flow-opinion-input" contenteditable="true"><br></div>
            <div id="unit-opinion-input" contenteditable="true"></div>
          </body></html>`
        });
      }
      return route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<main></main>' });
    });

    await page.goto(site + 'SUPERDESK/SUPERDESK/Editor/?mock=1');
    const host = page.locator('#speed30-helper-host');
    await host.waitFor({ timeout: 5000 });
    await page.evaluate(url => {
      const frame = document.createElement('iframe');
      frame.src = url;
      document.body.append(frame);
    }, site + 'Memo');
    const note = page.frameLocator('iframe').locator('textarea');
    await note.waitFor();
    await host.locator('#toggle').click();
    page.once('dialog', dialog => dialog.accept());
    await host.locator('[data-action="quick"]').click();
    await page.frames()[1].waitForFunction(() => document.querySelector('textarea').value.length > 0, null, { timeout: 3000 });
    assert.equal(await note.inputValue(), '擬閱後存查。');
    assert.equal(await page.frameLocator('iframe').locator('#speed30-helper-host').count(), 0);

    // 測試 SPEED30 新版 Editor：個人/單位雙意見欄、內嵌常用範本、會辦提示、附件整理與轉公告暫存
    await page.goto(site + 'SUPERDESK/SUPERDESK/Editor/Rich');
    await host.waitFor({ timeout: 5000 });
    await host.locator('#toggle').click();
    assert.match(await host.locator('#statusBadge').textContent(), /1150012345/);
    assert.equal(await host.locator('#targetWrap').isVisible(), true);
    assert.equal(await host.locator('#targetSelect option').count(), 2);

    // 開啟內嵌常用範本清單並點選第一筆
    await host.locator('[data-action="templates"]').click();
    const firstTpl = host.locator('#drawer .tpl-btn').first();
    await firstTpl.waitFor();
    page.once('dialog', dialog => dialog.accept());
    await firstTpl.click();
    await page.waitForFunction(() => document.getElementById('flow-opinion-input').textContent.trim().length > 0, null, { timeout: 3000 });
    assert.match(await page.locator('#flow-opinion-input').textContent(), /擬/);

    // 測試快速會辦顯示原站會辦偵測訊息
    await host.locator('[data-action="countersign"]').click();
    assert.match(await host.locator('#drawer').textContent(), /已偵測到原站「會辦」入口按鈕/);

    // 測試轉成公告一次性帶入摘要至轉換頁並立即清除暫存
    const converterPromise = context.waitForEvent('page');
    await host.locator('[data-action="announcement"]').click();
    const converterPage = await converterPromise;
    await converterPage.waitForLoadState('domcontentloaded');
    await converterPage.waitForFunction(() => document.getElementById('title').value.includes('虛構資訊安全研習通知'), null, { timeout: 3000 });
    assert.equal(await converterPage.locator('#agency').inputValue(), '虛構縣府教育處');
    assert.equal(await converterPage.locator('#number').inputValue(), '1150012345');
    const draftAfter = await converterPage.evaluate(() => chrome.storage.session.get('speed30ConverterDraft'));
    assert.equal(draftAfter.speed30ConverterDraft, undefined);
    await converterPage.close();

    // 返回首頁清單路徑應自動移除浮動工具列
    await page.evaluate(url => history.pushState(null, '', url), site + 'Home/');
    await host.waitFor({ state: 'detached', timeout: 3000 });
    await page.close();
  } finally {
    await context.close();
  }
});
