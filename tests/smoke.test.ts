import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';

describe('toolchain', () => {
  it('loads chess.js', () => {
    expect(new Chess().moves()).toHaveLength(20);
  });
});
