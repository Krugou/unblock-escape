/** Board rules. A layout never changes; only each block's position along its axis does. */

export const SIZE = 6;
export const EXIT_ROW = 2;
/** Leftmost column of the (2-long) target block when it touches the exit. */
export const EXIT_COL = 4;

export interface Block {
  axis: 'h' | 'v';
  /** Row for horizontal blocks, column for vertical ones. */
  line: number;
  len: number;
}

export interface Puzzle {
  /** Index 0 is always the target block. */
  blocks: Block[];
  start: number[];
}

export interface Move {
  block: number;
  to: number;
}

/** Parse a 36-character row-major layout: `X` target, `.` empty, letters for the rest. */
export function parse(layout: string): Puzzle {
  if (layout.length !== SIZE * SIZE) throw new Error(`Bad layout length: ${layout}`);
  const cells = new Map<string, number[]>();
  [...layout].forEach((ch, i) => {
    if (ch === '.') return;
    const list = cells.get(ch);
    if (list) list.push(i);
    else cells.set(ch, [i]);
  });
  const ids = [...cells.keys()].sort((a, b) => (a === 'X' ? -1 : b === 'X' ? 1 : a < b ? -1 : 1));
  if (ids[0] !== 'X') throw new Error(`No target block: ${layout}`);

  const blocks: Block[] = [];
  const start: number[] = [];
  for (const id of ids) {
    const c = cells.get(id)!;
    const step = c[1] - c[0];
    const straight = c.every((v, i) => v === c[0] + i * step);
    const row = Math.floor(c[0] / SIZE);
    const col = c[0] % SIZE;
    const horizontal = step === 1 && col + c.length <= SIZE;
    if (!straight || c.length < 2 || c.length > 3 || !(horizontal || step === SIZE)) {
      throw new Error(`Bad block ${id}: ${layout}`);
    }
    blocks.push({ axis: horizontal ? 'h' : 'v', line: horizontal ? row : col, len: c.length });
    start.push(horizontal ? col : row);
  }
  const target = blocks[0];
  if (target.axis !== 'h' || target.line !== EXIT_ROW || target.len !== 2) {
    throw new Error(`Bad target block: ${layout}`);
  }
  return { blocks, start };
}

const cellOf = (b: Block, at: number) => (b.axis === 'h' ? b.line * SIZE + at : at * SIZE + b.line);

/** Block index per cell, -1 where empty. */
export function occupancy(blocks: Block[], pos: number[]): Int8Array {
  const grid = new Int8Array(SIZE * SIZE).fill(-1);
  for (let i = 0; i < blocks.length; i++) {
    for (let k = 0; k < blocks[i].len; k++) grid[cellOf(blocks[i], pos[i] + k)] = i;
  }
  return grid;
}

/** Every position block `i` can slide to without passing through another block. */
export function slideRange(blocks: Block[], pos: number[], i: number, grid = occupancy(blocks, pos)) {
  const b = blocks[i];
  let min = pos[i];
  let max = pos[i];
  while (min > 0 && grid[cellOf(b, min - 1)] === -1) min--;
  while (max + b.len < SIZE && grid[cellOf(b, max + b.len)] === -1) max++;
  return { min, max };
}

export const isSolved = (pos: number[]) => pos[0] === EXIT_COL;

/** Inverse of `parse`, with letters assigned in reading order so equal boards give equal strings. */
export function serialize(blocks: Block[], pos: number[]): string {
  const names = new Map<number, string>([[0, 'X']]);
  return Array.from(occupancy(blocks, pos), (i) => {
    if (i === -1) return '.';
    if (!names.has(i)) names.set(i, String.fromCharCode(64 + names.size));
    return names.get(i)!;
  }).join('');
}
