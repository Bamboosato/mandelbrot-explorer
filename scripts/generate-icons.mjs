import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT_DIR = process.cwd();
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const ICONS_DIR = path.join(PUBLIC_DIR, 'icons');

const BG_R = 9;
const BG_G = 9;
const BG_B = 11;

const PALETTE = {
  a: [0.5, 0.5, 0.5],
  b: [0.5, 0.5, 0.5],
  c: [1.0, 1.0, 1.0],
  d: [0.0, 0.1, 0.2],
};

// Build CRC32 lookup table for PNG chunk checksums
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);

  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);

  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePngRgba(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter type None
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    signature,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', compressed),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function encodeIcoWithPng(pngBuffer, width, height) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // icon type
  header.writeUInt16LE(1, 4); // image count

  const entry = Buffer.alloc(16);
  entry[0] = width >= 256 ? 0 : width;
  entry[1] = height >= 256 ? 0 : height;
  entry[2] = 0; // color palette
  entry[3] = 0; // reserved
  entry.writeUInt16LE(1, 4); // planes
  entry.writeUInt16LE(32, 6); // bpp
  entry.writeUInt32LE(pngBuffer.length, 8);
  entry.writeUInt32LE(6 + 16, 12); // image offset

  return Buffer.concat([header, entry, pngBuffer]);
}

function sampleCosinePalette(t) {
  const r = PALETTE.a[0] + PALETTE.b[0] * Math.cos(Math.PI * 2 * (PALETTE.c[0] * t + PALETTE.d[0]));
  const g = PALETTE.a[1] + PALETTE.b[1] * Math.cos(Math.PI * 2 * (PALETTE.c[1] * t + PALETTE.d[1]));
  const b = PALETTE.a[2] + PALETTE.b[2] * Math.cos(Math.PI * 2 * (PALETTE.c[2] * t + PALETTE.d[2]));
  return [
    Math.max(0, Math.min(1, r)) * 255,
    Math.max(0, Math.min(1, g)) * 255,
    Math.max(0, Math.min(1, b)) * 255,
  ];
}

function sampleMandelbrotPixel(cx, cy, maxIter) {
  // Quick cardioid & period-2 bulb interior skip
  const q = (cx - 0.25) * (cx - 0.25) + cy * cy;
  if (q * (q + (cx - 0.25)) <= 0.25 * cy * cy) {
    return [7, 13, 24];
  }
  if ((cx + 1.0) * (cx + 1.0) + cy * cy <= 0.0625) {
    return [7, 13, 24];
  }

  let zx = 0;
  let zy = 0;
  let zx2 = 0;
  let zy2 = 0;
  let iter = 0;

  while (zx2 + zy2 <= 256.0 && iter < maxIter) {
    zy = 2.0 * zx * zy + cy;
    zx = zx2 - zy2 + cx;
    zx2 = zx * zx;
    zy2 = zy * zy;
    iter += 1;
  }

  if (iter >= maxIter) {
    return [7, 13, 24];
  }

  const mag2 = zx2 + zy2;
  const logZn = Math.log(mag2) * 0.5;
  const nu = Math.log(logZn / Math.LN2) / Math.LN2;
  const smoothIter = iter + 1 - nu;

  const t = (smoothIter * 0.032 + 0.56) % 1;
  const [pr, pg, pb] = sampleCosinePalette(t);

  // Emphasize filament boundary glow while keeping outer areas calm
  const glow = Math.min(1, smoothIter / 24);
  const r = BG_R + (pr - BG_R) * glow;
  const g = BG_G + (pg - BG_G) * glow;
  const b = BG_B + (pb - BG_B) * glow;
  return [r, g, b];
}

