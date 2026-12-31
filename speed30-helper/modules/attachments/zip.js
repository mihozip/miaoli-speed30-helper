// 純原生本機 ZIP 解壓與公文附件分揀（使用瀏覽器內建 DecompressionStream，零外部套件）。
const MAX_TOTAL_BYTES = 200 * 1024 * 1024;
const MAX_ENTRIES = 200;

function decodeZipName(raw, isUtf8) {
  if (isUtf8) return new TextDecoder('utf-8').decode(raw);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(raw);
  } catch {
    try { return new TextDecoder('big5').decode(raw); } catch { return new TextDecoder('utf-8').decode(raw); }
  }
}

export async function unzipBuffer(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  if (bytes.byteLength < 22) throw Error('檔案不是有效的 ZIP 格式');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  let eocd = -1;
  const searchStart = Math.max(0, bytes.byteLength - 22 - 65535);
  for (let i = bytes.byteLength - 22; i >= searchStart; i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw Error('無法辨識 ZIP 結尾目錄，檔案可能損壞或非 ZIP 檔');

  const count = view.getUint16(eocd + 10, true);
  if (count > MAX_ENTRIES) throw Error(`ZIP 檔案數量超過上限（${MAX_ENTRIES} 個）`);
  let offset = view.getUint32(eocd + 16, true);
  const entries = [];
  let totalSize = 0;

  for (let i = 0; i < count; i++) {
    if (offset + 46 > bytes.byteLength || view.getUint32(offset, true) !== 0x02014b50) {
      throw Error('ZIP 中央目錄損壞');
    }
    const flag = view.getUint16(offset + 8, true);
    const method = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const uncompressedSize = view.getUint32(offset + 24, true);
    const nameLen = view.getUint16(offset + 28, true);
    const extraLen = view.getUint16(offset + 30, true);
    const commentLen = view.getUint16(offset + 32, true);
    const localHeaderOffset = view.getUint32(offset + 42, true);

    const rawName = decodeZipName(bytes.subarray(offset + 46, offset + 46 + nameLen), !!(flag & 0x800));
    offset += 46 + nameLen + extraLen + commentLen;

    if (/[\\/]$/.test(rawName)) continue;
    if (flag & 1) throw Error(`「${rawName}」為加密壓縮檔，請先自行解密`);

    totalSize += uncompressedSize;
    if (totalSize > MAX_TOTAL_BYTES) throw Error('解壓縮後檔案總大小超過 200 MB 安全上限');

    if (localHeaderOffset + 30 > bytes.byteLength || view.getUint32(localHeaderOffset, true) !== 0x04034b50) {
      throw Error(`「${rawName}」本機檔頭損壞`);
    }
    const localNameLen = view.getUint16(localHeaderOffset + 26, true);
    const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const compressed = bytes.subarray(dataStart, dataStart + compressedSize);

    let data;
    if (method === 0) {
      data = new Uint8Array(compressed);
    } else if (method === 8) {
      if (typeof DecompressionStream !== 'function') throw Error('目前瀏覽器環境不支援原生 Deflate 解壓縮');
      const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      data = new Uint8Array(await new Response(stream).arrayBuffer());
    } else {
      throw Error(`「${rawName}」使用不支援的壓縮方式（method=${method}）`);
    }

    if (data.byteLength !== uncompressedSize) throw Error(`「${rawName}」解壓縮大小驗證失敗`);
    const baseName = rawName.split(/[\\/]/).pop() || rawName;
    entries.push({ name: baseName, path: rawName, size: data.byteLength, data });
  }

  return entries;
}

function sameBytes(a, b) {
  if (a.byteLength !== b.byteLength) return false;
  for (let i = 0; i < a.byteLength; i++) if (a[i] !== b[i]) return false;
  return true;
}

// 整理公文 ZIP：排除 .di／.sw 電子交換檔與完全重複的本文 PDF，區分主文與附件。
export function classifyZipEntries(entries) {
  const isOfficialMain = name => /^\d{3}E\d+-\d+\.pdf$/i.test(name) || /本文.*\.pdf$/i.test(name);
  let mainPdf = null;
  const attachments = [];
  const skipped = [];

  for (const entry of entries) {
    if (/\.(?:di|sw)$/i.test(entry.name) || entry.name.startsWith('._')) {
      skipped.push(entry.name);
      continue;
    }
    if (isOfficialMain(entry.name)) {
      if (!mainPdf) {
        mainPdf = entry;
        continue;
      }
      if (sameBytes(mainPdf.data, entry.data)) {
        skipped.push(entry.name);
        continue;
      }
    }
    attachments.push(entry);
  }

  if (!mainPdf) {
    const firstPdfIdx = attachments.findIndex(e => /\.pdf$/i.test(e.name));
    if (firstPdfIdx >= 0) {
      mainPdf = attachments.splice(firstPdfIdx, 1)[0];
    }
  }

  return { mainPdf, attachments, skipped };
}
