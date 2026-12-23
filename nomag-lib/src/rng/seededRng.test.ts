import { describe, expect, it } from 'vitest';
import { createSeededRng, getDailyChallengeSeed } from './seededRng';

describe('createSeededRng', () => {
  it('formats the daily challenge seed as DDMMYYYY', () => {
    expect(getDailyChallengeSeed(new Date(2026, 0, 5))).toBe('05012026');
    expect(getDailyChallengeSeed(new Date(2026, 11, 16))).toBe('16122026');
  });
  it('produces strictly identical sequences for the same string seed', () => {
    const a = createSeededRng('été-2026');
    const b = createSeededRng('été-2026');
    const seqA = Array.from({ length: 50 }, () => a.next());
    const seqB = Array.from({ length: 50 }, () => b.next());
    expect(seqA).toEqual(seqB);
  });

  it('produces distinct sequences for different seeds', () => {
    const a = createSeededRng('seed-1');
    const b = createSeededRng('seed-2');
    const seqA = Array.from({ length: 10 }, () => a.int(0, 100000));
    const seqB = Array.from({ length: 10 }, () => b.int(0, 100000));
    expect(seqA).not.toEqual(seqB);
  });

  it('isolates forked child generators regardless of parent consumption', () => {
    const parent1 = createSeededRng('mag-42');
    const parent2 = createSeededRng('mag-42');
    // Consume random numbers from parent1 before forking
    parent1.next();
    parent1.next();
    const child1 = parent1.fork('page:3');
    const child2 = parent2.fork('page:3');
    expect(Array.from({ length: 15 }, () => child1.int(1, 9))).toEqual(
      Array.from({ length: 15 }, () => child2.int(1, 9))
    );
  });

  it('shuffles deterministically without mutating input array', () => {
    const source = [1, 2, 3, 4, 5, 6, 7, 8, 9];
    const r1 = createSeededRng('shuffle-test');
    const r2 = createSeededRng('shuffle-test');
    const s1 = r1.shuffle(source);
    const s2 = r2.shuffle(source);
    expect(source).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(s1).toEqual(s2);
    expect([...s1].sort((x, y) => x - y)).toEqual(source);
  });
});
