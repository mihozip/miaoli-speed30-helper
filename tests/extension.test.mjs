import test from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {createServer} from 'node:http';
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
      if (url.includes('/SPEED30/Home/Index')) {
        return route.fulfill({
          contentType: 'text/html; charset=utf-8',
          body: `<!doctype html><html lang="zh-Hant"><body>
            <form id="HomeIndex"><a id="WaitForSendToArchiveDetail" href="#">待歸檔</a></form>
          </body></html>`
        });
      }
      if (url.includes('/SPEED30/ListAutoArchive')) {
        return route.fulfill({
          contentType: 'text/html; charset=utf-8',
          body: `<!doctype html><html lang="zh-Hant"><body>
            <main data-speed-funcid="ToDoCaseHandling">
              <div id="ToDoGrid" class="k-grid">
                <div class="k-grid-header"><table><thead><tr>
                  <th>文</th><th>密</th><th>決</th><th>動作</th>
                  <th data-field="DocNumber">公文文號</th>
                  <th data-field="SubjectDisplay">主旨</th>
                  <th data-field="Status">辦理狀態</th>
                </tr></thead></table></div>
                <div class="k-grid-content"><table><tbody>
                  <tr data-doc="1150012360">
                    <td>函</td><td></td><td>註記完成</td>
                    <td><a data-speed-id="DecisionArchiveNotes" href="#" onclick="window.__wrongNoteClicked=true;return false;">決行歸檔註記</a> <a data-speed-id="SendToArchive" href="#" onclick="window.__openAutoDlg('1150012360','1150012360','0101','01','3年');return false;">送歸檔</a></td>
                    <td>1150012360</td><td>虛構自動歸檔合格案件</td><td>辦理中</td>
                  </tr>
                  <tr data-doc="1150012361">
                    <td>函</td><td><span class="gi-permission-secret"></span></td><td>決</td>
                    <td><a data-speed-id="SendToArchive" href="#" onclick="window.__secretAutoOpened=true;return false;">送歸檔</a></td>
                    <td>1150012361</td><td>虛構自動歸檔密件</td><td>辦理中</td>
                  </tr>
                  <tr data-doc="1150012362">
                    <td>函</td><td></td><td>註記完成</td>
                    <td><a data-speed-id="SendToArchive" href="#" onclick="window.__openAutoDlg('1150012362','1150099999','0101','01','3年');return false;">送歸檔</a></td>
                    <td>1150012362</td><td>虛構彈窗文號不符案件</td><td>辦理中</td>
                  </tr>
                  <tr data-doc="1150012363">
                    <td>函</td><td></td><td>註記完成</td>
                    <td><a data-speed-id="SendToArchive" href="#" onclick="window.__openAutoDlg('1150012363','1150012363','','01','3年');return false;">送歸檔</a></td>
                    <td>1150012363</td><td>虛構彈窗缺分類號案件</td><td>辦理中</td>
                  </tr>
                  <tr data-doc="1150012364">
                    <td>函</td><td></td><td>註記完成</td>
                    <td><a data-speed-id="SendToArchive" href="#" onclick="window.__openAutoDlg('1150012364','','0101','01','3年');return false;">送歸檔</a></td>
                    <td>1150012364</td><td>虛構彈窗讀不到文號案件</td><td>辦理中</td>
                  </tr>
                  <tr data-doc="1150012365" data-keep="1">
                    <td>函</td><td></td><td>註記完成</td>
                    <td><a data-speed-id="SendToArchive" href="#" onclick="window.__openAutoDlg('1150012365','1150012365','0101','01','3年');return false;">送歸檔</a></td>
                    <td>1150012365</td><td>虛構送出後未移出案件</td><td>辦理中</td>
                  </tr>
                  <tr data-doc="1150012366">
                    <td>函</td><td></td><td>註記完成</td>
                    <td><a data-speed-id="SendToArchive" href="#" onclick="window.__openAutoDlg('1150012366','1150012366','0101','01','3年');return false;">送歸檔</a></td>
                    <td>1150012366</td><td>虛構後續不應送出案件</td><td>辦理中</td>
                  </tr>
                </tbody></table></div>
              </div>
            </main>
            <input type="hidden" data-speed-id="RequiredClassificationNumber" value="True">
            <input type="hidden" data-speed-id="RequiredFolderNumber" value="True">
            <div class="k-window" id="autoWin" hidden>
              <form id="SendToArchiveDialog">
                <input id="DocNumber" value="">
                <input id="ClassificationNumberIdentity" value="">
                <input id="FolderNumber" value="">
                <input id="RetentionPeriod" value="">
                <div class="field-validation-error" hidden></div>
                <a data-speed-control="SendToArchive" href="#" onclick="window.__autoSaved.push(document.getElementById('DocNumber').value);const tr=document.querySelector('tr[data-doc=&quot;'+window.__currentAutoRow+'&quot;]');if(tr&&!tr.dataset.keep)tr.remove();document.getElementById('autoWin').hidden=true;return false;">確認送歸檔</a>
              </form>
            </div>
            <script>
              window.__autoSaved = [];
              window.__wrongNoteClicked = false;
              window.__openAutoDlg = (rowNo, dlgNo, cls, folder, ret) => {
                window.__currentAutoRow = rowNo;
                document.getElementById('DocNumber').value = dlgNo;
                document.getElementById('ClassificationNumberIdentity').value = cls;
                document.getElementById('FolderNumber').value = folder;
                document.getElementById('RetentionPeriod').value = ret;
                document.getElementById('autoWin').hidden = false;
              };
            </script>
          </body></html>`
        });
      }
      if (url.includes('/SPEED30/ListToolbarArchive')) {
        return route.fulfill({
          contentType: 'text/html; charset=utf-8',
          body: `<!doctype html><html lang="zh-Hant"><body>
            <main data-speed-funcid="ToDoCaseHandling">
              <div class="toolbar">
                <a id="topNoteBtn" data-speed-id="DecisionArchiveNotes" href="#" onclick="window.__wrongNoteClicked=true;return false;">決行歸檔註記</a>
                <a id="topArchiveBtn" data-speed-id="SendToArchive" class="k-state-disabled" href="#" onclick="if(this.classList.contains('k-state-disabled'))return false;window.__toolbarArchiveOpened=(window.__toolbarArchiveOpened||0)+1;document.getElementById('mockArchiveDlg').hidden=false;return false;">送歸檔</a>
              </div>
              <div id="ToDoGrid" class="k-grid">
                <div class="k-grid-header"><table><thead><tr>
                  <th>選</th><th>文</th><th>決</th>
                  <th data-field="DocNumber">公文文號</th>
                  <th data-field="SubjectDisplay">主旨</th>
                  <th data-field="Status">狀態</th>
                </tr></thead></table></div>
                <div class="k-grid-content"><table><tbody>
                  <tr>
                    <td><input type="checkbox" onchange="document.getElementById('topArchiveBtn').classList.toggle('k-state-disabled', !this.checked);window.__selectedDoc=this.checked?'1150012350':'';"></td>
                    <td>函</td><td>決行歸檔註記完成</td>
                    <td>1150012350</td>
                    <td>虛構工具列單選送歸檔案件</td>
                    <td>辦理中</td>
                  </tr>
                  <tr>
                    <td><input type="checkbox" onchange="window.__selectedOther=this.checked;"></td>
                    <td>函</td><td>尚未註記</td>
                    <td>1150012351</td>
                    <td>虛構未完成註記案件</td>
                    <td>辦理中</td>
                  </tr>
                </tbody></table></div>
              </div>
            </main>
            <div id="mockArchiveDlg" hidden><button type="button" id="mockFinalArchiveSave" onclick="window.__finalArchiveSaved=true">確定送出</button></div>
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
                  <th>文</th><th>速</th><th>密</th><th>決</th><th>動作</th>
                  <th data-field="DocNumber">公文文號</th>
                  <th data-field="SubjectDisplay">主旨</th>
                  <th>承辦單位</th>
                  <th data-field="SourceDepartment">來文單位</th>
                  <th data-field="Deadline">限辦日期</th>
                  <th data-field="Status">辦理狀態</th>
                </tr></thead></table></div>
                <div class="k-grid-content"><table><tbody>
                  <tr>
                    <td>函</td><td>速</td><td></td><td>115/12/30</td>
                    <td><a data-speed-id="DecisionArchiveNotes" href="#" onclick="window.__wrongNoteClicked=true;return false;">決行歸檔註記</a> <a data-speed-id="SendToArchive" href="#" onclick="window.__archiveOpened=(window.__archiveOpened||0)+1;document.getElementById('mockArchiveDlg').hidden=false;return false;">送歸檔</a></td>
                    <td><a data-speed-id="docNumber" href="${site}SUPERDESK/SUPERDESK/Editor/Rich">1150012345 (線)</a></td>
                    <td>虛構資訊安全研習通知</td>
                    <td>模擬總務處</td>
                    <td>虛構縣府教育處</td>
                    <td>115/12/30</td>
                    <td>辦理中</td>
                  </tr>
                  <tr>
                    <td><span class="gi-doc-receipt"></span></td>
                    <td><span class="gi-urgency-most"></span></td>
                    <td><span class="gi-permission-secret"></span></td>
                    <td>決</td><td></td>
                    <td><span class="gi-combine"></span>1150012346 (線)</td>
                    <td>虛構密件不可擷取</td>
                    <td>模擬人事室</td>
                    <td>虛構人事處</td>
                    <td>115/12/31</td>
                    <td>辦理中</td>
                  </tr>
                  <tr>
                    <td>函</td><td></td><td></td><td><a data-speed-id="DecisionArchiveNotes" href="#" title="決行歸檔註記"></a></td><td></td>
                    <td>1150012348 (線)</td>
                    <td>虛構純圖示尚未註記案件</td>
                    <td>模擬教務處</td>
                    <td>虛構縣府教育處</td>
                    <td>115/12/31</td>
                    <td>辦理中</td>
                  </tr>
                  <tr>
                    <td>函</td><td></td><td></td><td>決行歸檔註記完成</td><td><a data-speed-id="SendToArchive" href="#" onclick="window.__archiveOpened=(window.__archiveOpened||0)+1;document.getElementById('mockArchiveDlg').hidden=false;return false;">送歸檔</a></td>
                    <td>1150012347 (線)</td>
                    <td>虛構待辦區註記完成可送歸檔</td>
                    <td>模擬學務處</td>
                    <td>虛構縣府教育處</td>
                    <td></td>
                    <td>辦理中</td>
                  </tr>
                </tbody></table></div>
              </div>
            </main>
            <div id="mockArchiveDlg" hidden><button type="button" id="mockFinalArchiveSave" onclick="window.__finalArchiveSaved=true">確定送出</button></div>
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
    assert.equal(await page.locator('.speed30-due-badge').count(), 3);
    assert.equal(await page.locator('.speed30-row-secret').count(), 1);
    assert.equal(await page.locator('.speed30-archive-badge').count(), 3);
    const parsedDocs = await worker.evaluate(() => chrome.storage.session.get('speed30CurrentDocuments'));
    const secretDoc = parsedDocs.speed30CurrentDocuments.items.find(x => x.number === '1150012346');
    assert.equal(secretDoc.restricted, true);
    assert.equal(secretDoc.merged, true);
    assert.equal(secretDoc.category, '收文');
    assert.equal(secretDoc.speed, '最速件');
    const readyArchiveDoc = parsedDocs.speed30CurrentDocuments.items.find(x => x.number === '1150012345');
    assert.equal(readyArchiveDoc.archiveReady, false);
    assert.equal(readyArchiveDoc.hasArchiveLink, true);
    const todoAnnotatedDoc = parsedDocs.speed30CurrentDocuments.items.find(x => x.number === '1150012347');
    assert.equal(todoAnnotatedDoc.archiveReady, true);
    assert.equal(todoAnnotatedDoc.status, '辦理中');
    assert.equal(await page.locator('.speed30-archive-badge.pending-note').count(), 2);
    const iconOnlyDoc = parsedDocs.speed30CurrentDocuments.items.find(x => x.number === '1150012348');
    assert.equal(iconOnlyDoc.archiveReady, false);
    assert.equal(iconOnlyDoc.decision, null);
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
    assert.equal(await modal.locator('#mAutoArchiveDetails').evaluate(el => el.open), false);
    assert.equal(await modal.locator('#mAutoArchiveEnabled').isChecked(), false);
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
    const archiveFrame = page.frameLocator('#speed30-settings-modal #archiveFrame');
    await archiveFrame.locator('#openNext').waitFor({ timeout: 3000 });
    // 驗證待歸檔核對頁顯示風險提醒、包含「辦理中但決行歸檔註記完成」案件、排除純圖示未註記案件，且「開啟下一筆安全待歸檔」自動跳過密件併案、只開啟歸檔視窗不按下最終確定鍵
    await archiveFrame.locator('#list .doc').first().waitFor({ timeout: 3000 });
    const archiveListText = await archiveFrame.locator('#list').textContent();
    assert.match(archiveListText, /虛構待辦區註記完成可送歸檔/);
    assert.doesNotMatch(archiveListText, /虛構純圖示尚未註記案件/);
    assert.match(archiveListText, /密件／限閱/);
    assert.match(archiveListText, /併案公文/);
    await archiveFrame.locator('#openNext').click();
    await modal.waitFor({ state: 'detached', timeout: 3000 });
    assert.equal(await page.evaluate(() => window.__archiveOpened), 1);
    assert.equal(await page.evaluate(() => !!window.__wrongNoteClicked), false);
    assert.equal(await page.evaluate(() => !!window.__finalArchiveSaved), false);
    assert.equal(await page.locator('#mockArchiveDlg').isVisible(), true);
    assert.equal(context.pages().length, pagesBefore);

    // 1b. 驗證清單上方工具列 a[data-speed-id="DecisionArchiveNotes"]（勾選單列解除 disabled 後只開啟視窗、絕不觸發最終確定鍵）
    await page.goto(site + 'ListToolbarArchive');
    await inlineBar.waitFor({ timeout: 5000 });
    assert.equal(await page.locator('.speed30-archive-badge').count(), 1);
    const toolbarDocs = await worker.evaluate(() => chrome.storage.session.get('speed30CurrentDocuments'));
    const tbDoc = toolbarDocs.speed30CurrentDocuments.items.find(x => x.number === '1150012350');
    assert.equal(tbDoc.archiveReady, true);
    assert.equal(tbDoc.hasArchiveLink, true);
    const tbPending = toolbarDocs.speed30CurrentDocuments.items.find(x => x.number === '1150012351');
    assert.equal(tbPending.archiveReady, false);
    await inlineBar.locator('[data-cmd="modal:archive"]').click();
    await modal.waitFor({ timeout: 3000 });
    const archiveFrameTb = page.frameLocator('#speed30-settings-modal #archiveFrame');
    await archiveFrameTb.locator('#list .doc').first().waitFor({ timeout: 3000 });
    assert.match(await archiveFrameTb.locator('#list').textContent(), /虛構工具列單選送歸檔案件/);
    assert.doesNotMatch(await archiveFrameTb.locator('#list').textContent(), /虛構未完成註記案件/);
    await archiveFrameTb.locator('#openNext').click();
    await modal.waitFor({ state: 'detached', timeout: 3000 });
    assert.equal(await page.evaluate(() => window.__selectedDoc), '1150012350');
    assert.equal(await page.evaluate(() => window.__toolbarArchiveOpened), 1);
    assert.equal(await page.evaluate(() => !!window.__wrongNoteClicked), false);
    assert.equal(await page.evaluate(() => !!window.__finalArchiveSaved), false);
    assert.equal(await page.locator('#mockArchiveDlg').isVisible(), true);

    // 1c. 驗證選配「輔助自動歸檔」：預設關閉不可執行 → 啟用後仍必先跳出風險警訊與同意勾選 → Esc 取消零送出 → 合格送出移除 → 密件跳過 → 文號不符／缺分類號立即中止交人工
    await page.goto(site + 'ListAutoArchive');
    await inlineBar.waitFor({ timeout: 5000 });
    await inlineBar.locator('[data-cmd="modal:archive"]').click();
    await modal.waitFor({ timeout: 3000 });
    const autoFrame = page.frameLocator('#speed30-settings-modal #archiveFrame');
    await autoFrame.locator('#list .doc').first().waitFor({ timeout: 3000 });
    assert.match(await autoFrame.locator('#autoArchiveBtn').textContent(), /預設關閉/);
    await autoFrame.locator('#autoArchiveBtn').click();
    assert.equal(await autoFrame.locator('#riskModal').isVisible(), false);
    assert.match(await autoFrame.locator('#summary').textContent(), /預設關閉/);
    // 即使從背景強行呼叫也必須被預設關閉擋下
    const blockedByDefault = await autoFrame.locator('body').evaluate(() =>
      chrome.runtime.sendMessage({
        type: 'EXECUTE_AUTO_ARCHIVE_ITEM',
        riskConfirmed: true,
        item: { id: '1150012360', number: '1150012360', subject: '虛構自動歸檔合格案件', category: '函', archiveReady: true }
      })
    );
    assert.equal(blockedByDefault.status, 'aborted');
    assert.match(blockedByDefault.reason, /尚未在個人設定中啟用/);
    // 驗證原站本身不可冒充 archive 頁面呼叫自動歸檔
    const blockedOrigin = await page.evaluate(() =>
      chrome.runtime?.sendMessage?.({ type: 'EXECUTE_AUTO_ARCHIVE_ITEM', riskConfirmed: true, item: { id: '1150012360' } })
    ).catch(() => ({ ok: false }));
    assert.notEqual(blockedOrigin?.status, 'submitted');

    // 主動至「個人設定」開啟輔助自動歸檔
    await modal.locator('.tab[data-tab="general"]').click();
    await modal.locator('#mAutoArchiveDetails > summary').click();
    await modal.locator('#mAutoArchiveEnabled').check();
    await modal.locator('#mSaveAutoArchive').click();
    assert.match(await modal.locator('#mAutoArchiveStatus').textContent(), /設定已儲存並即時套用/);

    // 回到待歸檔核對頁：驗證風險警訊強制勾選、Esc 取消零送出（且保留外層視窗）
    await modal.locator('.tab[data-tab="archive"]').click();
    await autoFrame.locator('#autoArchiveBtn').click();
    await autoFrame.locator('#riskModal').waitFor({ state: 'visible', timeout: 3000 });
    assert.equal(await autoFrame.locator('#riskConfirmGo').isDisabled(), true);
    assert.match(await autoFrame.locator('#riskLines').textContent(), /誤歸檔/);
    assert.match(await autoFrame.locator('#riskSkippedList').textContent(), /密件/);
    await autoFrame.locator('#riskAck').focus();
    await page.keyboard.press('Escape');
    await autoFrame.locator('#riskModal').waitFor({ state: 'hidden', timeout: 3000 });
    assert.equal(await modal.isVisible(), true);
    assert.deepEqual(await page.evaluate(() => window.__autoSaved), []);

    // (a) 勾選合格案件 1150012360 與密件 1150012361：驗證同意核取方塊已歸零、送出僅 1150012360 且確認移出清單、密件完全未被開啟
    await autoFrame.locator('#list .doc', { hasText: '1150012360' }).locator('input[type="checkbox"]').check();
    await autoFrame.locator('#list .doc', { hasText: '1150012361' }).locator('input[type="checkbox"]').check();
    await autoFrame.locator('#autoArchiveBtn').click();
    await autoFrame.locator('#riskModal').waitFor({ state: 'visible', timeout: 3000 });
    assert.equal(await autoFrame.locator('#riskAck').isChecked(), false);
    assert.equal(await autoFrame.locator('#riskConfirmGo').isDisabled(), true);
    await autoFrame.locator('#riskAck').check();
    await autoFrame.locator('#riskConfirmGo').click();
    await autoFrame.locator('#batchResult').waitFor({ state: 'visible', timeout: 5000 });
    assert.match(await autoFrame.locator('#batchResult').textContent(), /已點擊送出 1 筆（其中 1 筆已確認自清單移出）/);
    assert.match(await autoFrame.locator('#batchResult').textContent(), /跳過交人工 1 筆/);
    assert.deepEqual(await page.evaluate(() => window.__autoSaved), ['1150012360']);
    assert.equal(await page.evaluate(() => !!window.__wrongNoteClicked), false);
    assert.equal(await page.evaluate(() => !!window.__secretAutoOpened), false);

    // (b) 執行彈窗文號不符案件 1150012362：驗證立即中止且未按下送出鍵
    await autoFrame.locator('#clear').click();
    await autoFrame.locator('#list .doc', { hasText: '1150012362' }).locator('input[type="checkbox"]').check();
    await autoFrame.locator('#autoArchiveBtn').click();
    await autoFrame.locator('#riskModal').waitFor({ state: 'visible', timeout: 3000 });
    await autoFrame.locator('#riskAck').check();
    await autoFrame.locator('#riskConfirmGo').click();
    await autoFrame.locator('#batchResult').waitFor({ state: 'visible', timeout: 5000 });
    assert.match(await autoFrame.locator('#batchResult').textContent(), /中止人工接管/);
    assert.match(await autoFrame.locator('#batchResult').textContent(), /不符/);
    assert.deepEqual(await page.evaluate(() => window.__autoSaved), ['1150012360']);
    assert.equal(await page.locator('#autoWin').isVisible(), true);

    // (c) 執行彈窗缺分類號案件 1150012363：驗證立即中止且未按下送出鍵
    await autoFrame.locator('#clear').click();
    await autoFrame.locator('#list .doc', { hasText: '1150012363' }).locator('input[type="checkbox"]').check();
    await autoFrame.locator('#autoArchiveBtn').click();
    await autoFrame.locator('#riskModal').waitFor({ state: 'visible', timeout: 3000 });
    await autoFrame.locator('#riskAck').check();
    await autoFrame.locator('#riskConfirmGo').click();
    await autoFrame.locator('#batchResult').waitFor({ state: 'visible', timeout: 5000 });
    assert.match(await autoFrame.locator('#batchResult').textContent(), /分類號/);
    assert.deepEqual(await page.evaluate(() => window.__autoSaved), ['1150012360']);

    // (d) 執行彈窗讀不到文號案件 1150012364：驗證立即中止且未按下送出鍵
    await autoFrame.locator('#clear').click();
    await autoFrame.locator('#list .doc', { hasText: '1150012364' }).locator('input[type="checkbox"]').check();
    await autoFrame.locator('#autoArchiveBtn').click();
    await autoFrame.locator('#riskModal').waitFor({ state: 'visible', timeout: 3000 });
    await autoFrame.locator('#riskAck').check();
    await autoFrame.locator('#riskConfirmGo').click();
    await autoFrame.locator('#batchResult').waitFor({ state: 'visible', timeout: 5000 });
    assert.match(await autoFrame.locator('#batchResult').textContent(), /讀不到文號/);
    assert.deepEqual(await page.evaluate(() => window.__autoSaved), ['1150012360']);

    // (e) 送出後清單仍保留 1150012365（未確認移出）：必須立刻暫停，絕不接著送出 1150012366
    await autoFrame.locator('#clear').click();
    await autoFrame.locator('#list .doc', { hasText: '1150012365' }).locator('input[type="checkbox"]').check();
    await autoFrame.locator('#list .doc', { hasText: '1150012366' }).locator('input[type="checkbox"]').check();
    await autoFrame.locator('#autoArchiveBtn').click();
    await autoFrame.locator('#riskModal').waitFor({ state: 'visible', timeout: 3000 });
    await autoFrame.locator('#riskAck').check();
    await autoFrame.locator('#riskConfirmGo').click();
    await autoFrame.locator('#batchResult').waitFor({ state: 'visible', timeout: 8000 });
    const unverifiedText = await autoFrame.locator('#batchResult').textContent();
    assert.match(unverifiedText, /暫停人工接管/);
    assert.match(unverifiedText, /仍顯示於待辦清單/);
    assert.deepEqual(await page.evaluate(() => window.__autoSaved), ['1150012360', '1150012365']);
    await modal.locator('#closeModal').click();
    await modal.waitFor({ state: 'detached', timeout: 3000 });
    // 測完把 autoArchiveEnabled 切回預設關閉（保持後續 Editor 測試乾淨）
    await worker.evaluate(async () => {
      const o = await chrome.storage.local.get('speed30Settings');
      await chrome.storage.local.set({ speed30Settings: { ...(o.speed30Settings || {}), autoArchiveEnabled: false } });
    });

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

    // 測試本機 Ollama 創簽稿（公文本文・試用）：與簽核意見欄嚴格分流，獨立彈窗、去識別化、分段複製，且絕不寫入簽核意見欄
    const receivedOllamaBodies = [];
    const mockOllama = createServer(async (req, res) => {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const body = Buffer.concat(chunks).toString('utf8');
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      if (req.method === 'OPTIONS') return res.writeHead(204).end();
      receivedOllamaBodies.push(body);
      if (req.url === '/api/chat') {
        return res.end(JSON.stringify({
          message: {
            content: '主旨：擬辦理本校虛構數位教學研習，簽請核示。\n說明：\n一、依年度計畫辦理。\n二、預計辦理 2 小時。\n擬辦：如奉核可，擬依說明辦理。'
          }
        }));
      }
      res.writeHead(404).end('{}');
    });
    await new Promise(r => mockOllama.listen(0, '127.0.0.1', r));
    const ollamaEndpoint = `http://127.0.0.1:${mockOllama.address().port}`;
    try {
      await worker.evaluate(async endpoint => {
        const o = await chrome.storage.local.get('speed30Settings');
        await chrome.storage.local.set({
          speed30Settings: { ...(o.speed30Settings || {}), aiEnabled: true, aiProtocol: 'ollama', aiEndpoint: endpoint, aiModel: 'gemma3:4b' }
        });
      }, ollamaEndpoint);
      await page.reload();
      await inlineBar.waitFor({ timeout: 5000 });
      // (a) 確認右欄簽核意見 AI 下拉不再混入創簽稿本文任務
      await inlineBar.locator('[data-cmd="ai"]').click();
      const opinionTaskOptions = await inlineBar.locator('#subPanel select').first().locator('option').evaluateAll(opts => opts.map(o => o.value));
      assert.equal(opinionTaskOptions.includes('composeMemo'), false);
      assert.equal(opinionTaskOptions.includes('composeLetter'), false);
      // (b) 開啟獨立「AI 創簽稿(試用)」視窗（唯讀收文無可編輯本文區時，「帶入公文本文」必須停用且簽核意見欄保持空白）
      await inlineBar.locator('[data-cmd="compose-doc"]').click();
      const composeModal = page.locator('#speed30-compose-modal');
      await composeModal.locator('#cBrief').waitFor({ state: 'visible', timeout: 3000 });
      // 驗證尚未產出草稿前結果區確實隱藏（不得被 display:flex 蓋過 hidden）
      assert.equal(await composeModal.locator('#cResult').isVisible(), false);
      await composeModal.locator('#cBrief').fill('擬辦理教師研習，聯絡人：王小明，手機 0912345678');
      const previewVal = await composeModal.locator('#cPreview').inputValue();
      assert(!previewVal.includes('0912345678'));
      assert(!previewVal.includes('王小明'));
      assert.match(previewVal, /\[手機號碼\]/);
      await composeModal.locator('#cRun').click();
      await composeModal.locator('button', { hasText: '複製「主旨」' }).waitFor({ timeout: 4000 });
      assert.equal(await composeModal.locator('button', { hasText: '複製「說明」' }).isVisible(), true);
      assert.equal(await composeModal.locator('button', { hasText: '複製「擬辦」' }).isVisible(), true);
      assert.equal(await composeModal.locator('#cCopyAll').isVisible(), true);
      assert.equal(await composeModal.locator('#cFillBody').isDisabled(), true);
      assert.match(await composeModal.locator('#cBodyTargetHint').textContent(), /已排除右欄簽核意見欄/);
      assert.equal(await page.locator('#flow-opinion-input').evaluate(el => el.textContent.trim()), '');
      assert.equal(receivedOllamaBodies.length, 1);
      assert(!receivedOllamaBodies[0].includes('0912345678'));
      assert.match(receivedOllamaBodies[0], /創簽稿試用草稿/);
      // (c) 當頁面存在可編輯「公文本文」區時，僅寫入公文本文區（含一鍵復原），簽核意見欄仍維持完全空白
      await page.evaluate(() => {
        const ce = document.querySelector('.ContentEditor');
        window.__origCeHtml = ce.innerHTML;
        ce.setAttribute('contenteditable', 'true');
        ce.textContent = '';
      });
      await composeModal.locator('#cRun').click();
      await composeModal.locator('#cFillBody').waitFor({ state: 'visible', timeout: 4000 });
      assert.equal(await composeModal.locator('#cFillBody').isDisabled(), false);
      await composeModal.locator('#cFillBody').click();
      await composeModal.locator('#cStrip button', { hasText: '確認帶入公文本文' }).click();
      assert.match(await page.locator('.ContentEditor').textContent(), /擬辦理本校虛構數位教學研習/);
      assert.equal(await page.locator('#flow-opinion-input').evaluate(el => el.textContent.trim()), '');
      await composeModal.locator('#cStrip button', { hasText: '復原' }).click();
      assert.equal(await page.locator('.ContentEditor').textContent(), '');
      // 驗證草稿被清空後按「帶入公文本文」會安全拒絕，不會清空原本文
      await page.evaluate(() => { document.querySelector('.ContentEditor').textContent = '既有本文不可清空'; });
      await composeModal.locator('#cOutput').fill('   ');
      await composeModal.locator('#cFillBody').click();
      assert.match(await composeModal.locator('#cStrip').textContent(), /尚無公文本文草稿/);
      assert.equal(await page.locator('.ContentEditor').textContent(), '既有本文不可清空');
      await page.evaluate(() => {
        const ce = document.querySelector('.ContentEditor');
        ce.removeAttribute('contenteditable');
        ce.innerHTML = window.__origCeHtml;
      });
      await page.keyboard.press('Escape');
      await composeModal.waitFor({ state: 'detached', timeout: 3000 });
      // (d) 驗證 DocNet 本文已有內容時明確提醒「無法一鍵復原」
      const jdocBodyHtml = '<div type="div_paragraph">主旨：既有 DocNet 本文內容</div><textarea id="input_elem"></textarea>';
      await page.route(site + 'jdocs2/jdoc.htm', route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: jdocBodyHtml }));
      await page.evaluate(url => {
        const f = document.createElement('iframe');
        f.id = 'mockJdoc';
        f.src = url;
        document.body.append(f);
      }, site + 'jdocs2/jdoc.htm');
      await page.frameLocator('#mockJdoc').locator('#input_elem').waitFor({ timeout: 3000 });
      await inlineBar.locator('[data-cmd="compose-doc"]').click();
      await composeModal.locator('#cBrief').waitFor({ state: 'visible', timeout: 3000 });
      await composeModal.locator('#cBrief').fill('測試 DocNet 既有內容提醒');
      await composeModal.locator('#cRun').click();
      await composeModal.locator('#cFillBody').waitFor({ state: 'visible', timeout: 4000 });
      await composeModal.locator('#cFillBody').click();
      const jdocWarnText = await composeModal.locator('#cStrip').textContent();
      assert.match(jdocWarnText, /已有內容/);
      assert.match(jdocWarnText, /無法一鍵復原/);
      await composeModal.locator('#cStrip button', { hasText: '取消' }).click();
      await page.keyboard.press('Escape');
      await composeModal.waitFor({ state: 'detached', timeout: 3000 });
      await page.evaluate(() => document.getElementById('mockJdoc')?.remove());
    } finally {
      await new Promise(r => mockOllama.close(r));
      await worker.evaluate(async () => {
        const o = await chrome.storage.local.get('speed30Settings');
        await chrome.storage.local.set({ speed30Settings: { ...(o.speed30Settings || {}), aiEnabled: false, aiEndpoint: 'http://127.0.0.1:11434' } });
      });
    }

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

    // 5. 首頁（#HomeIndex）可辨識為已登入狀態（不注入工具條）
    await worker.evaluate(() => chrome.storage.local.remove('speed30CheckLog'));
    await page.goto(site + 'Home/Index');
    await page.locator('#HomeIndex').waitFor();
    await page.waitForTimeout(300);
    assert.equal(await page.locator('#speed30-inline-bar').count(), 0);
    const logObj = await worker.evaluate(() => chrome.storage.local.get('speed30CheckLog'));
    const allEvents = Object.values(logObj.speed30CheckLog || {}).flatMap(d => d.events || []);
    assert(allEvents.some(e => e.source === 'page_visit'));
    await page.close();
  } finally {
    await context.close();
  }
});
