export const THEME_PRESETS = {
  auto: { label: '自動跟隨公文系統主題（推薦）', hex: null },
  blue: { label: '經典公文藍', hex: '#2c4f85' },
  green: { label: '苗栗山林綠', hex: '#2a6f4e' },
  teal: { label: '沉靜青綠', hex: '#0f766e' },
  purple: { label: '浪漫桐花紫', hex: '#63479a' },
  amber: { label: '暖陽琥珀橘', hex: '#b45309' },
  rose: { label: '典雅玫瑰紅', hex: '#9f2c48' },
  slate: { label: '極簡沉穩灰', hex: '#475569' }
};

const DEFAULT_HEX = '#2c4f85';

export function parseCssColor(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s || s === 'transparent' || s === 'none') return null;
  let m = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (m) {
    const h = m[1].length === 3 ? m[1].split('').map(c => c + c).join('') : m[1];
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: 1 };
  }
  m = s.match(/^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)$/);
  if (m) {
    const a = m[4] == null ? 1 : Number(m[4]);
    if (a <= 0.05) return null;
    return { r: Math.round(Number(m[1])), g: Math.round(Number(m[2])), b: Math.round(Number(m[3])), a };
  }
  return null;
}

export function rgbToHex({ r, g, b }) {
  const clamp = n => Math.max(0, Math.min(255, Math.round(n)));
  return '#' + [clamp(r), clamp(g), clamp(b)].map(v => v.toString(16).padStart(2, '0')).join('');
}

function rgbToHsl({ r, g, b }) {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  return { s, l };
}

function mixRgb(c1, c2, ratio) {
  return {
    r: c1.r * (1 - ratio) + c2.r * ratio,
    g: c1.g * (1 - ratio) + c2.g * ratio,
    b: c1.b * (1 - ratio) + c2.b * ratio
  };
}

