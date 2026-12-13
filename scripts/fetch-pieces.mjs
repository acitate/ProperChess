// Downloads the cburnett chess piece set (GPLv2+) from the Lichess repository
// into public/pieces/. Run once with `npm run fetch:pieces`; the files are committed.
import { mkdir, writeFile } from 'node:fs/promises';

const BASE = 'https://raw.githubusercontent.com/lichess-org/lila/master/public/piece/cburnett';
const OUT = new URL('../public/pieces/', import.meta.url);
const NAMES = ['w', 'b'].flatMap((c) => ['K', 'Q', 'R', 'B', 'N', 'P'].map((p) => `${c}${p}`));

await mkdir(OUT, { recursive: true });
for (const name of NAMES) {
  const res = await fetch(`${BASE}/${name}.svg`, { signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  const svg = await res.text();
  if (!svg.includes('<svg') || /<script|on\w+=/i.test(svg)) throw new Error(`${name}: unexpected content`);
  await writeFile(new URL(`${name}.svg`, OUT), svg);
  console.log(`${name}.svg  ${svg.length} bytes`);
}
