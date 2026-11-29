// render.mjs — turns poster.html into the one 1024x1024 image for 28 Nov 2026.
//
// What it does, in order:
//   1. Renders poster.html with headless Chrome and screenshots it at 1024x1024.
//   2. If Chrome cannot run here, falls back to the pre-rendered entry.png
//      shipped in this repo (same bytes the author produced with Chrome).
//   3. Inspects the PNG byte by byte (signature, IHDR size, chunk CRCs,
//      IDAT/IEND presence, file size) and refuses to ship a bad image.
//   4. Copies the verified PNG to $MAKEFUN_OUTPUT_DIR/entry.png
//      (default ./output) and prints a short report.
//
// Run:  MAKEFUN_OUTPUT_DIR=./output node render.mjs
// Needs: node >= 20. No npm dependencies. Chrome is optional (fallback).

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const POSTER = join(HERE, 'poster.html');
const SHIPPED = join(HERE, 'entry.png');
const WANT_W = 1024;
const WANT_H = 1024;
const MAX_BYTES = 1024 * 1024;

// ---------------------------------------------------------------- CRC-32
// Standard IEEE polynomial, built once at startup.
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32Of(bytes) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

// ------------------------------------------------------------ PNG reading
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);

function readPngFacts(buf) {
  const problems = [];
  if (buf.length < 8 || !buf.subarray(0, 8).equals(PNG_SIG)) {
    problems.push('bad PNG signature');
    return { problems };
  }
  let off = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colourType = 0;
  let sawIdat = false;
  let sawIend = false;
  let sawIhdr = false;
  while (off + 8 <= buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const dataStart = off + 8;
    const dataEnd = dataStart + len;
    const crcStart = dataEnd;
    if (dataEnd + 4 > buf.length) { problems.push(`chunk ${type} overruns file`); break; }
    const storedCrc = buf.readUInt32BE(crcStart);
    const calcCrc = crc32Of(buf.subarray(off + 4, dataEnd));
    if (storedCrc !== calcCrc) problems.push(`chunk ${type} CRC mismatch`);
    if (type === 'IHDR') {
      sawIhdr = true;
      width = buf.readUInt32BE(dataStart);
      height = buf.readUInt32BE(dataStart + 4);
      bitDepth = buf[dataStart + 8];
      colourType = buf[dataStart + 9];
    } else if (type === 'IDAT') {
      sawIdat = true;
    } else if (type === 'IEND') {
      sawIend = true;
      break;
    }
    off = crcStart + 4;
  }
  if (!sawIhdr) problems.push('no IHDR chunk');
  if (!sawIdat) problems.push('no IDAT chunk');
  if (!sawIend) problems.push('no IEND chunk');
  if (width !== WANT_W || height !== WANT_H) {
    problems.push(`size is ${width}x${height}, want ${WANT_W}x${WANT_H}`);
  }
  if (bitDepth !== 8) problems.push(`bit depth is ${bitDepth}, want 8`);
  if (colourType !== 2 && colourType !== 6) {
    problems.push(`colour type is ${colourType}, want 2 (RGB) or 6 (RGBA)`);
  }
  if (buf.length > MAX_BYTES) problems.push(`file is ${buf.length} bytes, over 1 MiB`);
  return {
    problems, width, height, bitDepth, colourType, sawIdat, sawIend,
  };
}

function sha256Hex(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

// ------------------------------------------------------------ Chrome shot
function findChromeBinary() {
  const candidates = [
    process.env.CHROME_HEADLESS_SHELL,
    '/home/hatch/workspace/makefun/chrome-headless-shell-linux64/chrome-headless-shell',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
  ].filter(Boolean);
  for (const c of candidates) {
    if (existsSync(c)) return c;
  }
  return null;
}

function snapWithChrome(posterPath, shotPath) {
  const bin = findChromeBinary();
  if (!bin) return { ok: false, why: 'no Chrome binary found' };
  const args = [
    '--headless',
    '--disable-gpu',
    '--no-sandbox',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    '--window-size=1024,1024',
    `--screenshot=${shotPath}`,
    `file://${posterPath}`,
  ];
  const run = spawnSync(bin, args, { encoding: 'utf8', timeout: 60000 });
  if (run.error) return { ok: false, why: `Chrome failed to start: ${run.error.message}` };
  if (run.status !== 0) {
    return { ok: false, why: `Chrome exited ${run.status}: ${(run.stderr || '').slice(0, 300)}` };
  }
  if (!existsSync(shotPath)) return { ok: false, why: 'Chrome exited 0 but wrote no screenshot' };
  return { ok: true, binary: bin };
}

// ------------------------------------------------------------------- main
function main() {
  const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR || join(HERE, 'output'));
  const outPath = join(outDir, 'entry.png');
  const tmpShot = join(HERE, '.shot-tmp.png');

  if (!existsSync(POSTER)) {
    console.error('missing poster.html next to render.mjs');
    process.exit(1);
  }

  let source = null;
  let via = '';
  const shot = snapWithChrome(POSTER, tmpShot);
  if (shot.ok) {
    source = readFileSync(tmpShot);
    via = `headless Chrome (${shot.binary})`;
  } else {
    console.log(`Chrome screenshot unavailable (${shot.why}); using shipped entry.png`);
    if (!existsSync(SHIPPED)) {
      console.error('no Chrome and no shipped entry.png — nothing to deliver');
      process.exit(1);
    }
    source = readFileSync(SHIPPED);
    via = 'shipped entry.png (fallback)';
  }

  const facts = readPngFacts(source);
  if (facts.problems.length > 0) {
    console.error('PNG failed inspection:');
    for (const p of facts.problems) console.error(`  - ${p}`);
    process.exit(1);
  }

  mkdirSync(outDir, { recursive: true });
  writeFileSync(outPath, source);
  const again = readFileSync(outPath);
  if (!again.equals(source)) {
    console.error('output bytes differ from inspected bytes — aborting');
    process.exit(1);
  }

  const kb = (source.length / 1024).toFixed(1);
  console.log('OK — 28 November 2026 in one picture');
  console.log(`  rendered via : ${via}`);
  console.log(`  image        : ${facts.width}x${facts.height}, ${facts.bitDepth}-bit, colour ${facts.colourType}, ${kb} KiB`);
  console.log(`  sha256       : ${sha256Hex(source)}`);
  console.log(`  wrote        : ${outPath}`);
}

main();
