import { isSolved, parse, slideRange, type Block, type Move } from './puzzle.ts';

/** One attempt at one level. */
export class Game {
  readonly blocks: Block[];
  readonly start: readonly number[];
  pos: number[];
  private history: { block: number; from: number; to: number }[] = [];

  constructor(layout: string) {
    const { blocks, start } = parse(layout);
    this.blocks = blocks;
    this.start = start;
    this.pos = start.slice();
  }

  get moves() {
    return this.history.length;
  }

  get solved() {
    return isSolved(this.pos);
  }

  /** The moves so far, in a form that can be saved and replayed. */
  get log(): Move[] {
    return this.history.map(({ block, to }) => ({ block, to }));
  }

  range(block: number) {
    return slideRange(this.blocks, this.pos, block);
  }

  /** Slides a block if the way is clear. Returns whether it counted as a move. */
  move(block: number, to: number): boolean {
    if (this.solved || !this.blocks[block] || !Number.isInteger(to) || to === this.pos[block]) return false;
    const { min, max } = this.range(block);
    if (to < min || to > max) return false;
    this.history.push({ block, from: this.pos[block], to });
    this.pos[block] = to;
    return true;
  }

  undo(): boolean {
    const last = this.history.pop();
    if (last) this.pos[last.block] = last.from;
    return !!last;
  }

  restart() {
    this.pos = this.start.slice();
    this.history = [];
  }
}

export const twoStarLimit = (par: number) => Math.ceil(par * 1.5);

export function starsFor(moves: number, par: number): 1 | 2 | 3 {
  return moves <= par ? 3 : moves <= twoStarLimit(par) ? 2 : 1;
}
