/**
 * Programmatic PWA Icon Generator (Pure JS + Node zlib)
 * Generates beautiful, compliant 192x192 and 512x512 PNG and SVG icons.
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// CRC32 table & function for PNG chunk validation
const crcTable = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  crcTable[n] = c;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

// Write a PNG file from raw RGBA buffer
function writePNG(width, height, rgbaBuffer) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  
  // IHDR Chunk
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeInt32BE(width, 0);
  ihdrData.writeInt32BE(height, 4);
  ihdrData[8] = 8; // bit depth
  ihdrData[9] = 6; // color type (RGBA)
  ihdrData[10] = 0; // compression
  ihdrData[11] = 0; // filter
  ihdrData[12] = 0; // interlace
  const ihdrChunk = createChunk('IHDR', ihdrData);

  // IDAT Chunk (with filter byte 0 prepended to each scanline)
  const scanlineWidth = width * 4;
  const filteredData = Buffer.alloc(height * (scanlineWidth + 1));
  let destOffset = 0;
  let srcOffset = 0;
  for (let y = 0; y < height; y++) {
    filteredData[destOffset++] = 0; // Filter type 0 (None)
    rgbaBuffer.copy(filteredData, destOffset, srcOffset, srcOffset + scanlineWidth);
    destOffset += scanlineWidth;
    srcOffset += scanlineWidth;
  }
  const compressed = zlib.deflateSync(filteredData, { level: 9 });
  const idatChunk = createChunk('IDAT', compressed);

  // IEND Chunk
  const iendChunk = createChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
}

function createChunk(type, data) {
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, crcInput, crcBuf]);
}

// Mathematical layout generator for the app icon
// Theme: Dark charcoal (#18181b) with a glowing, stylized neon-orange (#ea580c) music note and chords
function generateIconBuffer(size, maskable = false) {
  const buf = Buffer.alloc(size * size * 4);
  const cx = size / 2;
  const cy = size / 2;
  
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      
      // Default Background: Deep dark zinc-900 (#09090b)
      let r = 9, g = 9, b = 11, a = 255;

      // Maskable padding: if not maskable, we can round the corners beautifully
      if (!maskable) {
        // Rounded square container (squircle)
        const cornerR = size * 0.2;
        const limitX = Math.abs(dx) - (cx - cornerR);
        const limitY = Math.abs(dy) - (cy - cornerR);
        if (limitX > 0 && limitY > 0) {
          const cornerDist = Math.sqrt(limitX * limitX + limitY * limitY);
          if (cornerDist > cornerR) {
            a = 0; // Transparent corner
          }
        }
      }

      if (a > 0) {
        // Draw deep orange radial glow in the center
        const glowRadius = size * 0.42;
        if (dist < glowRadius) {
          const glowFactor = Math.pow(1 - dist / glowRadius, 1.5);
          // Blend with orange glow (#ea580c: 234, 88, 12)
          r = Math.round(r + (234 - r) * glowFactor * 0.22);
          g = Math.round(g + (88 - g) * glowFactor * 0.22);
          b = Math.round(b + (12 - b) * glowFactor * 0.08);
        }

        // Draw a clean outer glowing circular ring
        const ringRadius = size * 0.36;
        const ringWidth = size * 0.02;
        const distToRing = Math.abs(dist - ringRadius);
        if (distToRing < ringWidth) {
          const ringFactor = 1 - distToRing / ringWidth;
          r = Math.round(r + (249 - r) * ringFactor * 0.4); // orange-500
          g = Math.round(g + (115 - g) * ringFactor * 0.4);
          b = Math.round(b + (22 - b) * ringFactor * 0.4);
        }

        // Draw Stylized Music Note + Chords
        // Note heads at (cx - size*0.1, cy + size*0.12) and (cx + size*0.08, cy + size*0.06)
        const note1X = cx - size * 0.12;
        const note1Y = cy + size * 0.12;
        const note2X = cx + size * 0.08;
        const note2Y = cy + size * 0.06;
        const noteHeadRadius = size * 0.07;

        const distToHead1 = Math.sqrt(Math.pow(x - note1X, 2) + Math.pow(y - note1Y, 2));
        const distToHead2 = Math.sqrt(Math.pow(x - note2X, 2) + Math.pow(y - note2Y, 2));

        const insideHead1 = distToHead1 < noteHeadRadius;
        const insideHead2 = distToHead2 < noteHeadRadius;

        // Note stems
        // Stem 1: goes up from note1X + noteHeadRadius*0.8, from note1Y down to cy - size*0.16
        // Stem 2: goes up from note2X + noteHeadRadius*0.8, from note2Y down to cy - size*0.22
        const stemWidth = Math.max(1.5, size * 0.02);
        const stem1X = note1X + noteHeadRadius * 0.5;
        const stem2X = note2X + noteHeadRadius * 0.5;

        const insideStem1 = (x >= stem1X && x < stem1X + stemWidth && y <= note1Y && y >= cy - size * 0.18);
        const insideStem2 = (x >= stem2X && x < stem2X + stemWidth && y <= note2Y && y >= cy - size * 0.24);

        // Note Flag (diagonal bar at top connecting stems)
        // From (stem1X, cy - size*0.18) to (stem2X, cy - size*0.24) with thickness size*0.06
        const flagSlope = ( (cy - size * 0.24) - (cy - size * 0.18) ) / (stem2X - stem1X);
        const expectedY = (cy - size * 0.18) + flagSlope * (x - stem1X);
        const insideFlag = (x >= stem1X && x <= stem2X + stemWidth && y >= expectedY - size * 0.06 && y <= expectedY + size * 0.02);

        if (insideHead1 || insideHead2 || insideStem1 || insideStem2 || insideFlag) {
          // Vivid neon orange/red color (#f97316: 249, 115, 22)
          r = 249;
          g = 115;
          b = 22;
        }

        // Adding miniature letter shapes "G" and "C" for music feel
        // Simple pixel-based shapes for C and G to look clean at any scale
        // G at top left, C at bottom right
        const sizeFactor = size / 192;
        
        // G shape centered around (cx - size*0.2, cy - size*0.2)
        const gCenterX = cx - size * 0.22;
        const gCenterY = cy - size * 0.22;
        const distToG = Math.sqrt(Math.pow(x - gCenterX, 2) + Math.pow(y - gCenterY, 2));
        if (Math.abs(distToG - size * 0.06) < size * 0.015) {
          // Circular arc, cut open at top-right
          const angle = Math.atan2(y - gCenterY, x - gCenterX);
          if (angle < -0.3 || angle > 0.3) {
            r = 250; g = 204; b = 21; // yellow-400
          }
        }
        // G crossbar
        if (x >= gCenterX && x <= gCenterX + size * 0.06 && Math.abs(y - gCenterY) < size * 0.01) {
          r = 250; g = 204; b = 21;
        }

        // C shape centered around (cx + size*0.22, cy + size*0.2)
        const cCenterX = cx + size * 0.22;
        const cCenterY = cy + size * 0.2;
        const distToC = Math.sqrt(Math.pow(x - cCenterX, 2) + Math.pow(y - cCenterY, 2));
        if (Math.abs(distToC - size * 0.05) < size * 0.015) {
          const angle = Math.atan2(y - cCenterY, x - cCenterX);
          if (angle > 0.6 || angle < -0.6) {
            r = 236; g = 72; b = 153; // pink-500
          }
        }
      }

      buf[idx] = r;
      buf[idx + 1] = g;
      buf[idx + 2] = b;
      buf[idx + 3] = a;
    }
  }
  return buf;
}

// Generate the beautiful PWA SVG
const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect width="512" height="512" rx="100" fill="#09090b"/>
  <circle cx="256" cy="256" r="215" fill="none" stroke="#ea580c" stroke-width="12" stroke-dasharray="16 24" opacity="0.4"/>
  <circle cx="256" cy="256" r="184" fill="none" stroke="#ea580c" stroke-width="10" opacity="0.6"/>
  <!-- Music note -->
  <g fill="#f97316">
    <!-- Note heads -->
    <ellipse cx="194" cy="317" rx="36" ry="28" transform="rotate(-15 194 317)" />
    <ellipse cx="297" cy="286" rx="36" ry="28" transform="rotate(-15 297 286)" />
    <!-- Stems -->
    <rect x="220" y="160" width="10" height="150" />
    <rect x="323" y="120" width="10" height="160" />
    <!-- Flag connecting bar -->
    <polygon points="220,160 323,120 333,120 333,150 220,190" />
  </g>
  <!-- Chords labels -->
  <text x="110" y="160" font-family="system-ui, -apple-system, sans-serif" font-size="54" font-weight="900" fill="#facc15" opacity="0.85">G</text>
  <text x="340" y="380" font-family="system-ui, -apple-system, sans-serif" font-size="54" font-weight="900" fill="#ec4899" opacity="0.85">C</text>
</svg>`;

const publicDir = path.join(__dirname, 'public');
const iconsDir = path.join(publicDir, 'icons');

if (!fs.existsSync(publicDir)) {
  fs.mkdirSync(publicDir);
}
if (!fs.existsSync(iconsDir)) {
  fs.mkdirSync(iconsDir);
}

// Write SVG icon
fs.writeFileSync(path.join(iconsDir, 'icon.svg'), svgContent, 'utf8');
console.log('SVG icon generated successfully!');

// Write PNG icons
const sizes = [192, 512];
sizes.forEach(size => {
  const standardBuffer = generateIconBuffer(size, false);
  const standardPng = writePNG(size, size, standardBuffer);
  fs.writeFileSync(path.join(iconsDir, `icon-${size}.png`), standardPng);
  console.log(`icon-${size}.png generated successfully!`);

  const maskableBuffer = generateIconBuffer(size, true);
  const maskablePng = writePNG(size, size, maskableBuffer);
  fs.writeFileSync(path.join(iconsDir, `icon-${size}-maskable.png`), maskablePng);
  console.log(`icon-${size}-maskable.png generated successfully!`);
});

console.log('All PWA icons generated successfully!');
