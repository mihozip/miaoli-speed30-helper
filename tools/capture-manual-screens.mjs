import {mkdir, readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {chromium} from 'playwright';

const outDir = resolve('store-assets');
await mkdir(outDir, { recursive: true });

const extPath = resolve('speed30-helper');
const context = await chromium.launchPersistentContext('', {
  channel: 'chromium',
  headless: true,
  viewport: { width: 1280, height: 800 },
  args: [`--disable-extensions-except=${extPath}`, `--load-extension=${extPath}`]
});

try {
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker', { timeout: 10000 });
  const base = worker.url().split('/background/')[0];

  // 1. 擷取「個人設定與簽辦範本」同頁整合視窗截圖（虛構資料）
  const page = await context.newPage();
  const site = 'https://od30.miaoli.gov.tw/SPEED30/';
  await page.route(site + '**', route => route.fulfill({
    contentType: 'text/html; charset=utf-8',
    body: `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><style>
      body{margin:0;font-family:'Microsoft JhengHei',sans-serif;background:#eef3f9;color:#1b2a3a}
      .top{background:#2c4f85;color:#fff;padding:12px 20px;font-weight:700}
      main{max-width:1200px;margin:16px auto;padding:0 16px}
      table{width:100%;border-collapse:collapse;background:#fff}
      th{background:#345995;color:#fff;padding:10px 8px;text-align:left;font-size:13px}
      td{padding:11px 8px;border-bottom:1px solid #e2ebf4;font-size:13.5px}
    </style></head><body>
      <div class="top">SPEED30 線上公文待辦清單（離線虛構範例）</div>
      <main data-speed-funcid="ToDoCaseHandling">
        <div id="ToDoGrid" class="k-grid">
          <div class="k-grid-header"><table><thead><tr>
            <th>文</th><th>速</th><th>密</th><th>決</th>
            <th data-field="DocNumber">公文文號</th><th data-field="SubjectDisplay">主旨</th>
            <th>承辦單位</th><th data-field="SourceDepartment">來文單位</th><th data-field="Deadline">限辦日期</th>
          </tr></thead></table></div>
          <div class="k-grid-content"><table><tbody>
            <tr><td>函</td><td>速</td><td></td><td></td><td>1150012345 (線)</td><td>【虛構】研習實施計畫通知</td><td>教務處</td><td>虛構縣府教育處</td><td>115/12/31</td></tr>
          </tbody></table></div>
        </div>
      </main>
    </body></html>`
  }));
  await page.goto(site + 'List#');
  await page.locator('#speed30-inline-bar [data-cmd="modal:general"]').waitFor({ timeout: 5000 });
  await page.locator('#speed30-inline-bar [data-cmd="modal:general"]').click();
  await page.locator('#speed30-settings-modal').waitFor({ timeout: 4000 });
  await page.locator('#speed30-settings-modal #mRole').selectOption('總務主任');
  await page.waitForTimeout(250);
  await page.screenshot({ path: resolve(outDir, 'manual-settings-1280x800.png') });

  // 2. 擷取 Popup 每日檢查紀錄與版本更新截圖（虛構資料）
  const pop = await context.newPage();
  await pop.setViewportSize({ width: 460, height: 680 });
  await pop.goto(`${base}/popup/index.html`);
  await pop.locator('#todoCount').waitFor();
  await pop.evaluate(() => {
    const now = new Date();
    const key = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    return Promise.all([
      chrome.storage.local.set({
        speed30CheckLog: {
          [key]: {
            events: [
              { at: now.toISOString(), localTime: '08:35', period: 'morning', source: 'page_visit' },
              { at: now.toISOString(), localTime: '13:20', period: 'afternoon', source: 'page_visit' }
            ]
          }
        }
      }),
      chrome.storage.session.set({
        speed30CurrentDocuments: {
          at: Date.now(),
          items: [
            { id: '1', subject: '【虛構】請填報115年度校園防災演練檢核表', agency: '虛構縣府教育處', deadline: '115/12/30', category: '函', status: '辦理中', decision: '', number: '1150012341' },
            { id: '2', subject: '【虛構】校園資訊安全與無障礙網站研習計畫', agency: '虛構縣府教育處', deadline: '115/12/31', category: '函', status: '辦理中', decision: '', number: '1150012345' },
            { id: '3', subject: '【虛構】學生美術比賽得獎名單公告周知', agency: '虛構教育處社教科', deadline: '116/01/02', category: '書函', status: '', decision: '決存', number: '1150012348' }
          ]
        }
      })
    ]);
  });
  await pop.reload();
  await pop.locator('#documents .doc').first().waitFor();
  await pop.waitForTimeout(250);
  await pop.screenshot({ path: resolve(outDir, 'manual-popup-460x680.png'), fullPage: true });

  // 3. 產出瀏覽器「載入未封裝項目」清楚步驟圖解（全繁體中文向量卡片）
  const guide = await context.newPage();
  await guide.setViewportSize({ width: 1120, height: 420 });
  const iconDataUrl = `data:image/png;base64,${(await readFile(resolve('speed30-helper/assets/icon128.png'))).toString('base64')}`;
  await guide.setContent(`<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><style>
    body{margin:0;background:#f4f7fb;font-family:'Microsoft JhengHei','Noto Sans TC',sans-serif;color:#14283b;padding:18px;box-sizing:border-box}
    .win{background:#fff;border:1px solid #cbd5e1;border-radius:10px;overflow:hidden;box-shadow:0 4px 16px rgba(15,35,60,.08)}
    .bar{background:#f1f5f9;padding:10px 16px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #dbe4ef}
    .url{background:#fff;border:1px solid #cbd5e1;border-radius:999px;padding:4px 14px;font-size:13px;color:#334155;font-weight:600}
    .toggle{display:inline-flex;align-items:center;gap:8px;font-size:13px;font-weight:700;color:#1d4ed8;background:#eff6ff;border:2px solid #2563eb;border-radius:999px;padding:4px 12px}
    .pill{width:32px;height:18px;background:#2563eb;border-radius:999px;position:relative;display:inline-block}
    .pill::after{content:'';position:absolute;right:2px;top:2px;width:14px;height:14px;border-radius:50%;background:#fff}
    .actions{padding:12px 16px;border-bottom:1px solid #e2e8f0;display:flex;gap:10px;align-items:center}
    .btn{padding:6px 14px;border-radius:6px;border:1px solid #cbd5e1;background:#fff;font-size:13px;font-weight:700;color:#334155}
    .btn.hi{border:2px solid #dc2626;background:#fef2f2;color:#b91c1c}
    .cards{padding:16px;display:flex;gap:16px;align-items:center}
    .ext{width:460px;border:1px solid #cbd5e1;border-radius:10px;padding:14px;display:flex;gap:14px;align-items:flex-start;background:#fff}
    .ext h3{margin:0;font-size:15px;color:#1e3a6d}
    .ext p{margin:4px 0 10px;font-size:12.5px;color:#475569}
    .ext-foot{display:flex;align-items:center;justify-content:space-between;margin-top:8px}
    .reload{display:inline-flex;align-items:center;gap:4px;padding:4px 10px;border-radius:6px;border:2px solid #16a34a;background:#f0fdf4;color:#15803d;font-weight:800;font-size:13px}
    .tips{flex:1;background:#f8fafc;border:1px dashed #94a3b8;border-radius:8px;padding:14px;font-size:13px;line-height:1.7}
    .badge{display:inline-block;width:20px;height:20px;line-height:20px;text-align:center;border-radius:50%;color:#fff;font-weight:800;font-size:12px;margin-right:6px}
  </style></head><body>
    <div class="win">
      <div class="bar">
        <span class="url">網址列輸入：chrome://extensions/ 或 edge://extensions/</span>
        <span class="toggle"><span class="badge" style="background:#2563eb">1</span>開啟「開發人員模式」<span class="pill"></span></span>
      </div>
      <div class="actions">
        <span class="btn hi"><span class="badge" style="background:#dc2626">2</span>載入未封裝項目（選取 speed30-helper 資料夾）</span>
        <span class="btn">封裝擴充功能</span>
        <span class="btn">更新</span>
      </div>
      <div class="cards">
        <div class="ext">
          <img src="${iconDataUrl}" width="54" height="54" style="border-radius:12px;flex:none">
          <div style="flex:1">
            <h3>SPEED30 公文小助手｜苗栗學校版 <small style="color:#64748b">1.3.0</small></h3>
            <p>苗栗縣學校公文檢查、工作面板與人工確認輔助工具</p>
            <div class="ext-foot">
              <span style="font-size:12px;color:#64748b">詳細資料　移除</span>
              <span class="reload"><span class="badge" style="background:#16a34a">3</span>↻ 重新載入（日後更新點這裡）</span>
            </div>
          </div>
        </div>
        <div class="tips">
          <div><strong>首次安裝：</strong>執行桌面工具 <code>Miaoli-SPEED30-Updater.cmd</code> 後，完成 <strong style="color:#2563eb">步驟 1</strong> 與 <strong style="color:#dc2626">步驟 2</strong>（按 <code>Ctrl+V</code> 貼上已自動複製的資料夾路徑）。</div>
          <div style="margin-top:8px"><strong>日後更新：</strong>雙擊桌面「更新苗栗公文小助手」石虎圖示後，只需按 <strong style="color:#15803d">步驟 3「↻ 重新載入」</strong> 再回公文頁按 <code>F5</code>！</div>
        </div>
      </div>
    </div>
  </body></html>`);
  await guide.screenshot({ path: resolve(outDir, 'manual-install-diagram.png') });
} finally {
  await context.close();
}
console.log('Manual screenshots ready.');