function renderMandelbrotIcon(size, { centerRe, centerIm, scale, vignetteInner, vignetteOuter, maxIter = 160 }) {
  const rgba = Buffer.alloc(size * size * 4);
  const subOffsets = [0.25, 0.75];

  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      let accR = 0;
      let accG = 0;
      let accB = 0;

      for (const oy of subOffsets) {
        for (const ox of subOffsets) {
          const nx = ((px + ox) / size) * 2 - 1;
          const ny = (1 - (py + oy) / size) * 2 - 1;
          const cx = centerRe + nx * scale;
          const cy = centerIm + ny * scale;
          const [sr, sg, sb] = sampleMandelbrotPixel(cx, cy, maxIter);
          accR += sr;
          accG += sg;
          accB += sb;
        }
      }

      let r = accR * 0.25;
      let g = accG * 0.25;
      let b = accB * 0.25;

      // Radial vignette blending smoothly into #09090b
      const dx = ((px + 0.5) / size) * 2 - 1;
      const dy = ((py + 0.5) / size) * 2 - 1;
      const dist = Math.hypot(dx, dy);
      let fade = 1;
      if (dist > vignetteInner) {
        const u = Math.min(1, (dist - vignetteInner) / (vignetteOuter - vignetteInner));
        fade = 1 - u * u * (3 - 2 * u);
      }

      r = BG_R + (r - BG_R) * fade;
      g = BG_G + (g - BG_G) * fade;
      b = BG_B + (b - BG_B) * fade;

      const offset = (py * size + px) * 4;
      rgba[offset] = Math.round(Math.max(0, Math.min(255, r)));
      rgba[offset + 1] = Math.round(Math.max(0, Math.min(255, g)));
      rgba[offset + 2] = Math.round(Math.max(0, Math.min(255, b)));
      rgba[offset + 3] = 255;
    }
  }

  return encodePngRgba(size, size, rgba);
}

function buildFaviconSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <defs>
    <radialGradient id="bg" cx="50%" cy="50%" r="70%">
      <stop offset="0%" stop-color="#0c192c" />
      <stop offset="100%" stop-color="#09090b" />
    </radialGradient>
    <linearGradient id="accent" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#38bdf8" />
      <stop offset="55%" stop-color="#818cf8" />
      <stop offset="100%" stop-color="#fbbf24" />
    </linearGradient>
  </defs>
  <rect width="64" height="64" rx="14" fill="url(#bg)" />
  <circle cx="35" cy="32" r="14" fill="none" stroke="url(#accent)" stroke-width="2.75" />
  <circle cx="19.5" cy="32" r="6.5" fill="none" stroke="#38bdf8" stroke-width="2.5" />
  <circle cx="35" cy="17.5" r="3.5" fill="none" stroke="#fbbf24" stroke-width="2" />
  <circle cx="35" cy="46.5" r="3.5" fill="none" stroke="#fbbf24" stroke-width="2" />
  <circle cx="11.5" cy="32" r="2.2" fill="#38bdf8" />
</svg>
`;
}

function main() {
  fs.mkdirSync(ICONS_DIR, { recursive: true });

  const anyOptions = {
    centerRe: -0.58,
    centerIm: 0.0,
    scale: 1.42,
    vignetteInner: 0.68,
    vignetteOuter: 1.02,
    maxIter: 180,
  };

  const maskableOptions = {
    centerRe: -0.58,
    centerIm: 0.0,
    scale: 1.9,
    vignetteInner: 0.52,
    vignetteOuter: 0.78,
    maxIter: 180,
  };

  const outputs = [
    {
      file: path.join(ICONS_DIR, 'icon-192.png'),
      data: renderMandelbrotIcon(192, anyOptions),
    },
    {
      file: path.join(ICONS_DIR, 'icon-512.png'),
      data: renderMandelbrotIcon(512, anyOptions),
    },
    {
      file: path.join(ICONS_DIR, 'icon-maskable-192.png'),
      data: renderMandelbrotIcon(192, maskableOptions),
    },
    {
      file: path.join(ICONS_DIR, 'icon-maskable-512.png'),
      data: renderMandelbrotIcon(512, maskableOptions),
    },
    {
      file: path.join(PUBLIC_DIR, 'apple-touch-icon.png'),
      data: renderMandelbrotIcon(180, anyOptions),
    },
    {
      file: path.join(PUBLIC_DIR, 'favicon.ico'),
      data: encodeIcoWithPng(renderMandelbrotIcon(32, anyOptions), 32, 32),
    },
    {
      file: path.join(PUBLIC_DIR, 'favicon.svg'),
      data: Buffer.from(buildFaviconSvg(), 'utf8'),
    },
  ];

  for (const item of outputs) {
    fs.writeFileSync(item.file, item.data);
    const digest = crypto.createHash('sha256').update(item.data).digest('hex').slice(0, 8);
    console.log(`Generated ${path.relative(ROOT_DIR, item.file)} (${item.data.length} bytes, ${digest})`);
  }
}

main();
