#!/usr/bin/env node
// 把站点实际引用到的 PNG/JPG 转成 WebP，并同步改写 HTML 与 data/*.json 中的引用。
// 用法：node scripts/optimize-images.mjs [--dry-run] [--prune]
//   --dry-run  只报告计划与预计体积，不落盘
//   --prune    转换后删除原图（原图仍在 git 历史里，可随时恢复）
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');
const PRUNE = args.includes('--prune');
const TEXT_FILES = ['index.html', 'works.html', 'experience.html', 'about.html'];
const DATA_DIR = path.join(ROOT, 'data');
const REF_RE = /(?:[\w\u4e00-\u9fa5@.-]+\/)*[\w\u4e00-\u9fa5@. -]+\.(?:png|jpe?g)/gi;

async function listTextFiles() {
  const dataFiles = (await fsp.readdir(DATA_DIR)).filter((f) => f.endsWith('.json')).map((f) => path.join('data', f));
  return [...TEXT_FILES, ...dataFiles];
}

const textFiles = await listTextFiles();
const contents = new Map();
for (const rel of textFiles) contents.set(rel, await fsp.readFile(path.join(ROOT, rel), 'utf8'));

const refs = new Set();
for (const text of contents.values()) {
  for (const m of text.matchAll(REF_RE)) {
    const ref = m[0];
    if (/^https?:/i.test(ref)) continue;
    if (ref.includes('://')) continue;
    refs.add(ref);
  }
}

const plan = [];
for (const ref of [...refs].sort()) {
  const src = path.join(ROOT, ref);
  try {
    const stat = await fsp.stat(src);
    const meta = await sharp(src).metadata();
    plan.push({ ref, src, bytes: stat.size, width: meta.width, height: meta.height, hasAlpha: Boolean(meta.hasAlpha) });
  } catch {
    console.log(`skip  ${ref}（文件不存在）`);
  }
}

let before = 0;
let after = 0;
const done = [];
for (const item of plan) {
  const outRef = item.ref.replace(/\.(png|jpe?g)$/i, '.webp');
  const outPath = path.join(ROOT, outRef);
  const pipeline = sharp(item.src).webp({
    quality: item.hasAlpha ? 90 : 82,
    alphaQuality: 100,
    effort: 6,
  });
  const buffer = await pipeline.toBuffer();
  before += item.bytes;
  after += buffer.length;
  done.push({ ...item, outRef, outPath, outBytes: buffer.length });
  console.log(
    `${DRY_RUN ? 'plan ' : 'write'} ${item.ref}  ${(item.bytes / 1024).toFixed(0)} KB -> ${(buffer.length / 1024).toFixed(0)} KB  (${item.width}x${item.height}${item.hasAlpha ? ', alpha' : ''})`,
  );
  if (!DRY_RUN) {
    await fsp.writeFile(outPath, buffer);
  }
}

if (!DRY_RUN) {
  for (const [rel, text] of contents) {
    let next = text;
    for (const item of done) {
      next = next.split(item.ref).join(item.outRef);
    }
    if (next !== text) {
      await fsp.writeFile(path.join(ROOT, rel), next);
      console.log(`refs  ${rel}`);
    }
  }
  if (PRUNE) {
    for (const item of done) {
      await fsp.unlink(item.src);
      console.log(`prune ${item.ref}`);
    }
  }
}

console.log(
  `\n合计 ${done.length} 张：${(before / 1048576).toFixed(2)} MB -> ${(after / 1048576).toFixed(2)} MB（省 ${((1 - after / before) * 100).toFixed(1)}%）`,
);
