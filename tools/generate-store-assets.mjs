import {createServer} from 'node:http';
import {mkdir, readFile} from 'node:fs/promises';
import {resolve, extname, sep} from 'node:path';
import {chromium} from 'playwright';

const root = resolve('.');
const outDir = resolve('store-assets');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png' };

await mkdir(outDir, { recursive: true });

const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const full = resolve(root, '.' + pathname);
    if (full !== root && !full.startsWith(root + sep)) { res.writeHead(403).end(); return; }
    const target = extname(full) ? full : resolve(full, 'index.html');
    res.setHeader('Content-Type', types[extname(target)] || 'application/octet-stream');
    res.end(await readFile(target));
  } catch {
    res.writeHead(404).end();
  }
});

await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const baseUrl = `http://127.0.0.1:${port}`;

const browser = await chromium.launch({ headless: true, channel: 'chromium' });
try {
  // 1. 生成含苗栗石虎油桐花圖示之 440x280 小型宣傳圖塊（icon-128.png 與 icon-300.png 由 build-icons.mjs 產出）
  const iconDataUrl = `data:image/png;base64,${(await readFile(resolve('speed30-helper/assets/icon128.png'))).toString('base64')}`;
  const artPage = await browser.newPage({ viewport: { width: 440, height: 280 } });
  await artPage.setContent(`<!doctype html><html><body style="margin:0;width:440px;height:280px;background:linear-gradient(135deg,#1e3a6d 0%,#2c5aa0 60%,#3b82f6 100%);font-family:'Microsoft JhengHei','Noto Sans TC',sans-serif;color:#fff;display:flex;align-items:center;gap:18px;padding:24px;box-sizing:border-box">
    <img src="${iconDataUrl}" width="112" height="112" style="flex:none;border-radius:24px;box-shadow:0 8px 24px rgba(0,0,0,.28)" alt="苗栗石虎公文小助手圖示">
    <div style="display:flex;flex-direction:column;justify-content:center;min-width:0">
      <div style="display:inline-block;align-self:flex-start;background:#f59e0b;color:#14283b;font-weight:800;font-size:12px;padding:3px 10px;border-radius:999px;margin-bottom:8px">苗栗縣各級學校專用｜免費開源</div>
      <div style="font-size:24px;font-weight:800;line-height:1.2">SPEED30 公文小助手</div>
      <div style="font-size:13px;opacity:.93;margin-top:8px;line-height:1.5">到期紅橘標示・一鍵擬辦範本<br>ZIP/ODF 預覽・苗栗校網草稿帶入</div>
      <div style="font-size:11px;opacity:.78;margin-top:10px">苗栗縣永貞國小彭智標開發｜MV3</div>
    </div>
  </body></html>`);
  await artPage.screenshot({ path: resolve(outDir, 'promo-small-440x280.png') });
  await artPage.close();

  // 2. 使用真實未封裝擴充功能在 1280x800 擷取 4 張商店功能截圖（全虛構資料）
  const extPath = resolve('speed30-helper');
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    viewport: { width: 1280, height: 800 },
    args: [`--disable-extensions-except=${extPath}`, `--load-extension=${extPath}`]
  });
  try {
    const page = await context.newPage();
    const site = 'https://od30.miaoli.gov.tw/SPEED30/';
    await page.route(site + '**', route => {
      const url = route.request().url();
      if (url.includes('/SUPERDESK/SUPERDESK/Editor')) {
        return route.fulfill({
          contentType: 'text/html; charset=utf-8',
          body: `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><style>
            body{margin:0;font-family:'Microsoft JhengHei',sans-serif;background:#eef3f9;color:#1b2a3a;height:100vh;display:flex;flex-direction:column}
            .header.priority-nav{background:#fff;border-bottom:1px solid #d5e1ee;padding:8px 16px;display:flex;align-items:center}
            ul.nav.nav-list{list-style:none;margin:0;padding:0;display:flex;gap:8px;align-items:center}
            li.sg-btn.sg-btn-default{border:1px solid #cddceb;border-radius:4px;background:#fff;height:33px;display:inline-flex;align-items:center;padding:0 12px;font-size:13px;font-weight:600;color:#2c4f85}
            li.sg-btn.sg-btn-default a{color:#2c4f85;text-decoration:none}
            .cols{flex:1;display:grid;grid-template-columns:190px 1fr 370px;min-height:0}
            .left{background:#f8fbff;border-right:1px solid #d5e1ee;padding:12px;font-size:12.5px}
            .left .att{background:#e9f1fb;border-radius:4px;padding:6px 8px;margin-top:6px;color:#244476}
            .center{padding:14px 20px;overflow:auto}
            .paper{background:#fff;border:1px solid #d4e2f0;border-radius:6px;padding:20px 24px;box-shadow:0 2px 8px rgba(0,0,0,.04)}
            .desktop-title{font-size:13.5px;font-weight:700;color:#2c4f85;background:#dbeafe;padding:6px 12px;border-radius:4px;text-align:center;margin-bottom:14px}
            .ContentEditor p{margin:8px 0;line-height:1.7;font-size:14px}
            .aside{background:#fff;border-left:1px solid #d5e1ee;padding:12px 14px;display:flex;flex-direction:column;gap:10px}
            .aside-title{font-weight:700;color:#2c4f85;font-size:14px;border-bottom:2px solid #2c4f85;padding-bottom:6px}
            #flow-opinion-input{min-height:115px;border:1px solid #c5d7ea;border-radius:4px;padding:10px;background:#fff;font-size:13.5px;color:#14283b}
            .quick-row{display:flex;gap:5px;margin-top:8px}
            .quick-row div{border:1px solid #d4dce6;background:#f8fafc;border-radius:3px;padding:3px 9px;font-size:12px;color:#475569}
            .send-row{display:flex;justify-content:flex-end;gap:8px;margin-top:10px}
            .send-btn{padding:6px 14px;border-radius:4px;border:1px solid #cbd5e1;background:#fff;font-size:12.5px}
            .send-btn.blue{background:#0ea5e9;border-color:#0ea5e9;color:#fff;font-weight:700}
            .history{border-top:1px solid #e2e8f0;padding-top:10px;font-size:12.5px;color:#334155}
            .history .item{background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:8px 10px;margin-top:6px;line-height:1.5}
          </style></head><body class="editor-normal">
            <div class="header priority-nav">
              <ul class="nav nav-list">
                <li class="sg-btn sg-btn-default"><a data-speed-action="save" href="#">存檔</a></li>
                <li class="sg-btn sg-btn-default"><a href="#">簽辦流程圖</a></li>
                <li class="sg-btn sg-btn-default"><a href="#">附件</a></li>
                <li class="sg-btn sg-btn-default"><a href="#">列印</a></li>
                <li id="nav-btn-close" class="sg-btn sg-btn-default"><a data-speed-action="close" href="#">關閉視窗</a></li>
              </ul>
            </div>
            <div class="cols">
              <div class="left">
                <div style="font-weight:700;color:#2c4f85">來文附件</div>
                <div class="att">來文附件 研習實施計畫.pdf</div>
                <div class="att">來文附件 報名表.odt</div>
              </div>
              <div class="center">
                <div class="paper">
                  <div class="desktop-title">公文文號：1150012345（離線虛構範例）</div>
                  <div class="ContentEditor">
                    <h2 style="text-align:center;margin:8px 0 14px;font-size:20px">虛構苗栗縣政府教育處 函</h2>
                    <p><strong>發文機關：</strong>虛構苗栗縣政府教育處</p>
                    <p><strong>速別：</strong>速件　<strong>辦理期限：</strong>115/12/31</p>
                    <p><strong>主旨：</strong>檢送「115年度校園資訊安全與無障礙網站研習實施計畫」1份，請貴校派員參加並公告周知，請查照。</p>
                    <p><strong>說明：</strong>一、研習時間訂於 115 年 12 月 31 日下午 2 時，地點於虛構教育研習中心。二、請各校於限辦日前完成報名。</p>
                  </div>
                </div>
              </div>
              <div class="aside">
                <div class="right-panel-wrapper">
                  <div class="aside-title">簽核意見</div>
                  <div class="aside-mod-content" style="margin-top:8px">
                    <div class="comment-content">
                      <div class="comment-tab-content">
                        <div id="flow-opinion-input" contenteditable="true"></div>
                      </div>
                    </div>
                    <div class="quick-row">
                      <div data-speed-action="InsertOpinion0">可</div>
                      <div data-speed-action="InsertOpinion1">閱</div>
                      <div data-speed-action="InsertOpinion2">發</div>
                      <div data-speed-action="InsertOpinion3">如擬</div>
                      <div data-speed-action="InsertOpinion4">同意</div>
                    </div>
                    <div class="send-row">
                      <span class="send-btn">傳送</span>
                      <span class="send-btn blue">決行傳送</span>
                    </div>
                  </div>
                  <div class="history">
                    <div style="font-weight:700;color:#2c4f85">歷史簽核意見</div>
                    <div class="item"><strong>承辦組長</strong>（115/12/31 10:15）<br>擬：擬公告周知本校教職員工並於期限前完成報名。</div>
                  </div>
                </div>
              </div>
            </div>
          </body></html>`
        });
      }
      return route.fulfill({
        contentType: 'text/html; charset=utf-8',
        body: `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><style>
          body{margin:0;font-family:'Microsoft JhengHei',sans-serif;background:#eef3f9;color:#1b2a3a}
          .top{background:#2c4f85;color:#fff;padding:12px 20px;font-weight:700;display:flex;justify-content:space-between}
          main{max-width:1200px;margin:16px auto;padding:0 16px}
          table{width:100%;border-collapse:collapse;background:#fff}
          th{background:#345995;color:#fff;padding:10px 8px;text-align:left;font-size:13px}
          td{padding:11px 8px;border-bottom:1px solid #e2ebf4;font-size:13.5px}
          tr:nth-child(even) td{background:#f8fbff}
          a{color:#1d4ed8;text-decoration:none;font-weight:600}
        </style></head><body>
          <div class="top"><span>SPEED30 線上公文待辦清單（離線虛構範例）</span><span>範例學校｜行政承辦人</span></div>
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
                <tr><td>函</td><td>最</td><td></td><td></td><td><a data-speed-id="docNumber" href="${site}SUPERDESK/SUPERDESK/Editor">1150012341 (線)</a></td><td>【虛構】請填報 115 學年度校園防災演練成果檢核表</td><td>總務處</td><td>虛構縣府教育處</td><td>115/12/30</td></tr>
                <tr><td>函</td><td>速</td><td></td><td></td><td><a data-speed-id="docNumber" href="${site}SUPERDESK/SUPERDESK/Editor">1150012345 (線)</a></td><td>【虛構】檢送「115年度校園資訊安全與無障礙網站研習實施計畫」1份</td><td>教務處</td><td>虛構縣府教育處</td><td>115/12/31</td></tr>
                <tr><td>書函</td><td>普</td><td></td><td>決</td><td><a data-speed-id="docNumber" href="${site}SUPERDESK/SUPERDESK/Editor">1150012348 (線)</a></td><td>【虛構】函轉本縣學生美術比賽得獎名單公告周知</td><td>學務處</td><td>虛構教育處社教科</td><td>116/01/02</td></tr>
                <tr><td>函</td><td>普</td><td></td><td></td><td><a data-speed-id="docNumber" href="${site}SUPERDESK/SUPERDESK/Editor">1150012352 (線)</a></td><td>【虛構】召開 115 學年度第二學期校務行政協調會議通知</td><td>總務處</td><td>虛構教育處國教科</td><td>116/01/12</td></tr>
                <tr><td>函</td><td>速</td><td>密</td><td></td><td>1150012359 (線)</td><td>【虛構】密件測試公文（系統自動保護不擷取）</td><td>人事室</td><td>虛構縣府人事處</td><td>116/01/03</td></tr>
              </tbody></table></div>
            </div>
          </main>
        </body></html>`
      });
    });

    // 截圖 1：清單頁到期徽章 + 3 鍵極簡工具條
    await page.goto(site + 'List#');
    await page.locator('#speed30-inline-bar').waitFor({ timeout: 5000 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: resolve(outDir, 'screenshot-1-list-1280x800.png') });

    // 截圖 2：Editor 頁一鍵常用範本 + 頁內確認條
    await page.goto(site + 'SUPERDESK/SUPERDESK/Editor');
    await page.locator('#speed30-inline-bar button[data-tpl-id]').first().waitFor({ timeout: 5000 });
    await page.locator('#speed30-inline-bar button[data-tpl-id]').first().click();
    await page.locator('#speed30-inline-bar #confirmStrip').waitFor({ state: 'visible', timeout: 3000 });
    await page.waitForTimeout(250);
    await page.screenshot({ path: resolve(outDir, 'screenshot-2-editor-1280x800.png') });

    // 截圖 3：同頁整合視窗「轉公告／整理ZIP」含苗栗校網合規檢查
    await page.locator('ul.nav.nav-list li[data-speed30-nav="announcement"] a').click();
    await page.locator('#speed30-settings-modal').waitFor({ timeout: 4000 });
    const convFrame = page.frameLocator('#speed30-settings-modal #converterFrame');
    await convFrame.locator('#title').waitFor({ timeout: 4000 });
    for (let i = 0; i < 20; i++) {
      if (await convFrame.locator('#title').inputValue()) break;
      await page.waitForTimeout(100);
    }
    await convFrame.locator('#attachments').fill('attach01.docx\n研習實施計畫.pdf');
    await convFrame.locator('#sendSchoolWeb').scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await page.screenshot({ path: resolve(outDir, 'screenshot-3-converter-1280x800.png') });

    await page.close();
  } finally {
    await context.close();
  }

  // 截圖 4：離線模擬苗栗校網新增消息頁一鍵帶入草稿提示條
  const swPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await swPage.goto(`${baseUrl}/simulator/schoolweb/Manage/NewsData/AD_Data.html`);
  await swPage.evaluate(() => {
    window.chrome = {
      runtime: {
        getURL: p => `${location.origin}/speed30-helper/${p}`,
        sendMessage: async msg => {
          if (msg.type === 'GET_SCHOOLWEB_DRAFT') {
            return {
              ok: true,
              result: {
                title: '【速件】檢送「115年度校園資訊安全與無障礙網站研習實施計畫」1份',
                content: '一、研習時間訂於 115 年 12 月 31 日下午 2 時，地點於虛構教育研習中心。\n二、請各校於限辦日前完成報名。\n\n來文機關：虛構苗栗縣政府教育處\n發文字號：1150012345',
                range: '內',
                offDate: '2026-12-31',
                links: [{ title: '線上研習報名頁', url: 'https://example.edu.tw/register' }],
                jobName: '資訊組長',
                attachments: ['研習實施計畫.pdf', '報名表.odt'],
                compliance: { errors: [] }
              }
            };
          }
          return { ok: true };
        }
      }
    };
  });
  await swPage.addScriptTag({ type: 'module', url: `${baseUrl}/speed30-helper/adapters/miaoli-schoolweb/content.js` });
  await swPage.locator('#speed30-schoolweb-bar').waitFor({ timeout: 4000 });
  await swPage.locator('#speed30-schoolweb-bar #btnFill').click();
  await swPage.waitForTimeout(250);
  await swPage.screenshot({ path: resolve(outDir, 'screenshot-4-schoolweb-1280x800.png') });
  await swPage.close();
} finally {
  await browser.close();
  await new Promise(r => server.close(r));
}
console.log('Store assets generated in store-assets/');
