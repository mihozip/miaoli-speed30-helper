export async function readPDFBytes(bytes, pdfjs = globalThis.pdfjsLib) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (u8.byteLength > 30 * 1024 * 1024) throw Error('PDF 超過 30 MB');
  if (!pdfjs?.getDocument) throw Error('PDF 解析元件未載入');
  if (globalThis.chrome?.runtime?.getURL) {
    pdfjs.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL('assets/vendor/pdf.worker.min.js');
  }
  const doc = await pdfjs.getDocument({ data: u8, isEvalSupported: false, disableFontFace: true }).promise;
  const pages = [];
  for (let n = 1; n <= Math.min(doc.numPages, 30); n++) {
    const page = await doc.getPage(n), content = await page.getTextContent();
    pages.push(content.items.map(x => x.str || '').join(' '));
  }
  await doc.destroy?.();
  return pages.join('\n');
}

export async function readLocalPDF(file, pdfjs = globalThis.pdfjsLib) {
  if (!file || (!/^application\/pdf$/.test(file.type) && !String(file.name || '').toLowerCase().endsWith('.pdf'))) {
    throw Error('請選擇 PDF 檔');
  }
  if (file.size > 30 * 1024 * 1024) throw Error('PDF 超過 30 MB');
  return readPDFBytes(new Uint8Array(await file.arrayBuffer()), pdfjs);
}

// 正規化寬字距標籤（例如「主　旨：」「發 文 日 期：」「開 會 事 由：」）。
function normalizeWideLabels(raw) {
  return String(raw || '')
    .replace(/\r\n?/g, '\n')
    .replace(/主[\s\u3000]{0,4}旨\s*[：:]/g, '主旨：')
    .replace(/開[\s\u3000]{0,3}會[\s\u3000]{0,3}事[\s\u3000]{0,3}由\s*[：:]/g, '開會事由：')
    .replace(/開[\s\u3000]{0,3}會[\s\u3000]{0,3}時[\s\u3000]{0,3}間\s*[：:]/g, '開會時間：')
    .replace(/開[\s\u3000]{0,3}會[\s\u3000]{0,3}地[\s\u3000]{0,3}點\s*[：:]/g, '開會地點：')
    .replace(/說[\s\u3000]{0,4}明\s*[：:]/g, '說明：')
    .replace(/速[\s\u3000]{0,4}別\s*[：:]/g, '速別：')
    .replace(/發[\s\u3000]{0,3}文[\s\u3000]{0,3}機[\s\u3000]{0,3}關\s*[：:]/g, '發文機關：')
    .replace(/來[\s\u3000]{0,3}文[\s\u3000]{0,3}機[\s\u3000]{0,3}關\s*[：:]/g, '來文機關：')
    .replace(/發[\s\u3000]{0,3}文[\s\u3000]{0,3}字[\s\u3000]{0,3}號\s*[：:]/g, '發文字號：')
    .replace(/發[\s\u3000]{0,3}文[\s\u3000]{0,3}日[\s\u3000]{0,3}期\s*[：:]/g, '發文日期：')
    .replace(/辦[\s\u3000]{0,3}理[\s\u3000]{0,3}期[\s\u3000]{0,3}限\s*[：:]/g, '辦理期限：')
    .replace(/限[\s\u3000]{0,3}辦[\s\u3000]{0,3}日[\s\u3000]{0,3}期\s*[：:]/g, '限辦日期：')
    .replace(/報[\s\u3000]{0,3}名[\s\u3000]{0,3}期[\s\u3000]{0,3}限\s*[：:]/g, '報名期限：')
    .replace(/正[\s\u3000]{0,4}本\s*[：:]/g, '正本：')
    .replace(/副[\s\u3000]{0,4}本\s*[：:]/g, '副本：');
}

export function extractUrls(raw) {
  const matches = String(raw || '').match(/https?:\/\/[^\s<>"'）)】，。、；;]+/gi) || [];
  const cleaned = matches.map(u => u.replace(/[.,;:!?）)】，。、；]+$/, ''));
  return [...new Set(cleaned)].filter(u => {
    try { const parsed = new URL(u); return parsed.protocol === 'http:' || parsed.protocol === 'https:'; } catch { return false; }
  });
}

export function extractFields(raw) {
  const normalized = normalizeWideLabels(raw);
  const s = normalized.replace(/\s+/g, ' ');
  const find = re => s.match(re)?.[1]?.trim() || '';
  const STOP = '(?=\\s*(?:主旨|開會事由|開會時間|開會地點|活動日期|活動時間|辦理時間|活動地點|辦理地點|地點|說明|正本|副本|抄本|附件|辦理期限|限辦日期|報名期限|聯絡人|承辦人|備註)[：:]|[，。；;]|$)';
  const subject = find(/(?:主旨|開會事由)：\s*(.+?)(?=說明：|開會時間：|開會地點：|正本：|副本：|$)/);
  const body = find(/說明：\s*(.+?)(?=正本：|副本：|抄本：|附件：|$)/);
  const speed = find(/速別：\s*(最速件|速件|普通件)/);
  const agency = find(/(?:來文機關|發文機關)：\s*([^\s，。；;]+)/);
  const number = find(/(?:發文字號|字號)：\s*([^\s，。；;]+)/);
  const issuedDate = find(/(?:發文日期|日期)：\s*(?:中華民國\s*)?(\d{2,4}[年/.\-]\d{1,2}[月/.\-]\d{1,2}日?)/);
  const deadline = find(/(?:辦理期限|限辦日期|報名期限|填報期限)：\s*(?:中華民國\s*)?(\d{2,4}[年/.\-]\d{1,2}[月/.\-]\d{1,2}日?)/);
  const eventDate = find(new RegExp(`(?:活動日期|活動時間|辦理時間|開會時間)[：:]\\s*(.+?)${STOP}`));
  const eventPlace = find(new RegExp(`(?:活動地點|辦理地點|開會地點|地點)[：:]\\s*(.+?)${STOP}`));
  const links = extractUrls(normalized);
  return { subject, body, speed, agency, number, issuedDate, deadline, eventDate, eventPlace, links };
}
