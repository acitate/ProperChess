import { describe, expect, it } from 'vitest';
import { createClocks, remainingAt, switchTo, tick } from '../../src/engine/clocks';

describe('clocks', () => {
  it('charges only the running side', () => {
    let c = switchTo(createClocks(1000), 'w', 0);
    c = tick(c, 300);
    expect(c.remaining).toEqual({ w: 700, b: 1000 });
    c = switchTo(c, 'b', 500);
    expect(c.remaining).toEqual({ w: 500, b: 1000 });
    expect(remainingAt(c, 'b', 650)).toBe(850);
    expect(remainingAt(c, 'w', 650)).toBe(500);
  });

  it('stops at zero without ending anything', () => {
    let c = switchTo(createClocks(1000), 'w', 0);
    c = tick(c, 5000);
    expect(c.remaining.w).toBe(0);
    expect(c.running).toBe('w');
  });

  it('stops all clocks with null', () => {
    let c = switchTo(createClocks(1000), 'w', 0);
    c = switchTo(c, null, 100);
    expect(remainingAt(c, 'w', 10_000)).toBe(900);
  });
});
