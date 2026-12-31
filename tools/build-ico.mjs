import {readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {chromium} from 'playwright';

const masterPath = resolve('store-assets/miaoli-icon-master.png');
const masterB64 = (await readFile(masterPath)).toString('base64');
const dataUrl = `data:image/png;base64,${masterB64}`;

function makeBmpEntry(width, height, rgba) {
  // Windows ICO 32-bit BGRA BMP DIB (bottom-up) + 1-bit AND mask
  const headerSize = 40;
  const xorSize = width * height * 4;
  const maskRowStride = Math.ceil(width / 32) * 4;
  const andSize = maskRowStride * height;
  const buf = Buffer.alloc(headerSize + xorSize + andSize);
  buf.writeUInt32LE(headerSize, 0);
  buf.writeInt32LE(width, 4);
  buf.writeInt32LE(height * 2, 8); // XOR + AND height
  buf.writeUInt16LE(1, 12); // planes
  buf.writeUInt16LE(32, 14); // bpp
  buf.writeUInt32LE(0, 16); // BI_RGB
  buf.writeUInt32LE(xorSize + andSize, 20);

  // Write bottom-up BGRA pixels
  let p = headerSize;
  for (let y = height - 1; y >= 0; y--) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      buf[p++] = rgba[i + 2]; // B
      buf[p++] = rgba[i + 1]; // G
      buf[p++] = rgba[i];     // R
      buf[p++] = rgba[i + 3]; // A
    }
  }
  // Write bottom-up 1-bit AND mask (bit=1 means transparent)
  const maskBase = headerSize + xorSize;
  for (let y = height - 1; y >= 0; y--) {
    const rowOff = maskBase + (height - 1 - y) * maskRowStride;
    for (let x = 0; x < width; x++) {
      const a = rgba[(y * width + x) * 4 + 3];
      if (a < 128) {
        buf[rowOff + (x >> 3)] |= (0x80 >> (x & 7));
      }
    }
  }
  return buf;
}

const browser = await chromium.launch({ headless: true, channel: 'chromium' });
try {
  const page = await browser.newPage();
  const rendered = await page.evaluate(async url => {
    const img = new Image();
    img.src = url;
    await img.decode();
    const render = size => {
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, size, size);
      return {
        size,
        rgba: Array.from(ctx.getImageData(0, 0, size, size).data),
        png: c.toDataURL('image/png').split(',')[1]
      };
    };
    return {
      s16: render(16),
      s32: render(32),
      s48: render(48),
      s256: render(256)
    };
  }, dataUrl);

  const entries = [
    { dim: 16, data: makeBmpEntry(16, 16, rendered.s16.rgba) },
    { dim: 32, data: makeBmpEntry(32, 32, rendered.s32.rgba) },
    { dim: 48, data: makeBmpEntry(48, 48, rendered.s48.rgba) },
    { dim: 0, data: Buffer.from(rendered.s256.png, 'base64') } // 0 means 256x256 PNG
  ];

  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(entries.length, 4);

  const dir = Buffer.alloc(16 * entries.length);
  let offset = header.length + dir.length;
  entries.forEach((e, idx) => {
    const o = idx * 16;
    dir[o] = e.dim;
    dir[o + 1] = e.dim;
    dir[o + 2] = 0;
    dir[o + 3] = 0;
    dir.writeUInt16LE(1, o + 4);
    dir.writeUInt16LE(32, o + 6);
    dir.writeUInt32LE(e.data.length, o + 8);
    dir.writeUInt32LE(offset, o + 12);
    offset += e.data.length;
  });

  const ico = Buffer.concat([header, dir, ...entries.map(e => e.data)]);
  await writeFile(resolve('speed30-helper/assets/icon.ico'), ico);
  await writeFile(resolve('tools/miaoli-helper.ico'), ico);
  console.log(`Built Windows-standard multi-layer ICO: ${ico.length} bytes (16/32/48 BMP + 256 PNG)`);
} finally {
  await browser.close();
}
