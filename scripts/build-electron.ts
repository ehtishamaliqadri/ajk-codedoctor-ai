/**
 * AJK CodeDoctor AI — Electron Main & Preload Bundle Script
 * Compiles electron/main.ts and electron/preload.ts into dist-electron/ via esbuild.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import esbuild from 'esbuild';

const root = process.cwd();
const outDir = path.join(root, 'dist-electron');
fs.mkdirSync(outDir, { recursive: true });

const iconPng = path.join(root, 'build', 'icon.png');
const iconIco = path.join(root, 'build', 'icon.ico');
if (!fs.existsSync(iconPng) || !fs.existsSync(iconIco)) {
  execFileSync(process.execPath, [path.join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs'), path.join(root, 'scripts', 'generate-icon.ts')], {
    stdio: 'inherit',
  });
}

await esbuild.build({
  entryPoints: [path.join(root, 'electron', 'main.ts')],
  outfile: path.join(outDir, 'main.cjs'),
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  external: ['electron'],
  define: { 'import.meta.url': '""' },
  sourcemap: false,
  minify: false,
});

await esbuild.build({
  entryPoints: [path.join(root, 'electron', 'preload.ts')],
  outfile: path.join(outDir, 'preload.cjs'),
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  external: ['electron'],
  sourcemap: false,
  minify: false,
});

const wasmSrc = path.join(root, 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm');
const wasmDest = path.join(outDir, 'sql-wasm.wasm');
if (!fs.existsSync(wasmSrc)) {
  throw new Error(`Missing sql-wasm.wasm at ${wasmSrc}`);
}
fs.copyFileSync(wasmSrc, wasmDest);

console.log('Built dist-electron/main.cjs, dist-electron/preload.cjs, sql-wasm.wasm, and verified build icons successfully.');
