#!/usr/bin/env node
// 构建脚本：生成预编译 Tailwind CSS、自托管字体（含 Material Symbols 图标子集）与本地噪点纹理。
// 产物全部落在 assets/ 下，仓库本身保持"无构建即可预览"，Pages 直接发布这些产物。
// 用法：npm run build
import { execFileSync } from 'node:child_process';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { subsetIcons } from './lib/subset-icons.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PAGES = ['index', 'works', 'experience', 'about'];
const ASSETS = path.join(ROOT, 'assets');
const CSS_DIR = path.join(ASSETS, 'css');
const FONT_DIR = path.join(ASSETS, 'fonts');
const IMG_DIR = path.join(ASSETS, 'img');
const TAILWIND_CLI = path.join(ROOT, 'node_modules', 'tailwindcss', 'lib', 'cli.js');

const NOTO_SERIF = [
  ['400', 'normal'],
  ['700', 'normal'],
  ['400', 'italic'],
  ['700', 'italic'],
];
const SPACE_GROTESK = ['300', '400', '500', '600', '700'];

// 页面里实际用到的图标（ligature 名称）。新增图标时在这里补一行再跑 npm run build。
const BASE_ICONS = ['chevron_left', 'chevron_right', 'push_pin', 'favorite', 'visibility', 'campaign', 'graphic_eq'];

const NOISE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
  <filter id="noiseFilter">
    <feTurbulence type="fractalNoise" baseFrequency="0.65" numOctaves="3" stitchTiles="stitch"/>
  </filter>
  <rect width="100%" height="100%" filter="url(#noiseFilter)"/>
</svg>
`;

function fontFace(family, weight, style, file) {
  return `@font-face {
  font-family: '${family}';
  font-style: ${style};
  font-display: swap;
  font-weight: ${weight};
  src: url('../fonts/${file}') format('woff2');
}
`;
}

async function copyFont(pkg, file) {
  const src = path.join(ROOT, 'node_modules', pkg, 'files', file);
  await fsp.copyFile(src, path.join(FONT_DIR, file));
  return file;
}

async function collectIcons() {
  const icons = new Set(BASE_ICONS);
  const files = ['index.html', 'works.html', 'experience.html', 'about.html', 'server.js'];
  for (const name of files) {
    const text = await fsp.readFile(path.join(ROOT, name), 'utf8');
    for (const m of text.matchAll(/material-symbols-outlined[^>]*>\s*([a-z0-9_]+)\s*</g)) icons.add(m[1]);
  }
  const dataDir = path.join(ROOT, 'data');
  for (const name of await fsp.readdir(dataDir)) {
    if (!name.endsWith('.json')) continue;
    const text = await fsp.readFile(path.join(dataDir, name), 'utf8');
    for (const m of text.matchAll(/"(?:icon|图标)"\s*:\s*"([a-z0-9_]+)"/g)) icons.add(m[1]);
  }
  return [...icons].sort();
}

async function buildCss() {
  const input = path.join(ROOT, 'styles', 'input.css');
  await fsp.writeFile(input, '@tailwind base;\n@tailwind components;\n@tailwind utilities;\n');
  for (const page of PAGES) {
    const config = path.join(ROOT, 'styles', `tailwind.${page}.cjs`);
    const out = path.join(CSS_DIR, `${page}.css`);
    execFileSync(process.execPath, [TAILWIND_CLI, '-c', config, '-i', input, '-o', out, '--minify'], {
      cwd: ROOT,
      stdio: ['ignore', 'ignore', 'inherit'],
    });
    const { size } = await fsp.stat(out);
    console.log(`css   ${page.padEnd(11)} ${(size / 1024).toFixed(1)} KB`);
  }
}

async function buildFonts() {
  const faces = [];
  for (const [weight, style] of NOTO_SERIF) {
    const suffix = style === 'italic' ? 'italic' : 'normal';
    const file = await copyFont('@fontsource/noto-serif', `noto-serif-latin-${weight}-${suffix}.woff2`);
    faces.push(fontFace('Noto Serif', weight, style, file));
  }
  for (const weight of SPACE_GROTESK) {
    const file = await copyFont('@fontsource/space-grotesk', `space-grotesk-latin-${weight}-normal.woff2`);
    faces.push(fontFace('Space Grotesk', weight, 'normal', file));
  }

  const icons = await collectIcons();
  const source = await fsp.readFile(
    path.join(ROOT, 'node_modules/@fontsource-variable/material-symbols-outlined/files/material-symbols-outlined-latin-full-normal.woff2'),
  );
  const subset = await subsetIcons(source, icons);
  const iconFile = 'material-symbols-outlined-subset.woff2';
  await fsp.writeFile(path.join(FONT_DIR, iconFile), subset);
  faces.push(
    `@font-face {
  font-family: 'Material Symbols Outlined';
  font-style: normal;
  font-display: block;
  font-weight: 100 700;
  src: url('../fonts/${iconFile}') format('woff2-variations');
}
`,
  );
  // Google Fonts 的样式表除了 @font-face 还带这段类规则（font-family + liga），漏掉图标就会退化成文字。
  faces.push(
    `.material-symbols-outlined {
  font-family: 'Material Symbols Outlined';
  font-weight: normal;
  font-style: normal;
  font-size: 24px;
  line-height: 1;
  letter-spacing: normal;
  text-transform: none;
  display: inline-block;
  white-space: nowrap;
  word-wrap: normal;
  direction: ltr;
  font-feature-settings: 'liga';
  -webkit-font-feature-settings: 'liga';
  -webkit-font-smoothing: antialiased;
}
`,
  );

  await fsp.writeFile(
    path.join(CSS_DIR, 'fonts.css'),
    `/* 由 scripts/build.mjs 生成，请勿手改 */\n\n${faces.join('\n')}`,
  );
  console.log(`fonts icons=${icons.length} subset=${(subset.length / 1024).toFixed(1)} KB (${icons.join(', ')})`);
}

async function buildNoise() {
  await fsp.writeFile(path.join(IMG_DIR, 'noise.svg'), NOISE_SVG);
  console.log('img   noise.svg');
}

await fsp.mkdir(CSS_DIR, { recursive: true });
await fsp.mkdir(FONT_DIR, { recursive: true });
await fsp.mkdir(IMG_DIR, { recursive: true });
await buildCss();
await buildFonts();
await buildNoise();
