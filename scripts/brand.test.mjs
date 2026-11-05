import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { contrast, current, onAccent, pick, presets, renderBrandCss, renderIcon, setBrand } from './brand.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function sandbox() {
  const dir = mkdtempSync(join(tmpdir(), 'brand-'));
  mkdirSync(join(dir, 'web/src'), { recursive: true });
  mkdirSync(join(dir, 'web/public'), { recursive: true });
  cpSync(join(ROOT, 'web/src/brands'), join(dir, 'web/src/brands'), { recursive: true });
  writeFileSync(join(dir, 'web/src/brand.css'), "@import './brands/nurtech.css';\n");
  writeFileSync(join(dir, 'web/src/index.html'), '<title>Шаурма Медина</title>');
  return dir;
}

test('у каждого пресета есть название, описание, акцент и все переменные бренда', () => {
  const list = presets();
  assert.ok(list.length >= 6);
  const vars = ['id', 'accent', 'accent-dark', 'on-accent', 'on-accent-dark', 'tint', 'font-text', 'font-display',
    'display-weight', 'display-tracking', 'radius', 'radius-card'];
  for (const p of list) {
    assert.ok(p.name && p.about, `${p.id}: первая строка комментария «Название · описание»`);
    const css = readFileSync(join(ROOT, 'web/src/brands', `${p.id}.css`), 'utf8');
    for (const v of vars) assert.match(css, new RegExp(`--brand-${v}:`), `${p.id}: нет --brand-${v}`);
  }
});

// Тот же список, что у проверки дизайн-кита (nurtech-sayt, nurtech-check.mjs: OVERUSED_FONTS).
const OVERUSED = ['Inter', 'Roboto', 'Open Sans', 'Poppins', 'Montserrat', 'Playfair Display', 'Space Grotesk', 'Lato', 'Nunito', 'Arial', 'Helvetica'];

test('пресеты не берут заезженные шрифты (список дизайн-кита)', () => {
  for (const p of presets()) {
    const css = readFileSync(join(ROOT, 'web/src/brands', `${p.id}.css`), 'utf8');
    for (const f of OVERUSED) assert.ok(!new RegExp(`['"]${f}( Variable)?['"]|fontsource(-variable)?/${f.toLowerCase().replace(/ /g, '-')}['"]`).test(css), `${p.id}: ${f}`);
  }
});

test('текст на кнопке и ссылки каждого пресета читаются (контраст от 4.5) в обеих темах', () => {
  for (const p of presets()) {
    const css = readFileSync(join(ROOT, 'web/src/brands', `${p.id}.css`), 'utf8');
    const v = (k) => new RegExp(`--brand-${k}:\\s*(#[0-9a-f]+);`, 'i').exec(css)[1];
    assert.ok(contrast(v('accent'), v('on-accent')) >= 4.5, `${p.id}: светлая`);
    assert.ok(contrast(v('accent-dark'), v('on-accent-dark')) >= 4.5, `${p.id}: тёмная`);
    const action = /--brand-action:\s*(#[0-9a-f]+);/i.exec(css)?.[1] ?? v('accent');
    const actionDark = /--brand-action-dark:\s*(#[0-9a-f]+);/i.exec(css)?.[1] ?? v('accent-dark');
    assert.ok(contrast(action, '#f2f2f5') >= 4.5, `${p.id}: ссылки на светлом`);
    assert.ok(contrast(actionDark, '#0e0e11') >= 4.5, `${p.id}: ссылки на тёмном`);
  }
});

test('свой акцент: ссылки на светлом и тёмном фоне доводятся до контраста 4.5', () => {
  const css = renderBrandCss('oasis', { accent: '#ffd400' });
  const v = (k) => new RegExp(`--brand-${k}:\\s*(#[0-9a-f]+);`).exec(css)[1];
  assert.equal(onAccent('#ffd400'), '#111114');
  assert.ok(contrast(v('action'), '#f2f2f5') >= 4.5);
  assert.ok(contrast(v('action-dark'), '#0e0e11') >= 4.5);
  assert.match(css, /@import '\.\/brands\/oasis\.css';/);
});

test('pick: одно имя — один пресет, никогда не базовый nurtech, разные имена расходятся', () => {
  assert.equal(pick('farm-shop'), pick('farm-shop'));
  const got = new Set(['farm-shop', 'gym-crm', 'shawarma', 'events', 'academy', 'tasks', 'visa-bot', 'hifz'].map((n) => pick(n)));
  assert.ok(!got.has('nurtech'));
  assert.ok(got.size >= 3);
});

test('set меняет brand.css и рисует иконку с первой буквой названия', () => {
  const dir = sandbox();
  try {
    assert.equal(setBrand(dir, 'ember', {}), 'Ш');
    assert.equal(current(dir), 'ember');
    const svg = readFileSync(join(dir, 'web/public/icon.svg'), 'utf8');
    assert.match(svg, /fill="#c8430c"/);
    assert.match(svg, />Ш<\/text>/);
    setBrand(dir, 'ink', { accent: '#0a7d5a' });
    assert.match(readFileSync(join(dir, 'web/public/icon.svg'), 'utf8'), /fill="#0a7d5a"/);
    assert.throws(() => setBrand(dir, 'nope', {}), /Нет пресета/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('иконка экранирует букву', () => {
  assert.match(renderIcon({ letter: '<', accent: '#3390ec', radius: 12 }), /&lt;/);
});
