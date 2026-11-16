#!/usr/bin/env node
/**
 * Derive the theme colours from a logo.
 *
 * The UI needs exactly one brand colour: `VITE_PRIMARY_COLOR`. Everything else
 * (hovers, borders, soft backgrounds, the deep navy used for headings) is
 * derived from it at runtime by `src/config/branding.config.ts`.
 *
 * This script reads the most common opaque colour out of an SVG logo and prints
 * the `.env` lines to paste. For PNG or JPEG logos, open the file in any image
 * editor or browser devtools colour picker instead — raster decoding is out of
 * scope for a zero-dependency script.
 *
 * Usage:
 *   node scripts/theme.mjs ../path/to/logo.svg
 *   node scripts/theme.mjs ../path/to/logo.svg --accent "#c9a227"
 *
 * Then rebuild the web image:
 *   docker compose build web && docker compose up -d web
 */

import { readFile } from "node:fs/promises";
import { basename, resolve } from "node:path";

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--"));
const accentArg = args.find((a) => a.startsWith("--accent"));
const accent = accentArg?.split("=")[1]?.replace(/^["']|["']$/g, "");

if (!file) {
  console.error("Usage: node scripts/theme.mjs <logo.svg> [--accent=#c9a227]");
  process.exit(1);
}

const path = resolve(process.cwd(), file);

if (!/\.svg$/i.test(path)) {
  console.error(
    `Unsupported file type: ${basename(path)}\n` +
      "This script reads SVG logos only. For PNG or JPEG, pick the dominant " +
      "colour with an image editor or a browser colour picker, then set " +
      "VITE_PRIMARY_COLOR by hand.",
  );
  process.exit(1);
}

const svg = await readFile(path, "utf8");

// Collect solid hex colours, ignoring white, near-white and transparent fills.
const counts = new Map();
for (const match of svg.matchAll(/#([0-9a-f]{6}|[0-9a-f]{3})\b/gi)) {
  const hex = normalize(match[1]);
  if (!hex) continue;
  const { r, g, b } = hexToRgb(hex);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  // Skip white, near-white and fully desaturated greys: they read as background.
  if (min > 235) continue;
  if (max - min < 12) continue;
  counts.set(hex, (counts.get(hex) ?? 0) + 1);
}

if (counts.size === 0) {
  console.error(
    `No usable brand colour found in ${basename(path)}.\n` +
      "The logo appears to use only white, greys or gradients. Set " +
      "VITE_PRIMARY_COLOR manually to the colour you want to lead with.",
  );
  process.exit(1);
}

const [primary] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];

function normalize(raw) {
  if (raw.length === 3) {
    return raw
      .split("")
      .map((c) => c + c)
      .join("")
      .toLowerCase();
  }
  return raw.toLowerCase();
}

function hexToRgb(hex) {
  const num = Number.parseInt(hex, 16);
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

console.log(`Logo:   ${basename(path)}`);
console.log(`Primary: ${primary.toUpperCase()}\n`);
console.log("Add to .env:");
console.log(`VITE_PRIMARY_COLOR=${primary}`);
console.log(`VITE_LOGO_URL=/assets/${basename(path)}`);
console.log(`VITE_BRAND_IMAGE_URL=/assets/${basename(path)}`);
if (accent) {
  console.log(`VITE_ACCENT_COLOR=${accent}`);
}
console.log("\nThen rebuild the web image:");
console.log("  docker compose build web && docker compose up -d web");