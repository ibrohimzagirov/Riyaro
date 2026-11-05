#!/usr/bin/env node
// Бренд проекта: пресет характера (акцент, оттенок фона, шрифты, форма) и иконка.
//   node scripts/brand.mjs list                          — пресеты, текущий отмечен
//   node scripts/brand.mjs set <пресет> [--accent #hex] [--accent-dark #hex] [--no-icon]
//   node scripts/brand.mjs icon [--letter Б]             — перерисовать web/public/icon.svg
//   node scripts/brand.mjs pick <имя-проекта>            — пресет по имени (так выбирает new-project.sh)
// Пресеты — web/src/brands/*.css, выбранный подключается в web/src/brand.css. Свой акцент: контраст текста на
// кнопке и цвет ссылок на светлом и тёмном фоне считаются сами, чтобы любой цвет оставался читаемым.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const LIGHT_BG = '#f2f2f5';
const DARK_BG = '#0e0e11';
const DEFAULT = 'nurtech';

// ---------- цвет ----------
export function parseHex(hex) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(hex).trim());
  if (!m) throw new Error(`Цвет вида #3390ec, получено: ${hex}`);
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}
const toHex = (rgb) => '#' + rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');
const lum = (rgb) => {
  const [r, g, b] = rgb.map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export function contrast(a, b) {
  const [x, y] = [lum(parseHex(a)), lum(parseHex(b))].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
const mix = (a, b, t) => toHex(parseHex(a).map((v, i) => v + (parseHex(b)[i] - v) * t));

// Текст на заливке акцентом: белый или почти-чёрный, что контрастнее.
export function onAccent(accent) {
  return contrast(accent, '#ffffff') >= contrast(accent, '#111114') ? '#fff' : '#111114';
}
// Сдвигает цвет к target (чёрному или белому) мелкими шагами, пока контраст с фоном не дойдёт до нужного.
export function towardContrast(color, bg, min, target) {
  let c = toHex(parseHex(color));
  for (let t = 0; t <= 1 && contrast(c, bg) < min; t += 0.04) c = mix(color, target, t);
  return c;
}

// ---------- пресеты ----------
const brandsDir = (root) => join(root, 'web/src/brands');
const brandCss = (root) => join(root, 'web/src/brand.css');

export function presets(root = ROOT) {
  return readdirSync(brandsDir(root)).filter((f) => f.endsWith('.css')).sort().map((f) => {
    const text = readFileSync(join(brandsDir(root), f), 'utf8');
    const head = /\/\*\s*([^*]+?)\s*\*\//.exec(text)?.[1] ?? '';
    const [name, ...rest] = head.split(' · ');
    const v = (k) => new RegExp(`--brand-${k}:\\s*([^;]+);`).exec(text)?.[1].trim() ?? '';
    return { id: basename(f, '.css'), name: name.trim(), about: rest.join(' · ').trim(), accent: v('accent'), radius: parseFloat(v('radius')) || 12 };
  });
}

export function current(root = ROOT) {
  const text = existsSync(brandCss(root)) ? readFileSync(brandCss(root), 'utf8') : '';
  return /@import '\.\/brands\/([a-z0-9-]+)\.css'/.exec(text)?.[1] ?? DEFAULT;
}

// Детерминированный выбор по имени проекта: разные проекты получают разные пресеты, повторный запуск — тот же.
export function pick(name, root = ROOT) {
  const pool = presets(root).map((p) => p.id).filter((id) => id !== DEFAULT);
  let h = 2166136261;
  for (const ch of String(name)) h = Math.imul(h ^ ch.codePointAt(0), 16777619) >>> 0;
  return pool[h % pool.length];
}

export function renderBrandCss(id, { accent, accentDark } = {}) {
  const lines = [
    '/* Бренд проекта: какой пресет из brands/ и свои поправки поверх него.',
    '   Меняется командой `node scripts/brand.mjs set <пресет> [--accent #hex]` — она же перерисует иконку.',
    '   Пресеты: `node scripts/brand.mjs list`. Своё (акцент, шрифт, радиус) — переменные --brand-* в блоке ниже. */',
    `@import './brands/${id}.css';`,
  ];
  if (accent) {
    const light = toHex(parseHex(accent));
    // На тёмном фоне тёмный акцент тонет: осветляем до различимого, если свой тёмный не задан.
    const dark = accentDark ? toHex(parseHex(accentDark)) : towardContrast(light, DARK_BG, 3, '#ffffff');
    const action = towardContrast(light, LIGHT_BG, 4.5, '#000000');
    const actionDark = towardContrast(dark, DARK_BG, 4.5, '#ffffff');
    lines.push('', '/* Свой акцент (brand.mjs посчитал текст на кнопке и цвет ссылок под контраст). */', ':root {',
      `  --brand-accent: ${light};`, `  --brand-accent-dark: ${dark};`,
      `  --brand-on-accent: ${onAccent(light)};`, `  --brand-on-accent-dark: ${onAccent(dark)};`,
      `  --brand-action: ${action};`, `  --brand-action-dark: ${actionDark};`, '}');
  }
  return lines.join('\n') + '\n';
}

export function readOverrideAccent(root = ROOT) {
  const text = existsSync(brandCss(root)) ? readFileSync(brandCss(root), 'utf8') : '';
  return /:root\s*\{[^}]*--brand-accent:\s*(#[0-9a-f]{3,6})/i.exec(text)?.[1];
}

export function projectTitle(root = ROOT) {
  const html = readFileSync(join(root, 'web/src/index.html'), 'utf8');
  return (/<title>([^<]*)<\/title>/.exec(html)?.[1] ?? 'N').trim();
}

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// Иконка: квадрат цвета акцента со скруглением как у карточек бренда и первая буква названия.
export function renderIcon({ letter, accent, radius }) {
  const rx = Math.round(Math.min(22, Math.max(6, radius * 1.15)));
  const fg = onAccent(accent);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="${rx}" fill="${accent}"/>` +
    `<text x="32" y="33" text-anchor="middle" dominant-baseline="central" font-family="-apple-system, 'Segoe UI', system-ui, sans-serif" ` +
    `font-size="36" font-weight="700" fill="${fg}">${esc(letter)}</text></svg>\n`;
}

export function writeIcon(root = ROOT, letter) {
  const id = current(root);
  const p = presets(root).find((x) => x.id === id);
  const accent = readOverrideAccent(root) ?? p.accent;
  const l = (letter || [...projectTitle(root).replace(/[^\p{L}\p{N}]/gu, '')][0] || 'N').toLocaleUpperCase('ru');
  writeFileSync(join(root, 'web/public/icon.svg'), renderIcon({ letter: l, accent, radius: p.radius }));
  return l;
}

export function setBrand(root, id, opts = {}) {
  const list = presets(root);
  if (!list.some((p) => p.id === id)) throw new Error(`Нет пресета «${id}». Есть: ${list.map((p) => p.id).join(', ')}`);
  writeFileSync(brandCss(root), renderBrandCss(id, opts));
  return opts.icon === false ? null : writeIcon(root);
}

// ---------- CLI ----------
function flag(args, name) {
  const i = args.indexOf(name);
  if (i < 0) return undefined;
  const v = args[i + 1];
  if (!v || v.startsWith('--')) throw new Error(`Флаг ${name} требует значение`);
  return v;
}

function main(argv) {
  const [cmd, ...args] = argv;
  if (cmd === 'list') {
    const cur = current();
    for (const p of presets()) console.log(`${p.id === cur ? '●' : ' '} ${p.id.padEnd(8)} ${p.name.padEnd(8)} ${p.accent}  ${p.about}`);
    console.log('\nСменить: node scripts/brand.mjs set <пресет> [--accent #hex]. Посмотреть: раздел «Витрина» (/kit).');
  } else if (cmd === 'set') {
    const id = args.find((a, i) => !a.startsWith('--') && !(args[i - 1] ?? '').startsWith('--'));
    if (!id) throw new Error('Укажите пресет: node scripts/brand.mjs set ember');
    const letter = setBrand(ROOT, id, { accent: flag(args, '--accent'), accentDark: flag(args, '--accent-dark'), icon: !args.includes('--no-icon') });
    console.log(`✓ бренд: ${id}${flag(args, '--accent') ? ` с акцентом ${flag(args, '--accent')}` : ''}${letter ? `, иконка «${letter}»` : ''}`);
  } else if (cmd === 'icon') {
    console.log(`✓ иконка «${writeIcon(ROOT, flag(args, '--letter'))}» → web/public/icon.svg`);
  } else if (cmd === 'pick') {
    if (!args[0]) throw new Error('Укажите имя проекта');
    console.log(pick(args[0]));
  } else {
    console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 6).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
    process.exit(cmd ? 2 : 0);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exit(1); }
}
