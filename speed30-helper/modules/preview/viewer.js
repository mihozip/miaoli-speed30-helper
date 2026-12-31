import {unzipBuffer} from '../attachments/zip.js';

const IMG_EXT = /\.(?:png|jpe?g|gif|webp|bmp)$/i;
const ODF_EXT = /\.(?:odt|ods|odp)$/i;

export function detectFileKind(name, bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || 0);
  if (u8.length >= 4 && u8[0] === 0x25 && u8[1] === 0x50 && u8[2] === 0x44 && u8[3] === 0x46) return 'pdf';
  if (u8.length >= 4 && ((u8[0] === 0x89 && u8[1] === 0x50) || (u8[0] === 0xff && u8[1] === 0xd8) || (u8[0] === 0x47 && u8[1] === 0x49) || (u8[0] === 0x42 && u8[1] === 0x4d))) return 'image';
  if (u8.length >= 12 && u8[0] === 0x52 && u8[1] === 0x49 && u8[2] === 0x46 && u8[3] === 0x46 && u8[8] === 0x57 && u8[9] === 0x45) return 'image';
  const lower = String(name || '').toLowerCase();
  if (lower.endsWith('.pdf')) return 'pdf';
  if (IMG_EXT.test(lower)) return 'image';
  if (ODF_EXT.test(lower)) return lower.slice(lower.lastIndexOf('.') + 1);
  return 'unsupported';
}

export function extractOdfTextBlocks(xmlString, kind = 'odt') {
  const xml = String(xmlString || '');
  if (typeof DOMParser === 'function') {
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    if (doc.querySelector('parsererror')) throw Error('ODF 檔案 XML 結構無法解析');
    if (kind === 'ods') {
      const sheets = [];
      for (const table of doc.getElementsByTagNameNS('*', 'table')) {
        const title = table.getAttribute('table:name') || `工作表 ${sheets.length + 1}`;
        const rows = [];
        for (const tr of table.getElementsByTagNameNS('*', 'table-row')) {
          const cells = [];
          for (const td of tr.getElementsByTagNameNS('*', 'table-cell')) {
            const repeat = Math.min(20, Number(td.getAttribute('table:number-columns-repeated')) || 1);
            const val = (td.textContent || '').replace(/\s+/g, ' ').trim();
            if (!val && repeat > 5) continue;
            for (let i = 0; i < repeat; i++) cells.push(val);
          }
          if (cells.some(Boolean)) rows.push(cells);
          if (rows.length >= 100) break;
        }
        sheets.push({ title, rows });
      }
      return { kind: 'ods', sheets };
    }
    const paragraphs = [];
    for (const node of doc.querySelectorAll('*')) {
      if (node.localName === 'p' || node.localName === 'h') {
        const line = (node.textContent || '').replace(/\s+/g, ' ').trim();
        if (line) paragraphs.push(line);
        if (paragraphs.length >= 300) break;
      }
    }
    return { kind, paragraphs };
  }
  const stripped = xml.replace(/<[^>]+>/g, '\n').split(/\n+/).map(s => s.trim()).filter(Boolean);
  return { kind, paragraphs: stripped.slice(0, 300) };
}

export async function parseOdfBytes(bytes, kind = 'odt') {
  const entries = await unzipBuffer(bytes);
  const content = entries.find(e => e.name === 'content.xml');
  if (!content) throw Error('找不到 ODF content.xml');
  const xmlText = new TextDecoder('utf-8').decode(content.data);
  return extractOdfTextBlocks(xmlText, kind);
}

let activeObjectUrls = [];
export function clearPreviewUrls() {
  for (const url of activeObjectUrls) {
    try { URL.revokeObjectURL(url); } catch {}
  }
  activeObjectUrls = [];
}

export async function renderFilePreview(container, { name, bytes, mimeType = '' }, pdfjs = globalThis.pdfjsLib) {
  clearPreviewUrls();
  container.replaceChildren();
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const kind = detectFileKind(name, u8);

  const head = document.createElement('div');
  head.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;font-size:13px';
  const title = document.createElement('strong');
  title.textContent = `${name}（${kind.toUpperCase()}｜${(u8.byteLength / 1024).toFixed(1)} KB）`;
  head.append(title);
  container.append(head);

  if (kind === 'image') {
    const safeMime = mimeType && /^image\/(png|jpeg|gif|webp|bmp)$/i.test(mimeType) ? mimeType : 'image/png';
    const url = URL.createObjectURL(new Blob([u8], { type: safeMime }));
    activeObjectUrls.push(url);
    const img = document.createElement('img');
    img.src = url;
    img.alt = name;
    img.style.cssText = 'max-width:100%;max-height:480px;border:1px solid #cbd5e1;border-radius:8px;display:block';
    container.append(img);
    return { ok: true, kind };
  }

  if (kind === 'pdf') {
    if (!pdfjs?.getDocument) throw Error('PDF 預覽元件未載入');
    if (globalThis.chrome?.runtime?.getURL) {
      pdfjs.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL('assets/vendor/pdf.worker.min.js');
    }
    const doc = await pdfjs.getDocument({ data: u8, isEvalSupported: false, disableFontFace: true }).promise;
    const total = Math.min(doc.numPages, 15);
    const note = document.createElement('p');
    note.className = 'muted';
    note.textContent = doc.numPages > 15 ? `共 ${doc.numPages} 頁（預覽顯示前 15 頁）` : `共 ${doc.numPages} 頁`;
    container.append(note);
    for (let p = 1; p <= total; p++) {
      const page = await doc.getPage(p);
      const viewport = page.getViewport({ scale: 1.25 });
      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      canvas.style.cssText = 'max-width:100%;height:auto;border:1px solid #cbd5e1;border-radius:6px;margin-bottom:8px;display:block';
      await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
      container.append(canvas);
    }
    await doc.destroy?.();
    return { ok: true, kind, pages: doc.numPages };
  }

  if (kind === 'odt' || kind === 'ods' || kind === 'odp') {
    const parsed = await parseOdfBytes(u8, kind);
    if (parsed.kind === 'ods') {
      for (const sheet of parsed.sheets) {
        const h = document.createElement('h4');
        h.textContent = sheet.title;
        h.style.margin = '8px 0 4px';
        const table = document.createElement('table');
        table.style.cssText = 'border-collapse:collapse;width:100%;font-size:12px;margin-bottom:10px';
        for (const row of sheet.rows) {
          const tr = document.createElement('tr');
          for (const val of row) {
            const td = document.createElement('td');
            td.textContent = val;
            td.style.cssText = 'border:1px solid #cbd5e1;padding:4px 6px';
            tr.append(td);
          }
          table.append(tr);
        }
        container.append(h, table);
      }
      return { ok: true, kind };
    }
    const box = document.createElement('div');
    box.style.cssText = 'max-height:420px;overflow:auto;border:1px solid #cbd5e1;border-radius:8px;padding:10px;background:#fff;color:#14283b';
    for (const line of parsed.paragraphs) {
      const p = document.createElement('p');
      p.textContent = line;
      p.style.margin = '0 0 6px';
      box.append(p);
    }
    if (!parsed.paragraphs.length) {
      const empty = document.createElement('p');
      empty.textContent = '（檔案中無可顯示文字內容）';
      box.append(empty);
    }
    container.append(box);
    return { ok: true, kind };
  }

  const fallback = document.createElement('p');
  fallback.textContent = '此檔案格式暫不支援網頁內預覽（目前支援 PDF、ODT、ODS、ODP 與常見圖片），請以原檔開啟檢視。';
  container.append(fallback);
  return { ok: false, kind };
}
