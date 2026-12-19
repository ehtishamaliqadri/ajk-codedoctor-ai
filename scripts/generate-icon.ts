/**
 * AJK CodeDoctor AI — Deterministic Windows Application Icon Generator (.png & .ico)
 * Generates crisp multi-resolution (16, 32, 48, 256) Windows ICO + 256x256 PNG without external tools.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function renderIconPixels(size: number): Buffer {
  const pixels = Buffer.alloc(size * size * 4);
  const cx = size / 2;
  const cy = size / 2;
  const cornerRadius = size * 0.2;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const nx = x / size;
      const ny = y / size;

      // Rounded square mask
      const dx = Math.max(0, Math.abs(x + 0.5 - cx) - (size / 2 - cornerRadius));
      const dy = Math.max(0, Math.abs(y + 0.5 - cy) - (size / 2 - cornerRadius));
      const dist = Math.hypot(dx, dy);

      if (dist > cornerRadius) {
        pixels[idx] = 0;
        pixels[idx + 1] = 0;
        pixels[idx + 2] = 0;
        pixels[idx + 3] = 0;
        continue;
      }

      // Deep slate background gradient (#0F172A -> #1E293B)
      let r = Math.round(15 + ny * 15);
      let g = Math.round(23 + ny * 18);
      let b = Math.round(42 + ny * 26);
      const a = dist > cornerRadius - 1 ? Math.round((cornerRadius - dist) * 255) : 255;

      // Subtle inner cobalt border ring
      const edgeDist = Math.min(x, y, size - 1 - x, size - 1 - y);
      if (edgeDist >= size * 0.04 && edgeDist <= size * 0.06 && dist <= cornerRadius - 2) {
        r = 37;
        g = 99;
        b = 235;
      }

      // Shield emblem silhouette in center
      const sx = Math.abs(nx - 0.5);
      const inShieldTop = ny >= 0.2 && ny <= 0.54 && sx <= 0.24;
      const inShieldBottom = ny > 0.54 && ny <= 0.8 && sx <= 0.24 * (1 - (ny - 0.54) / 0.27);
      if (inShieldTop || inShieldBottom) {
        // Cobalt shield fill (#1D4ED8 -> #2563EB)
        r = 29;
        g = 78;
        b = Math.round(216 + (0.8 - ny) * 30);

        // Crisp white medical-code cross / bracket mark inside shield
        const inVertBar = Math.abs(nx - 0.5) <= 0.036 && ny >= 0.34 && ny <= 0.62;
        const inHorizBar = Math.abs(ny - 0.48) <= 0.036 && Math.abs(nx - 0.5) <= 0.125;
        if (inVertBar || inHorizBar) {
          r = 248;
          g = 250;
          b = 252;
        }
      }

      pixels[idx] = r;
      pixels[idx + 1] = g;
      pixels[idx + 2] = b;
      pixels[idx + 3] = Math.max(0, Math.min(255, a));
    }
  }
  return pixels;
}

function encodePng(size: number): Buffer {
  const rgba = renderIconPixels(size);
  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);
  for (let y = 0; y < size; y++) {
    raw[y * stride] = 0; // filter type 0
    rgba.copy(raw, y * stride + 1, y * size * 4, (y + 1) * size * 4);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function encodeIco(sizes: number[]): Buffer {
  const images = sizes.map((s) => ({ size: s, png: encodePng(s) }));
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // ICO type
  header.writeUInt16LE(images.length, 4);

  const dirEntries: Buffer[] = [];
  let offset = 6 + images.length * 16;

  for (const img of images) {
    const entry = Buffer.alloc(16);
    entry[0] = img.size >= 256 ? 0 : img.size;
    entry[1] = img.size >= 256 ? 0 : img.size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4); // planes
    entry.writeUInt16LE(32, 6); // bpp
    entry.writeUInt32LE(img.png.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += img.png.length;
  }

  return Buffer.concat([header, ...dirEntries, ...images.map((i) => i.png)]);
}

const buildDir = path.resolve(process.cwd(), 'build');
fs.mkdirSync(buildDir, { recursive: true });
fs.writeFileSync(path.join(buildDir, 'icon.png'), encodePng(512));
fs.writeFileSync(path.join(buildDir, 'icon-256.png'), encodePng(256));
fs.writeFileSync(path.join(buildDir, 'icon.ico'), encodeIco([16, 32, 48, 256]));

const brandDir = path.resolve(process.cwd(), 'public', 'brand');
fs.mkdirSync(brandDir, { recursive: true });

const shieldMarkLight = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 52" width="240" height="52" fill="none">
  <rect x="2" y="4" width="44" height="44" rx="11" fill="#0F172A"/>
  <rect x="4" y="6" width="40" height="40" rx="9" stroke="#2563EB" stroke-width="1.5"/>
  <path d="M24 12L35 16.5V26.5C35 33.2 30.2 38.6 24 41C17.8 38.6 13 33.2 13 26.5V16.5L24 12Z" fill="#2563EB"/>
  <rect x="22.3" y="19" width="3.4" height="14" rx="1" fill="#F8FAFC"/>
  <rect x="17" y="24.3" width="14" height="3.4" rx="1" fill="#F8FAFC"/>
  <text x="56" y="26" font-family="Inter, system-ui, -apple-system, sans-serif" font-size="16" font-weight="700" fill="#0F172A" letter-spacing="-0.3">AJK CodeDoctor AI</text>
  <text x="56" y="40" font-family="Inter, system-ui, -apple-system, sans-serif" font-size="10.5" font-weight="500" fill="#64748B">Code &amp; Website Security Platform</text>
</svg>`;

const shieldMarkDark = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 52" width="240" height="52" fill="none">
  <rect x="2" y="4" width="44" height="44" rx="11" fill="#1E293B"/>
  <rect x="4" y="6" width="40" height="40" rx="9" stroke="#3B82F6" stroke-width="1.5"/>
  <path d="M24 12L35 16.5V26.5C35 33.2 30.2 38.6 24 41C17.8 38.6 13 33.2 13 26.5V16.5L24 12Z" fill="#2563EB"/>
  <rect x="22.3" y="19" width="3.4" height="14" rx="1" fill="#F8FAFC"/>
  <rect x="17" y="24.3" width="14" height="3.4" rx="1" fill="#F8FAFC"/>
  <text x="56" y="26" font-family="Inter, system-ui, -apple-system, sans-serif" font-size="16" font-weight="700" fill="#F8FAFC" letter-spacing="-0.3">AJK CodeDoctor AI</text>
  <text x="56" y="40" font-family="Inter, system-ui, -apple-system, sans-serif" font-size="10.5" font-weight="500" fill="#94A3B8">Code &amp; Website Security Platform</text>
</svg>`;

const desktopIconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128" fill="none">
  <rect x="4" y="4" width="120" height="120" rx="26" fill="#0F172A"/>
  <rect x="9" y="9" width="110" height="110" rx="22" stroke="#2563EB" stroke-width="3"/>
  <path d="M64 25L94 37.5V65C94 83.2 81.2 98.4 64 105C46.8 98.4 34 83.2 34 65V37.5L64 25Z" fill="#2563EB"/>
  <rect x="59" y="44" width="10" height="38" rx="2.5" fill="#F8FAFC"/>
  <rect x="45" y="58" width="38" height="10" rx="2.5" fill="#F8FAFC"/>
</svg>`;

const ogShareCardSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630" fill="none">
  <rect width="1200" height="630" fill="#090D16"/>
  <rect x="48" y="48" width="1104" height="534" rx="24" fill="#0F172A" stroke="#1E293B" stroke-width="2"/>
  <rect x="96" y="108" width="84" height="84" rx="20" fill="#1E293B" stroke="#2563EB" stroke-width="2"/>
  <path d="M138 124L160 133V153C160 166.5 150.6 177.8 138 182.5C125.4 177.8 116 166.5 116 153V133L138 124Z" fill="#2563EB"/>
  <rect x="134.5" y="138" width="7" height="27" rx="1.5" fill="#F8FAFC"/>
  <rect x="124.5" y="148" width="27" height="7" rx="1.5" fill="#F8FAFC"/>
  <text x="96" y="256" font-family="Inter, system-ui, sans-serif" font-size="52" font-weight="800" fill="#F8FAFC">AJK CodeDoctor AI</text>
  <text x="96" y="314" font-family="Inter, system-ui, sans-serif" font-size="26" font-weight="500" fill="#94A3B8">Source Code Static Diagnostics &amp; Website Security Platform</text>
  <text x="96" y="388" font-family="Inter, system-ui, sans-serif" font-size="20" font-weight="500" fill="#CBD5E1">PHP / Laravel / Python / JS / HTML / CSS  •  Authorized TLS &amp; Header Audit  •  Desktop App</text>
  <text x="96" y="516" font-family="Inter, system-ui, sans-serif" font-size="18" font-weight="600" fill="#60A5FA">Created &amp; Developed by Ehtisham Ali Qadri</text>
</svg>`;

fs.writeFileSync(path.join(brandDir, 'logo-light.svg'), shieldMarkLight);
fs.writeFileSync(path.join(brandDir, 'logo-dark.svg'), shieldMarkDark);
fs.writeFileSync(path.join(brandDir, 'desktop-icon.svg'), desktopIconSvg);
fs.writeFileSync(path.join(brandDir, 'og-share-card.svg'), ogShareCardSvg);

console.log('Generated build/icon.png, build/icon.ico, and public/brand SVG assets successfully.');