function relativeLuminance({ r, g, b }) {
  const lin = v => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function isUsableThemeColor(rgb) {
  if (!rgb || rgb.a <= 0.2) return false;
  const { s, l } = rgbToHsl(rgb);
  // 排除純白、近白、純黑、極暗色與低彩度灰色，避免抓到一般背景或文字色
  return l >= 0.14 && l <= 0.72 && s >= 0.16;
}

export function buildThemePalette(hex = DEFAULT_HEX) {
  const parsed = parseCssColor(hex) || parseCssColor(DEFAULT_HEX);
  const white = { r: 255, g: 255, b: 255 };
  const black = { r: 15, g: 23, b: 42 };
  const lum = relativeLuminance(parsed);
  // 若原站主色偏亮，文字／標頭稍微加深以維持清晰對比度
  const primaryRgb = lum > 0.36 ? mixRgb(parsed, black, 0.22) : parsed;
  const hoverRgb = mixRgb(primaryRgb, black, 0.18);
  const softRgb = mixRgb(primaryRgb, white, 0.90);
  const soft2Rgb = mixRgb(primaryRgb, white, 0.84);
  const borderRgb = mixRgb(primaryRgb, white, 0.68);
  const borderStrongRgb = mixRgb(primaryRgb, white, 0.48);
  const textRgb = mixRgb(primaryRgb, black, 0.20);
  const onPrimary = relativeLuminance(primaryRgb) > 0.45 ? '#14283b' : '#ffffff';

  return {
    hex: rgbToHex(primaryRgb),
    primary: rgbToHex(primaryRgb),
    primaryHover: rgbToHex(hoverRgb),
    soft: rgbToHex(softRgb),
    soft2: rgbToHex(soft2Rgb),
    border: rgbToHex(borderRgb),
    borderStrong: rgbToHex(borderStrongRgb),
    text: rgbToHex(textRgb),
    onPrimary
  };
}

export function detectHostThemeColor(doc = document) {
  const view = doc?.defaultView || globalThis;
  if (!doc || typeof view.getComputedStyle !== 'function') return null;
  const skip = el => !el || el.closest?.('#speed30-inline-bar,#speed30-settings-modal,#speed30-helper-host');

  // 1. 優先檢視常見原站主題 CSS 變數
  try {
    const rootStyle = view.getComputedStyle(doc.documentElement);
    for (const v of ['--theme-color', '--primary-color', '--main-color', '--header-bg', '--TableTH-color']) {
      const rgb = parseCssColor(rootStyle.getPropertyValue(v));
      if (isUsableThemeColor(rgb)) return rgbToHex(rgb);
    }
  } catch {}

  // 2. 依序探測 SPEED30 會隨「個人設定主題色」變動的關鍵原站視覺元件
  const bgSelectors = [
    '.aside-tab .active',
    '.aside-tab li.active a',
    '.nav-tabs li.active a',
    '.k-grid-header th',
    '#ToDoGrid .k-grid-header',
    'header',
    '.navbar',
    '.top-header',
    '.main-header',
    '.desktop-title',
    '[data-speed-action="flowsend"]',
    '.sg-btn-primary',
    '.btn-primary',
    'table thead th'
  ];
  for (const sel of bgSelectors) {
    for (const el of doc.querySelectorAll(sel)) {
      if (skip(el)) continue;
      const r = el.getBoundingClientRect?.();
      if (r && (r.width === 0 || r.height === 0)) continue;
      const st = view.getComputedStyle(el);
      const bg = parseCssColor(st.backgroundColor);
      if (isUsableThemeColor(bg)) return rgbToHex(bg);
    }
  }

  // 3. 退回檢視頂部原站功能列連結字色或右欄標題邊框色
  for (const sel of ['ul.nav.nav-list li.sg-btn a', '.aside-title', '.aside-tab']) {
    const el = doc.querySelector(sel);
    if (!el || skip(el)) continue;
    const st = view.getComputedStyle(el);
    for (const prop of [st.borderBottomColor, st.color]) {
      const rgb = parseCssColor(prop);
      if (isUsableThemeColor(rgb)) return rgbToHex(rgb);
    }
  }
  return null;
}

export function resolveThemePalette({ preset = 'auto', detectedHex = null } = {}) {
  const key = THEME_PRESETS[preset] ? preset : 'auto';
  if (key !== 'auto' && THEME_PRESETS[key].hex) {
    return { ...buildThemePalette(THEME_PRESETS[key].hex), source: key, label: THEME_PRESETS[key].label };
  }
  if (detectedHex && parseCssColor(detectedHex)) {
    return { ...buildThemePalette(detectedHex), source: 'detected', label: `自動跟隨原站主題（${detectedHex}）` };
  }
  return { ...buildThemePalette(DEFAULT_HEX), source: 'default', label: '預設經典藍（未偵測到原站自訂主題色）' };
}

export function applyPaletteVars(targetEl, palette) {
  if (!targetEl?.style || !palette) return;
  targetEl.style.setProperty('--s30-primary', palette.primary);
  targetEl.style.setProperty('--s30-primary-hover', palette.primaryHover);
  targetEl.style.setProperty('--s30-soft', palette.soft);
  targetEl.style.setProperty('--s30-soft2', palette.soft2);
  targetEl.style.setProperty('--s30-border', palette.border);
  targetEl.style.setProperty('--s30-border-strong', palette.borderStrong);
  targetEl.style.setProperty('--s30-text', palette.text);
  targetEl.style.setProperty('--s30-on-primary', palette.onPrimary);
}

export async function applyStoredTheme({ targetEl = document.documentElement, getSettings, getDetectedThemeHex, watch = true } = {}) {
  const refresh = async () => {
    try {
      const [settings, detectedHex] = await Promise.all([
        getSettings ? getSettings() : { themePreset: 'auto' },
        getDetectedThemeHex ? getDetectedThemeHex() : ''
      ]);
      const palette = resolveThemePalette({ preset: settings?.themePreset || 'auto', detectedHex });
      applyPaletteVars(targetEl, palette);
      return palette;
    } catch {
      const fallback = resolveThemePalette({ preset: 'auto', detectedHex: '' });
      applyPaletteVars(targetEl, fallback);
      return fallback;
    }
  };
  const palette = await refresh();
  if (watch && globalThis.chrome?.storage?.onChanged?.addListener) {
    try {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area === 'local' && (changes.speed30Settings || changes.speed30DetectedTheme)) {
          refresh().catch(() => {});
        }
      });
    } catch {}
  }
  return palette;
}
