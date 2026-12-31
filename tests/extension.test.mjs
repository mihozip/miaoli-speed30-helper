import test from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {chromium} from 'playwright';

test('未封裝擴充功能實際載入及 v1.1.0 極簡工具列／同頁整合視窗／一鍵範本測試', async () => {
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
    assert.match(await page.locator('#versionLine').textContent(), /v1\.3\.2/);
    assert.equal(await page.locator('#checkUpdate').isVisible(), true);
    assert.equal(await page.locator('#downloadUpdater').isVisible(), true);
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
    assert.match(await page.locator('#versionHeading').textContent(), /v1\.3\.2/);
    assert.equal(await page.locator('#checkUpdate').isVisible(), true);
    assert.equal(await page.locator('#autoUpdateNotice').isChecked(), true);

    // 模擬已偵測到新版本 v9.9.9，驗證清單頁自動出現更新橫幅且可略過
    await page.evaluate(() => chrome.storage.local.set({
      speed30UpdateState: {
        checkedAt: Date.now(),
        latestVersion: '9.9.9',
        hasUpdate: true,
        downloadUrl: 'https://github.com/mihozip/miaoli-speed30-helper/releases/download/v9.9.9/speed30-helper-miaoli-v9.9.9.zip',
        releaseUrl: 'https://github.com/mihozip/miaoli-speed30-helper/releases/tag/v9.9.9',
        notifiedVersion: '9.9.9',
        dismissedVersion: ''
      }
    }));
    assert.equal(await page.locator('#templateList option').count(), 24);
    assert.equal(await page.locator('#aiDetails').evaluate(el => el.open), false);
    await page.locator('#role').selectOption('資訊組長');
    await page.locator('#saveSettings').click();
    const settings = await page.evaluate(() => chrome.storage.local.get('speed30Settings'));
    assert.equal(settings.speed30Settings.role, '資訊組長');
    assert.equal(settings.speed30Settings.aiEnabled, false);
    await page.locator('#aiDetails > summary').click();
    await page.locator('#aiEndpoint').fill('https://api.openai.com/v1');
    await page.locator('#saveSettings').click();
    assert.match(await page.locator('#aiStatus').textContent(), /僅允許本機模型端點/);
    await page.locator('#aiEndpoint').fill('http://127.0.0.1:11434');
    await page.locator('#saveSettings').click();

    // 驗證密件禁止暫存為校網草稿，一般非密件可安全暫存至 session 並清除
    const secretReject = await page.evaluate(() => chrome.runtime.sendMessage({
      type: 'SET_SCHOOLWEB_DRAFT',
      draft: { title: '密件不可暫存', content: '密件內文', restricted: true }
    }));
    assert.equal(secretReject.ok, false);
    assert.match(secretReject.error, /密件/);
    const normalSave = await page.evaluate(() => chrome.runtime.sendMessage({
      type: 'SET_SCHOOLWEB_DRAFT',
      draft: { title: '虛構資訊安全研習通知', content: '請依限報名', range: '內', offDate: '2026-12-31', links: [{ title: '報名頁', url: 'https://example.edu.tw/reg' }] }
    }));
    assert.equal(normalSave.ok, true);
    const savedDraft = await page.evaluate(() => chrome.storage.session.get('speed30SchoolWebDraft'));
    assert.equal(savedDraft.speed30SchoolWebDraft.title, '虛構資訊安全研習通知');
    assert.equal(savedDraft.speed30SchoolWebDraft.range, '內');
    await page.evaluate(() => chrome.runtime.sendMessage({ type: 'CLEAR_SCHOOLWEB_DRAFT' }));

    const site = 'https://od30.miaoli.gov.tw/SPEED30/';
    await page.route(site + '**', route => {
      const url = route.request().url();
      if (url.endsWith('/Memo')) {
        return route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<textarea name="Opinion"></textarea>' });
      }
      if (url.includes('/SUPERDESK/SUPERDESK/Editor/Native')) {
        return route.fulfill({
          contentType: 'text/html; charset=utf-8',
          body: `<!doctype html><html lang="zh-Hant"><body class="editor-normal">
            <div class="header priority-nav">
              <ul class="nav nav-list">
                <li class="sg-btn sg-btn-default"><a data-speed-action="save" href="#">存檔</a></li>
                <li id="nav-btn-close" class="sg-btn sg-btn-default"><a data-speed-action="close" href="#">關閉視窗</a></li>
              </ul>
            </div>
            <div class="left-panel"><div>來文附件 1150001_研習實施計畫.pdf</div></div>
            <div class="center-panel">
              <div class="desktop-title">公文文號：1150012345</div>
              <div class="ContentEditor">
                <p>發文機關：虛構縣府教育處</p>
                <p>主旨：虛構三欄融合測試公文</p>
                <p>辦理期限：115/12/31</p>
              </div>
            </div>
            <div class="aside">
              <div class="right-panel-wrapper">
                <div class="aside-mod-content">
                  <div class="comment-content">
                    <div class="comment-tab-content">
                      <div id="flow-opinion-input" contenteditable="true"><br></div>
                    </div>
                  </div>
                  <div class="quick-row">
                    <div data-speed-action="InsertOpinion0">可</div>
                    <div data-speed-action="InsertOpinion1">如擬</div>
                  </div>
                </div>
                <div class="sign-history-box">
                  <div class="sign-card"><div>擬：擬公告周知本校教職員工並依限填報。</div></div>
                </div>
              </div>
            </div>
          </body></html>`
        });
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
            <div class="comment-list"><div class="comment-item">組長意見：擬公告周知本校教職員工並依限報名。</div></div>
            <div id="flow-opinion-input" contenteditable="true"><br></div>
            <div id="unit-opinion-input" contenteditable="true"></div>
          </body></html>`
        });
      }
      if (url.includes('/SPEED30/List')) {
        return route.fulfill({
          contentType: 'text/html; charset=utf-8',
          body: `<!doctype html><html lang="zh-Hant"><head><style>.k-grid-header th{background:#2a6f4e;color:#fff}</style></head><body>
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
                    <td>函</td><td>速</td><td></td><td>決</td>
                    <td><a data-speed-id="docNumber" href="${site}SUPERDESK/SUPERDESK/Editor/Rich">1150012345 (線)</a></td>
                    <td>虛構資訊安全研習通知</td>
                    <td>模擬總務處</td>
                    <td>虛構縣府教育處</td>
                    <td>115/12/30</td>
                  </tr>
                  <tr>
                    <td>函</td><td>最</td><td>密</td><td></td>
                    <td>1150012346 (線)</td>
                    <td>虛構密件不可擷取</td>
                    <td>模擬人事室</td>
                    <td>虛構人事處</td>
                    <td>115/12/31</td>
                  </tr>
                </tbody></table></div>
              </div>
            </main>
          </body></html>`
        });
      }
      return route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<main></main>' });
    });

    // 1. 清單頁：極簡 3 顆純人話按鈕（無重複清單抽屜、無外露欄位診斷），直接加到期紅橘徽章與密件標記
    await page.goto(site + 'List#');
    const inlineBar = page.locator('#speed30-inline-bar');
    await inlineBar.waitFor({ timeout: 5000 });
    assert.equal(await page.locator('#speed30-helper-host').count(), 0);
    assert.equal(await inlineBar.locator('#bar button').count(), 3);
    assert.equal(await page.locator('.speed30-due-badge').count(), 2);
    assert.equal(await page.locator('.speed30-row-secret').count(), 1);
    // 驗證自動跟隨原站綠色主題（#2a6f4e），而非寫死藍色
    await page.waitForFunction(() => document.getElementById('speed30-inline-bar')?.style.getPropertyValue('--s30-primary') === '#2a6f4e', null, { timeout: 3000 });
    // 驗證自動更新橫幅顯示並可一鍵略過此版
    await inlineBar.locator('#updateBanner').waitFor({ state: 'visible', timeout: 3000 });
    assert.match(await inlineBar.locator('#updateBanner').textContent(), /v9\.9\.9/);
    await inlineBar.locator('#updateBanner button', { hasText: '略過此版' }).click();
    await inlineBar.locator('#updateBanner').waitFor({ state: 'hidden', timeout: 3000 });

    // 驗證唯一同頁整合視窗（設定、簽辦範本、轉公告／ZIP、待歸檔核對）全程不開新分頁，且 AI 與診斷預設皆收合
    const pagesBefore = context.pages().length;
    await inlineBar.locator('[data-cmd="modal:general"]').click();
    const modal = page.locator('#speed30-settings-modal');
    await modal.waitFor({ timeout: 3000 });
    assert.equal(context.pages().length, pagesBefore);
    assert.equal(await modal.locator('#mAiDetails').evaluate(el => el.open), false);
    assert.equal(await modal.locator('#mDiagDetails').evaluate(el => el.open), false);
    assert.match(await modal.locator('#mVersionTitle').textContent(), /v1\.3\.2/);
    assert.equal(await modal.locator('#mCheckUpdate').isVisible(), true);
    assert.equal(await modal.locator('#mDownloadUpdater').isVisible(), true);
    assert.equal(await modal.locator('#mAutoUpdate').isChecked(), true);
    await modal.locator('#mRole').selectOption('總務主任');
    // 驗證手動切換主題顏色立即預覽換色，改回 auto 則恢復自動跟隨原站綠色
    await modal.locator('#mTheme').selectOption('purple');
    assert.equal(await modal.evaluate(el => el.style.getPropertyValue('--s30-primary')), '#63479a');
    await modal.locator('#mTheme').selectOption('auto');
    assert.equal(await modal.evaluate(el => el.style.getPropertyValue('--s30-primary')), '#2a6f4e');
    await modal.locator('#mSaveSettings').click();
    assert.match(await modal.locator('#mAiStatus').textContent(), /設定已儲存並即時套用/);
    // 驗證展開本機 AI 後，測試結果直接顯示在按鈕正下方 #mAiTestStatus（不會躲在捲軸上方）
    await modal.locator('#mAiDetails > summary').click();
    await modal.locator('#mAiEndpoint').fill('https://api.openai.com/v1');
    await modal.locator('#mTestAi').click();
    assert.match(await modal.locator('#mAiTestStatus').textContent(), /僅允許本機模型端點/);
    await modal.locator('#mAiEndpoint').fill('http://127.0.0.1:11434');
    await modal.locator('#mSaveAi').click();
    assert.match(await modal.locator('#mAiTestStatus').textContent(), /設定已儲存並即時套用/);
    await modal.locator('.tab[data-tab="templates"]').click();
    assert.equal(await modal.locator('#tplList option').count(), 24);
    await modal.locator('.tab[data-tab="archive"]').click();
    await modal.locator('#archiveFrame').waitFor({ state: 'visible', timeout: 3000 });
    await page.keyboard.press('Escape');
    await modal.waitFor({ state: 'detached', timeout: 3000 });
    assert.equal(context.pages().length, pagesBefore);

    // 2. 進入 Editor 頁：因角色為總務主任且偵測到前手組長已擬辦，自動切入「核稿／批示」模式（頂部直接顯示「如擬」並可一鍵切回自行擬辦）
    await page.goto(site + 'SUPERDESK/SUPERDESK/Editor/Rich');
    await inlineBar.waitFor({ timeout: 5000 });
    assert.equal(await inlineBar.locator('[data-cmd="ai"]').count(), 0);
    assert.equal(await inlineBar.locator('#targetSelect option').count(), 2);
    const modeToggle = inlineBar.locator('[data-cmd="toggle-review"]');
    await modeToggle.waitFor();
    assert.match(await modeToggle.textContent(), /前手已擬辦・如擬/);
    const firstTplBtn = inlineBar.locator('button[data-tpl-id]').first();
    await firstTplBtn.waitFor();
    assert.match(await firstTplBtn.textContent(), /如擬/);
    await modeToggle.click();
    assert.match(await modeToggle.textContent(), /自行擬辦/);
    await modeToggle.click();
    assert.match(await modeToggle.textContent(), /前手已擬辦・如擬/);
    await firstTplBtn.click();
    await inlineBar.locator('#confirmStrip').waitFor({ state: 'visible', timeout: 3000 });
    await inlineBar.locator('#confirmStrip button', { hasText: '確認填入' }).click();
    await page.waitForFunction(() => document.getElementById('flow-opinion-input').textContent.trim().length > 0, null, { timeout: 3000 });
    // 測試一鍵復原
    await inlineBar.locator('#confirmStrip button', { hasText: '復原' }).click();
    await page.waitForFunction(() => document.getElementById('flow-opinion-input').textContent.trim() === '', null, { timeout: 3000 });

    // 測試會辦輕量展開區
    await inlineBar.locator('[data-cmd="countersign"]').click();
    assert.match(await inlineBar.locator('#subPanel').textContent(), /已偵測到原站「會辦」入口按鈕/);

    // 測試「轉公告／日曆」同頁跳出整合視窗並自動帶入主旨與機關（零開新分頁）
    const pagesBeforeConv = context.pages().length;
    await inlineBar.locator('[data-cmd="announcement"]').click();
    await modal.waitFor({ timeout: 4000 });
    assert.equal(context.pages().length, pagesBeforeConv);
    const convFrame = page.frameLocator('#speed30-settings-modal #converterFrame');
    await convFrame.locator('#title').waitFor({ timeout: 4000 });
    for (let i = 0; i < 30; i++) {
      if (await convFrame.locator('#title').inputValue()) break;
      await page.waitForTimeout(100);
    }
    assert.equal(await convFrame.locator('#title').inputValue(), '虛構資訊安全研習通知');
    assert.equal(await convFrame.locator('#agency').inputValue(), '虛構縣府教育處');
    assert.equal(await convFrame.locator('#swOffDate').inputValue(), '2026-12-31');
    await page.keyboard.press('Escape');
    await modal.waitFor({ state: 'detached', timeout: 3000 });

    // 3. 驗證 Editor 同源 Memo iframe 透過頁內預覽確認條安全填入且子框架不重複掛載
    await page.goto(site + 'SUPERDESK/SUPERDESK/Editor/?mock=1');
    await inlineBar.waitFor({ timeout: 5000 });
    await page.evaluate(url => {
      const frame = document.createElement('iframe');
      frame.src = url;
      document.body.append(frame);
    }, site + 'Memo');
    const note = page.frameLocator('iframe').locator('textarea');
    await note.waitFor();
    await inlineBar.locator('button[data-tpl-id]').first().click();
    await inlineBar.locator('#confirmStrip button', { hasText: '確認填入' }).click();
    await page.frames()[1].waitForFunction(() => document.querySelector('textarea').value.length > 0, null, { timeout: 3000 });
    assert.equal(await page.frameLocator('iframe').locator('#speed30-inline-bar').count(), 0);

    // 3b. 驗證實機同款三欄融合版面：頂部 ul.nav.nav-list 原生接續 3 鍵＋右欄就地融合（中間公文零遮擋）＋右欄自動讀取前手「擬：」意見
    await page.goto(site + 'SUPERDESK/SUPERDESK/Editor/Native');
    await inlineBar.waitFor({ timeout: 5000 });
    assert.equal(await inlineBar.getAttribute('data-dock'), 'aside');
    assert.equal(await page.locator('ul.nav.nav-list li.speed30-nav-item').count(), 3);
    assert.equal(await page.locator('.center-panel #speed30-inline-bar').count(), 0);
    assert.equal(await page.locator('.aside #speed30-inline-bar').count(), 1);
    assert.match(await inlineBar.locator('[data-cmd="toggle-review"]').textContent(), /前手已擬辦・如擬/);
    // 測試點擊頂部原廠風格「轉公告／日曆」按鈕直接開啟同頁視窗並帶入左欄附件
    await page.locator('ul.nav.nav-list li[data-speed30-nav="announcement"] a').click();
    await modal.waitFor({ timeout: 4000 });
    const convFrame2 = page.frameLocator('#speed30-settings-modal #converterFrame');
    await convFrame2.locator('#title').waitFor({ timeout: 4000 });
    for (let i = 0; i < 20; i++) {
      if (await convFrame2.locator('#title').inputValue()) break;
      await page.waitForTimeout(100);
    }
    assert.equal(await convFrame2.locator('#title').inputValue(), '虛構三欄融合測試公文');
    assert.match(await convFrame2.locator('#attachments').inputValue(), /研習實施計畫\.pdf/);
    await page.keyboard.press('Escape');
    await modal.waitFor({ state: 'detached', timeout: 3000 });

    // 4. 離開至無公文特徵頁面時自動移除內嵌工具條與頂部原廠風格按鈕
    await page.evaluate(url => {
      document.querySelectorAll('iframe').forEach(f => f.remove());
      history.pushState(null, '', url);
    }, site + 'Home/');
    await inlineBar.waitFor({ state: 'detached', timeout: 3000 });
    assert.equal(await page.locator('li.speed30-nav-item').count(), 0);
    await page.close();
  } finally {
    await context.close();
  }
});
