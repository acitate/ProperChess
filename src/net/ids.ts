const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

/** Random lowercase letters and digits from the browser's secure generator. */
export function randomToken(length: number): string {
  let out = '';
  while (out.length < length) {
    for (const b of crypto.getRandomValues(new Uint8Array(length))) {
      // 252 is the largest multiple of 36 that fits in a byte; skipping bytes
      // above it keeps every character equally likely.
      if (b < 252 && out.length < length) out += ALPHABET[b % 36];
    }
  }
  return out;
}

export const PEER_ID_PREFIX = 'properchess-';

/** The host's id on the signaling server: long and random to avoid collisions. */
export function newHostPeerId(): string {
  return PEER_ID_PREFIX + randomToken(12);
}

export function isHostPeerId(x: unknown): x is string {
  return typeof x === 'string' && /^properchess-[a-z0-9]{12}$/.test(x);
}
