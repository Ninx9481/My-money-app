// Source of avatars.js (person pictures on the Debts pages). To rebuild, in an empty folder:
//   npm i @dicebear/core@11 @dicebear/styles esbuild
//   npx esbuild avatars-entry.mjs --bundle --minify --format=iife --target=es2019 --legal-comments=none --outfile=avatars.js
// then put the licence header back on top (see avatars.js) and bump VERSION in sw.js.
import { Avatar, Style } from '@dicebear/core/lite';
import jonna from '@dicebear/styles/jonna.json';
import kids from '@dicebear/styles/jonna-kids.json';
const S = {}, cache = new Map();
const style = k => S[k] || (S[k] = new Style(k === 'kids' ? kids : jonna));
// svg(seed, kids) → an SVG string; the same seed always gives the same face
window.LMAvatar = { svg(seed, kidsOn) {
  const key = (kidsOn ? 'k|' : 'a|') + seed;
  if (!cache.has(key)) { if (cache.size > 300) cache.clear(); cache.set(key, new Avatar(style(kidsOn ? 'kids' : 'jonna'), { seed: String(seed) }).toString()); }
  return cache.get(key);
} };
