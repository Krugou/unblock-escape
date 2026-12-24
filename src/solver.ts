import { SIZE, isSolved, occupancy, slideRange, type Block, type Move } from './puzzle.ts';

/** Positions packed as base-6 digits; 13 blocks fit easily within a double's 53 bits. */
const encode = (pos: number[]) => pos.reduce((key, p) => key * SIZE + p, 0);

function decode(key: number, count: number): number[] {
  const pos = new Array<number>(count);
  for (let i = count - 1; i >= 0; i--) {
    pos[i] = key % SIZE;
    key = Math.floor(key / SIZE);
  }
  return pos;
}

function neighbours(blocks: Block[], pos: number[], visit: (key: number, move: Move) => void) {
  const grid = occupancy(blocks, pos);
  const next = pos.slice();
  for (let i = 0; i < blocks.length; i++) {
    const { min, max } = slideRange(blocks, pos, i, grid);
    for (let to = min; to <= max; to++) {
      if (to === pos[i]) continue;
      next[i] = to;
      visit(encode(next), { block: i, to });
    }
    next[i] = pos[i];
  }
}

/** Shortest solution, where sliding one block any distance is one move. Null if unsolvable. */
export function solve(blocks: Block[], start: number[]): Move[] | null {
  const first = encode(start);
  const from = new Map<number, { prev: number; move: Move } | null>([[first, null]]);
  const queue = [first];
  for (let head = 0; head < queue.length; head++) {
    const key = queue[head];
    const pos = decode(key, blocks.length);
    if (isSolved(pos)) {
      const path: Move[] = [];
      for (let s = from.get(key); s; s = from.get(s.prev)) path.push(s.move);
      return path.reverse();
    }
    neighbours(blocks, pos, (next, move) => {
      if (from.has(next)) return;
      from.set(next, { prev: key, move });
      queue.push(next);
    });
  }
  return null;
}

/** The position farthest from any solution among all those reachable from `start`. */
export function hardest(blocks: Block[], start: number[], cap: number): { pos: number[]; par: number } | null {
  const n = blocks.length;
  const first = encode(start);
  const dist = new Map<number, number>([[first, -1]]);
  const all = [first];
  const queue: number[] = [];
  for (let head = 0; head < all.length; head++) {
    if (all.length > cap) return null;
    const pos = decode(all[head], n);
    if (isSolved(pos)) {
      dist.set(all[head], 0);
      queue.push(all[head]);
    }
    neighbours(blocks, pos, (next) => {
      if (dist.has(next)) return;
      dist.set(next, -1);
      all.push(next);
    });
  }
  if (!queue.length) return null;
  // Slides are reversible, so searching outward from the solved states gives true distances.
  for (let head = 0; head < queue.length; head++) {
    const d = dist.get(queue[head])! + 1;
    neighbours(blocks, decode(queue[head], n), (next) => {
      if (dist.get(next) !== -1) return;
      dist.set(next, d);
      queue.push(next);
    });
  }
  const last = queue[queue.length - 1];
  return { pos: decode(last, n), par: dist.get(last)! };
}
