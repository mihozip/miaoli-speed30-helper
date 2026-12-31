import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {chromium} from 'playwright';

const srcPath = process.argv[2] || resolve('store-assets/miaoli-icon-master.png');
const extAssets = resolve('speed30-helper/assets');
const storeAssets = resolve('store-assets');
await mkdir(extAssets, { recursive: true });
await mkdir(storeAssets, { recursive: true });

const raw = await readFile(srcPath);
const mime = srcPath.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';
const dataUrl = `data:${mime};base64,${raw.toString('base64')}`;

const browser = await chromium.launch({ headless: true, channel: 'chromium' });
try {
  const page = await browser.newPage();
  const outputs = await page.evaluate(async url => {
    const img = new Image();
    img.src = url;
    await img.decode();

    const probe = document.createElement('canvas');
    probe.width = img.naturalWidth;
    probe.height = img.naturalHeight;
    const pctx = probe.getContext('2d');
    pctx.drawImage(img, 0, 0);
    const { data, width, height } = pctx.getImageData(0, 0, probe.width, probe.height);

    // 偵測圓角圖示實際非白像素範圍（排除四周白底）
    let minX = width, minY = height, maxX = 0, maxY = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
        if (a > 20 && (r < 244 || g < 244 || b < 244)) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
    const side = Math.max(maxX - minX + 1, maxY - minY + 1);
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const sx = Math.max(0, Math.round(cx - side / 2));
    const sy = Math.max(0, Math.round(cy - side / 2));
    const sw = Math.min(width - sx, Math.round(side));
    const sh = Math.min(height - sy, Math.round(side));

    const renderRounded = (targetSize, padRatio = 0.03) => {
      const c = document.createElement('canvas');
      c.width = targetSize;
      c.height = targetSize;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      const pad = Math.round(targetSize * padRatio);
      const drawSize = targetSize - pad * 2;
      const radius = Math.round(drawSize * 0.22);
      ctx.beginPath();
      ctx.moveTo(pad + radius, pad);
      ctx.arcTo(pad + drawSize, pad, pad + drawSize, pad + drawSize, radius);
      ctx.arcTo(pad + drawSize, pad + drawSize, pad, pad + drawSize, radius);
      ctx.arcTo(pad, pad + drawSize, pad, pad, radius);
      ctx.arcTo(pad, pad, pad + drawSize, pad, radius);
      ctx.closePath();
      ctx.clip();
      // 稍微放大 1.5% 避開圓角邊緣抗鋸齒白邊
      const inset = Math.round(sw * 0.012);
      ctx.drawImage(img, sx + inset, sy + inset, sw - inset * 2, sh - inset * 2, pad, pad, drawSize, drawSize);
      return c.toDataURL('image/png').split(',')[1];
    };

    return {
      master512: renderRounded(512, 0.02),
      icon300: renderRounded(300, 0.02),
      icon128: renderRounded(128, 0.02),
      icon48: renderRounded(48, 0.02),
      icon32: renderRounded(32, 0.02),
      icon16: renderRounded(16, 0.0)
    };
  }, dataUrl);

  await writeFile(resolve(storeAssets, 'miaoli-icon-master.png'), Buffer.from(outputs.master512, 'base64'));
  await writeFile(resolve(storeAssets, 'icon-300.png'), Buffer.from(outputs.icon300, 'base64'));
  await writeFile(resolve(storeAssets, 'icon-128.png'), Buffer.from(outputs.icon128, 'base64'));
  await writeFile(resolve(extAssets, 'icon128.png'), Buffer.from(outputs.icon128, 'base64'));
  await writeFile(resolve(extAssets, 'icon48.png'), Buffer.from(outputs.icon48, 'base64'));
  await writeFile(resolve(extAssets, 'icon32.png'), Buffer.from(outputs.icon32, 'base64'));
  await writeFile(resolve(extAssets, 'icon16.png'), Buffer.from(outputs.icon16, 'base64'));
  console.log('Generated Miaoli leopard-cat icons: 16, 32, 48, 128, 300, 512');
} finally {
  await browser.close();
}
