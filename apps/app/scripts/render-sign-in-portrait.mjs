// Renders the invented player portrait shown on the sign-in cromo.
// Not a photo of anyone: a faceless, flat illustration drawn below.
//
// Usage: node apps/app/scripts/render-sign-in-portrait.mjs
// Output: apps/app/public/sign-in/portrait-hugo-serra.webp

import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const WIDTH = 560;
const HEIGHT = 600;
const WEBP_QUALITY = 82;

const out = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../public/sign-in/portrait-hugo-serra.webp"
);

const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0.25" y2="1">
      <stop offset="0" stop-color="#e8f1e4"/>
      <stop offset="0.55" stop-color="#b9d6c3"/>
      <stop offset="1" stop-color="#6fa58b"/>
    </linearGradient>
    <radialGradient id="halo" cx="0.5" cy="0.42" r="0.5">
      <stop offset="0" stop-color="#fffbe9" stop-opacity="0.95"/>
      <stop offset="0.55" stop-color="#fffbe9" stop-opacity="0.35"/>
      <stop offset="1" stop-color="#fffbe9" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="kit" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#1f5446"/>
      <stop offset="1" stop-color="#0e2f27"/>
    </linearGradient>
    <linearGradient id="skin" x1="0.15" y1="0" x2="0.9" y2="1">
      <stop offset="0" stop-color="#e0a985"/>
      <stop offset="0.6" stop-color="#c98a66"/>
      <stop offset="1" stop-color="#a86d4e"/>
    </linearGradient>
    <linearGradient id="neck" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#8f5a40"/>
      <stop offset="1" stop-color="#b9805d"/>
    </linearGradient>
    <linearGradient id="hair" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#2b2420"/>
      <stop offset="1" stop-color="#120f0d"/>
    </linearGradient>
    <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0b241d" stop-opacity="0"/>
      <stop offset="1" stop-color="#0b241d" stop-opacity="0.55"/>
    </linearGradient>
    <pattern id="stripes" width="34" height="34" patternUnits="userSpaceOnUse" patternTransform="rotate(8)">
      <rect width="34" height="34" fill="none"/>
      <rect width="14" height="34" fill="#ffffff" fill-opacity="0.045"/>
    </pattern>
    <filter id="grain" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7"/>
      <feColorMatrix values="0 0 0 0 0.1  0 0 0 0 0.12  0 0 0 0 0.1  0 0 0 0.55 0"/>
    </filter>
    <clipPath id="frame"><rect width="${WIDTH}" height="${HEIGHT}"/></clipPath>
  </defs>

  <g clip-path="url(#frame)">
    <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#sky)"/>

    <!-- floodlight beams -->
    <g fill="#ffffff" fill-opacity="0.10">
      <polygon points="-40,0 120,0 330,420 170,520"/>
      <polygon points="470,0 600,0 600,120 390,470"/>
    </g>

    <!-- pitch markings behind the player -->
    <g fill="none" stroke="#ffffff" stroke-opacity="0.38" stroke-width="3">
      <circle cx="280" cy="470" r="250"/>
      <line x1="-20" y1="470" x2="580" y2="470"/>
    </g>
    <circle cx="280" cy="300" r="260" fill="url(#halo)"/>

    <!-- bokeh -->
    <g fill="#ffffff">
      <circle cx="78" cy="96" r="22" fill-opacity="0.32"/>
      <circle cx="126" cy="162" r="10" fill-opacity="0.4"/>
      <circle cx="470" cy="84" r="28" fill-opacity="0.26"/>
      <circle cx="512" cy="168" r="12" fill-opacity="0.34"/>
      <circle cx="430" cy="38" r="8" fill-opacity="0.4"/>
      <circle cx="40" cy="250" r="14" fill-opacity="0.22"/>
    </g>

    <g transform="translate(280 ${HEIGHT}) scale(1.12) translate(-280 -${HEIGHT})">
    <!-- body -->
    <path d="M10 ${HEIGHT} C 14 530 70 488 170 466 L 390 466 C 490 488 548 530 552 ${HEIGHT} Z" fill="url(#kit)"/>
    <path d="M10 ${HEIGHT} C 14 530 70 488 170 466 L 390 466 C 490 488 548 530 552 ${HEIGHT} Z" fill="url(#stripes)"/>
    <!-- sash -->
    <path d="M118 478 L 188 462 L 470 ${HEIGHT} L 360 ${HEIGHT} Z" fill="#efe8d4" fill-opacity="0.92"/>
    <!-- rim light on the shoulder -->
    <path d="M390 466 C 490 488 548 530 552 ${HEIGHT}" fill="none" stroke="#bfe5d0" stroke-opacity="0.55" stroke-width="4" stroke-linecap="round"/>

    <!-- neck -->
    <path d="M234 380 L 234 440 C 234 470 330 470 330 440 L 330 392 Z" fill="url(#neck)"/>
    <!-- collar -->
    <path d="M218 450 C 236 478 330 478 348 450 L 372 470 C 330 520 236 520 190 470 Z" fill="#efe8d4"/>
    <path d="M234 454 C 250 484 316 484 332 454 C 316 470 250 470 234 454 Z" fill="#c9bf9f"/>

    <!-- ears -->
    <ellipse cx="204" cy="318" rx="16" ry="26" fill="#b87a58"/>
    <ellipse cx="360" cy="318" rx="16" ry="26" fill="#a96e4e"/>

    <!-- head -->
    <path d="M206 300 C 206 214 240 180 284 180 C 330 180 362 214 362 300 C 362 372 330 414 284 414 C 238 414 206 372 206 300 Z" fill="url(#skin)"/>
    <!-- face shade, right side -->
    <path d="M300 190 C 346 196 366 250 362 306 C 358 372 330 412 286 414 C 330 380 338 330 334 280 C 332 240 322 212 300 190 Z" fill="#7c4a33" fill-opacity="0.22"/>
    <!-- jaw shadow -->
    <path d="M222 360 C 240 408 330 420 350 356 C 340 400 306 424 284 424 C 252 424 228 400 222 360 Z" fill="#6b3f2b" fill-opacity="0.28"/>
    <!-- brow light -->
    <path d="M226 262 C 250 250 316 250 340 262 C 316 272 250 272 226 262 Z" fill="#f2c4a0" fill-opacity="0.22"/>

    <!-- hair -->
    <path d="M200 304 C 192 214 236 168 288 170 C 338 172 372 214 366 304 C 358 268 346 246 326 238 C 296 252 250 252 226 238 C 210 252 202 274 200 304 Z" fill="url(#hair)"/>
    <path d="M232 214 C 262 194 312 196 340 222" fill="none" stroke="#6b5a4c" stroke-opacity="0.5" stroke-width="5" stroke-linecap="round"/>

    </g>

    <!-- grounding -->
    <rect y="${HEIGHT - 120}" width="${WIDTH}" height="120" fill="url(#floor)"/>
    <rect width="${WIDTH}" height="${HEIGHT}" filter="url(#grain)" opacity="0.35"/>
  </g>
</svg>`;

mkdirSync(dirname(out), { recursive: true });
await sharp(Buffer.from(svg))
  .webp({ quality: WEBP_QUALITY, effort: 6 })
  .toFile(out);
console.log(`wrote ${out}`);
