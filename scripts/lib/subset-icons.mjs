// Material Symbols 图标子集：显式保留「字母 + 连字输出字形」，关闭 GSUB 闭包，
// 这样 7 个图标只有几 KB，而默认的 rlig 闭包会把整套 6000+ 图标都带上（1.3 MB）。
import { createRequire } from 'node:module';
import fsp from 'node:fs/promises';
import * as fontkit from 'fontkit';
import fontverter from 'fontverter';

const require = createRequire(import.meta.url);

const HB_MEMORY_MODE_WRITABLE = 2;
const HB_SUBSET_SETS_GLYPH_INDEX = 0;
const HB_SUBSET_SETS_LAYOUT_FEATURE_TAG = 6;
const HB_SUBSET_FLAGS_NO_LAYOUT_CLOSURE = 0x00000200;

function hbTag(tag) {
  return tag.split('').reduce((acc, ch) => (acc << 8) + ch.charCodeAt(0), 0);
}

let wasmPromise;
async function loadWasm() {
  if (!wasmPromise) {
    wasmPromise = (async () => {
      const wasmPath = require.resolve('harfbuzzjs/dist/harfbuzz-subset.wasm');
      const { instance } = await WebAssembly.instantiate(await fsp.readFile(wasmPath));
      instance.exports._initialize();
      return instance.exports;
    })();
  }
  return wasmPromise;
}

function findGlyphIds(font, names) {
  const wanted = new Map(names.map((n) => [n, null]));
  for (let id = 0; id < font.numGlyphs; id += 1) {
    const glyphName = font.getGlyph(id).name;
    if (wanted.has(glyphName) && wanted.get(glyphName) === null) wanted.set(glyphName, id);
  }
  const missing = [...wanted].filter(([, id]) => id === null).map(([n]) => n);
  if (missing.length) throw new Error('字体里找不到这些图标字形：' + missing.join(', '));
  return [...wanted.values()];
}

export async function subsetIcons(woff2Buffer, iconNames) {
  const sfnt = await fontverter.convert(woff2Buffer, 'truetype');
  const font = fontkit.create(sfnt);
  const glyphIds = findGlyphIds(font, iconNames);
  const text = iconNames.join(' ');

  const wasm = await loadWasm();
  const heap = () => new Uint8Array(wasm.memory.buffer);

  const input = wasm.hb_subset_input_create_or_fail();
  if (input === 0) throw new Error('hb_subset_input_create_or_fail 失败');

  const fontBuffer = wasm.malloc(sfnt.byteLength);
  heap().set(new Uint8Array(sfnt), fontBuffer);
  const blob = wasm.hb_blob_create(fontBuffer, sfnt.byteLength, HB_MEMORY_MODE_WRITABLE, 0, 0);
  const face = wasm.hb_face_create(blob, 0);
  wasm.hb_blob_destroy(blob);

  const features = wasm.hb_subset_input_set(input, HB_SUBSET_SETS_LAYOUT_FEATURE_TAG);
  wasm.hb_set_clear(features);
  for (const tag of ['rlig', 'rclt']) wasm.hb_set_add(features, hbTag(tag));

  const flags = wasm.hb_subset_input_get_flags(input) | HB_SUBSET_FLAGS_NO_LAYOUT_CLOSURE;
  wasm.hb_subset_input_set_flags(input, flags);

  const unicodes = wasm.hb_subset_input_unicode_set(input);
  for (const ch of text) wasm.hb_set_add(unicodes, ch.codePointAt(0));

  const glyphs = wasm.hb_subset_input_set(input, HB_SUBSET_SETS_GLYPH_INDEX);
  for (const id of glyphIds) wasm.hb_set_add(glyphs, id);

  const subset = wasm.hb_subset_or_fail(face, input);
  wasm.hb_subset_input_destroy(input);
  if (subset === 0) throw new Error('hb_subset_or_fail 失败');

  const result = wasm.hb_face_reference_blob(subset);
  const offset = wasm.hb_blob_get_data(result, 0);
  const length = wasm.hb_blob_get_length(result);
  if (length === 0) throw new Error('子集结果为空');
  const outSfnt = Buffer.from(heap().subarray(offset, offset + length));

  wasm.hb_blob_destroy(result);
  wasm.hb_face_destroy(subset);
  wasm.hb_face_destroy(face);
  wasm.free(fontBuffer);

  return fontverter.convert(outSfnt, 'woff2');
}
