import test from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {chromium} from 'playwright';

test('未封裝擴充功能實際載入及清單預擬辦／側邊面板／Editor 整合', async () => {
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
    assert.equal(await page.locator('#aiDetails').evaluate(el => el.open), false);
    await page.locator('#role').selectOption('資訊組長');
    await page.locator('#saveSettings').click();
    const settings = await page.evaluate(() => chrome.storage.local.get('speed30Settings'));
    assert.equal(settings.speed30Settings.role, '資訊組長');
    assert.equal(settings.speed30Settings.aiEnabled, false);
    // 展開進階 AI 區塊後驗證外部雲端 AI 端點會被直接阻擋
    await page.locator('#aiDetails > summary').click();
    assert.equal(await page.locator('#aiEnabled').isChecked(), false);
    await page.locator('#aiEndpoint').fill('https://api.openai.com/v1');
    await page.locator('#saveSettings').click();
    assert.match(await page.locator('#aiStatus').textContent(), /僅允許本機模型端點/);
    await page.locator('#aiEndpoint').fill('http://127.0.0.1:11434');
    await page.locator('#saveSettings').click();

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
      if (url.includes('/SPEED30/List')) {
        return route.fulfill({
          contentType: 'text/html; charset=utf-8',
          body: `<!doctype html><html lang="zh-Hant"><body>
            <main data-speed-funcid="ToDoCaseHandling">
              <div id="ToDoGrid" class="k-grid">
                <div class="k-grid-header"><table><thead><tr>
                  <th>文</th><th>速</th><th>密</th><th>決</th>
                  <th data-field="DocNumber">公文文號</th>
                  <th data-field="SubjectDisplay">主旨</th>
                  <th>承辦單位</th>
                  <th data-field="SourceDepartment">來文單位</th>
                  <th data-field="Deadline">限辦日期</th>
                </tr></thead></table></div>
                <div class="k-grid-content"><table><tbody>
                  <tr>
                    <td>函</td><td>速</td><td></td><td></td>
                    <td><a data-speed-id="docNumber" href="${site}SUPERDESK/SUPERDESK/Editor/Rich">1150012345 (線)</a></td>
                    <td><a class="page-slide-click" href="#" onclick="document.getElementById('slideDetail').hidden=false;return false;">虛構資訊安全研習通知</a></td>
                    <td>模擬總務處</td>
                    <td>虛構縣府教育處</td>
                    <td>115/12/31</td>
                  </tr>
                  <tr>
                    <td>函</td><td>最</td><td>密</td><td></td>
                    <td>1150012346 (線)</td>
                    <td>虛構密件不可擷取</td>
                    <td>模擬人事室</td>
                    <td>虛構人事處</td>
                    <td>115/12/30</td>
                  </tr>
                </tbody></table></div>
              </div>
              <section id="slideDetail" class="page-slide" hidden>
                <h2 class="document-subject">虛構資訊安全研習通知</h2>
                <div class="document-body">說明：請資訊組長報名參加虛構資安研習。</div>
              </section>
            </main>
          </body></html>`
        });
      }
      return route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<main></main>' });
    });

    // 1. 測試清單頁內嵌原生風工具條 + 列快捷按鈕：預設收合、點擊列上「預擬辦」直達該案 → 讀明細 → 帶入 Editor
    await page.goto(site + 'List#');
    const host = page.locator('#speed30-helper-host');
    const inlineBar = page.locator('#speed30-inline-bar');
    await inlineBar.waitFor({ timeout: 5000 });
    await host.waitFor({ timeout: 5000 });
    assert.equal(await host.locator('#panel').isHidden(), true);
    assert.equal(await host.locator('#toggle').isHidden(), true);
    // 密件列顯示密件標記而非預擬辦按鈕
    assert.equal(await page.locator('.speed30-row-secret').count(), 1);
    assert.equal(await page.locator('.speed30-row-btn.primary').count(), 1);

    // 測試點擊內嵌工具條「設定與範本」、「公文轉換／ZIP」、「歸檔核對」全部同頁跳出，零開新分頁
    const pagesBefore = context.pages().length;
    await inlineBar.locator('[data-cmd="modal:general"]').click();
    const settingsModal = page.locator('#speed30-settings-modal');
    await settingsModal.waitFor({ timeout: 3000 });
    assert.equal(context.pages().length, pagesBefore);
    assert.equal(await settingsModal.locator('#mAiDetails').evaluate(el => el.open), false);
    await settingsModal.locator('#mRole').selectOption('總務主任');
    await settingsModal.locator('#mSaveSettings').click();
    assert.match(await settingsModal.locator('#mAiStatus').textContent(), /設定已儲存並即時套用/);
    await settingsModal.locator('#mAiDetails > summary').click();
    await settingsModal.locator('#mAiEndpoint').fill('https://api.openai.com/v1');
    await settingsModal.locator('#mSaveSettings').click();
    assert.match(await settingsModal.locator('#mAiStatus').textContent(), /僅允許本機模型端點/);
    await settingsModal.locator('#mAiEndpoint').fill('http://127.0.0.1:11434');
    await settingsModal.locator('#mSaveSettings').click();
    await settingsModal.locator('.tab[data-tab="templates"]').click();
    assert.equal(await settingsModal.locator('#tplList option').count(), 24);
    await settingsModal.locator('.tab[data-tab="archive"]').click();
    await settingsModal.locator('#archiveFrame').waitFor({ state: 'visible', timeout: 3000 });
    assert.match(await settingsModal.locator('#archiveFrame').getAttribute('src'), /archive\/index\.html$/);
    await page.keyboard.press('Escape');
    await settingsModal.waitFor({ state: 'detached', timeout: 3000 });
    assert.equal(context.pages().length, pagesBefore);

    // 清單頁直接點內嵌工具條「公文轉換／ZIP」與「歸檔核對」也皆同頁跳出
    await inlineBar.locator('[data-cmd="modal:converter"]').click();
    await settingsModal.waitFor({ timeout: 3000 });
    assert.match(await settingsModal.locator('#converterFrame').getAttribute('src'), /converter\/index\.html$/);
    assert.equal(context.pages().length, pagesBefore);
    await page.keyboard.press('Escape');
    await settingsModal.waitFor({ state: 'detached', timeout: 3000 });

    // 直接點擊清單列內的「預擬辦」開啟正中央置中雙欄大視窗並鎖定該案
    await page.locator('.speed30-row-btn.primary').first().click();
    assert.equal(await host.locator('#panel').isVisible(), true);
    assert.equal(await host.locator('#shell').getAttribute('data-side'), 'center');
    assert.match(await host.locator('#modeBadge').textContent(), /清單預擬辦/);
    assert.equal(await host.locator('#listItems .doc-card').count(), 2);

    // 測試置中 → 右側 → 左側 → 置中 切換與 Esc 收合，再由內嵌工具條重新展開
    await host.locator('#dockSide').click();
    assert.equal(await host.locator('#shell').getAttribute('data-side'), 'right');
    await host.locator('#dockSide').click();
    assert.equal(await host.locator('#shell').getAttribute('data-side'), 'left');
    await page.keyboard.press('Escape');
    assert.equal(await host.locator('#panel').isHidden(), true);
    await inlineBar.locator('[data-cmd="toggle"]').click();
    await host.locator('#dockSide').click();
    assert.equal(await host.locator('#shell').getAttribute('data-side'), 'center');

    // 點擊「讀原站明細」讀取原站滑出明細內容
    await host.locator('#btnPreviewOriginal').click();
    await page.waitForTimeout(550);
    assert.match(await host.locator('#selectedContent').textContent(), /虛構資安研習/);

    // 填寫預擬辦草稿並點擊「開啟公文並帶入草稿」跳轉至 Editor
    await host.locator('#listDraftInput').fill('擬派員參加研習並於會後陳報。');
    await Promise.all([
      page.waitForURL(/\/SUPERDESK\/SUPERDESK\/Editor\/Rich/),
      host.locator('#btnOpenWithDraft').click()
    ]);

    // 2. 進入 Editor 後透過頂部內嵌工具條展開抽屜：AI 未啟用時隱藏 AI 按鈕，自動看到「清單預擬辦草稿」並一鍵確認填入
    await inlineBar.waitFor({ timeout: 5000 });
    assert.equal(await inlineBar.locator('[data-cmd="action:ai"]').isHidden(), true);
    await inlineBar.locator('[data-cmd="toggle"]').click();
    assert.equal(await host.locator('[data-action="ai"]').isHidden(), true);
    await host.locator('#pendingBanner').waitFor({ state: 'visible', timeout: 3000 });
    assert.match(await host.locator('#pendingBanner').textContent(), /1150012345/);
    assert.match(await host.locator('#pendingBanner').textContent(), /擬派員參加研習/);
    page.once('dialog', dialog => dialog.accept());
    await host.locator('#applyPendingDraft').click();
    await page.waitForFunction(() => document.getElementById('flow-opinion-input').textContent.includes('擬派員參加研習'), null, { timeout: 3000 });
    assert.equal(await host.locator('#pendingBanner').isHidden(), true);

    // 3. 驗證雙意見欄切換、內嵌常用範本、會辦與轉公告暫存
    assert.equal(await host.locator('#targetWrap').isVisible(), true);
    assert.equal(await host.locator('#targetSelect option').count(), 2);
    await host.locator('[data-action="countersign"]').click();
    assert.match(await host.locator('#drawer').textContent(), /已偵測到原站「會辦」入口按鈕/);

    await host.locator('.tab-btn[data-tab="tools"]').click();
    const pagesBeforeConvert = context.pages().length;
    await host.locator('[data-action="announcement"]').click();
    await settingsModal.waitFor({ timeout: 4000 });
    assert.equal(context.pages().length, pagesBeforeConvert);
    const convFrame = page.frameLocator('#speed30-settings-modal #converterFrame');
    await convFrame.locator('#title').waitFor({ timeout: 4000 });
    await page.waitForFunction(() => {
      const f = document.getElementById('speed30-settings-modal')?.shadowRoot?.getElementById('converterFrame');
      return f && f.src.endsWith('converter/index.html');
    });
    assert.equal(await convFrame.locator('#title').inputValue(), '虛構資訊安全研習通知');
    assert.equal(await convFrame.locator('#agency').inputValue(), '虛構縣府教育處');
    await page.keyboard.press('Escape');
    await settingsModal.waitFor({ state: 'detached', timeout: 3000 });
    assert.equal(context.pages().length, pagesBeforeConvert);

    // 4. 驗證 Editor 同源 Memo iframe 填入（透過內嵌工具條直接按「快速擬辦」）且子框架不重複掛載
    await page.goto(site + 'SUPERDESK/SUPERDESK/Editor/?mock=1');
    await inlineBar.waitFor({ timeout: 5000 });
    await page.evaluate(url => {
      const frame = document.createElement('iframe');
      frame.src = url;
      document.body.append(frame);
    }, site + 'Memo');
    const note = page.frameLocator('iframe').locator('textarea');
    await note.waitFor();
    page.once('dialog', dialog => dialog.accept());
    await inlineBar.locator('[data-cmd="action:quick"]').click();
    await page.frames()[1].waitForFunction(() => document.querySelector('textarea').value.length > 0, null, { timeout: 3000 });
    assert.equal(await note.inputValue(), '擬閱後存查。');
    assert.equal(await page.frameLocator('iframe').locator('#speed30-helper-host').count(), 0);
    assert.equal(await page.frameLocator('iframe').locator('#speed30-inline-bar').count(), 0);

    // 5. 移除編輯框架並離開至無公文特徵頁面時自動移除側邊面板與內嵌工具條
    await page.evaluate(url => {
      document.querySelectorAll('iframe').forEach(f => f.remove());
      history.pushState(null, '', url);
    }, site + 'Home/');
    await host.waitFor({ state: 'detached', timeout: 3000 });
    assert.equal(await inlineBar.count(), 0);
    await page.close();
  } finally {
    await context.close();
  }
});
