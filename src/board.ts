import type { Game } from './game.ts';
import { EXIT_COL, EXIT_ROW, SIZE, type Block } from './puzzle.ts';
import type { Sound } from './audio.ts';

interface Drag {
  pointer: number;
  block: number;
  min: number;
  max: number;
  /** Pointer coordinate minus block position, in cells. */
  grip: number;
  notch: number;
  atLimit: boolean;
  samples: { t: number; pos: number }[];
}

interface Slide {
  block: number;
  from: number;
  to: number;
  start: number;
  duration: number;
  leaving: boolean;
}

/** How far through the opening the target must be pulled before it leaves by itself. */
const EXIT_PULL = 0.6;
const OFF_BOARD = SIZE + 0.6;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

/** Draws the board and turns pointer and keyboard input into moves. */
export class Board {
  onMove: () => void = () => {};
  onSolved: () => void = () => {};
  onAnnounce: (message: string) => void = () => {};

  private readonly canvas: HTMLCanvasElement;
  private readonly sound: Sound;
  private readonly ctx: CanvasRenderingContext2D;
  private game!: Game;
  /** Drawn positions; they differ from game.pos only during a drag or slide. */
  private shown: number[] = [];
  private drag: Drag | null = null;
  private slide: Slide | null = null;
  private cursor = 0;
  private held: { min: number; max: number; at: number } | null = null;
  private keyboard = false;
  private frameRequest = 0;

  private dpr = 1;
  private size = 0;
  private frame = 0;
  private cell = 0;
  private backdrop: HTMLCanvasElement | null = null;
  private sprites: HTMLCanvasElement[] = [];

  constructor(canvas: HTMLCanvasElement, sound: Sound) {
    this.canvas = canvas;
    this.sound = sound;
    this.ctx = canvas.getContext('2d')!;
    canvas.addEventListener('pointerdown', this.pointerDown);
    canvas.addEventListener('pointermove', this.pointerMove);
    canvas.addEventListener('pointerup', this.pointerUp);
    canvas.addEventListener('pointercancel', this.pointerCancel);
    canvas.addEventListener('lostpointercapture', this.pointerCancel);
    canvas.addEventListener('keydown', this.keyDown);
    canvas.addEventListener('focus', this.request);
    canvas.addEventListener('blur', () => {
      this.dropHeld(false);
      this.request();
    });
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement!);
    this.resize();
  }

  setGame(game: Game) {
    this.game = game;
    this.cursor = 0;
    this.sprites = [];
    this.sync();
  }

  /** Jump straight to the game's current state, e.g. after a restart. */
  sync() {
    this.drag = null;
    this.held = null;
    this.slide = null;
    this.shown = this.game.pos.slice();
    this.request();
  }

  undo() {
    if (this.drag || this.game.solved) return;
    this.dropHeld(false);
    this.settle();
    if (!this.game.undo()) return;
    const block = this.game.pos.findIndex((p, i) => p !== this.shown[i]);
    this.sound.snap();
    this.slideTo(block, this.game.pos[block]);
    this.onMove();
  }

  // ---- movement -------------------------------------------------------------

  /** Finish a running slide at once, so two blocks can never be drawn in the same cell. */
  private settle() {
    if (!this.slide) return;
    this.shown[this.slide.block] = this.slide.to;
    this.slide = null;
  }

  private slideTo(block: number, to: number, leaving = false) {
    const from = this.shown[block];
    const distance = Math.abs(to - from);
    if (distance < 0.001) {
      this.shown[block] = to;
      this.request();
      return;
    }
    const duration = reducedMotion.matches ? 1 : leaving ? 420 : 70 + distance * 45;
    this.slide = { block, from, to, start: performance.now(), duration, leaving };
    this.request();
  }

  private commit(block: number, to: number) {
    const moved = this.game.move(block, to);
    if (this.game.solved) {
      this.sound.win();
      this.slideTo(block, OFF_BOARD, true);
    } else {
      if (moved) this.sound.snap();
      this.slideTo(block, this.game.pos[block]);
    }
    if (moved) this.onMove();
  }

  private point(e: PointerEvent) {
    const box = this.canvas.getBoundingClientRect();
    return {
      x: (e.clientX - box.left - this.frame) / this.cell,
      y: (e.clientY - box.top - this.frame) / this.cell,
    };
  }

  private blockAt(x: number, y: number) {
    return this.game.blocks.findIndex((b, i) => {
      const p = this.shown[i];
      const [bx, by, bw, bh] = b.axis === 'h' ? [p, b.line, b.len, 1] : [b.line, p, 1, b.len];
      return x >= bx && x < bx + bw && y >= by && y < by + bh;
    });
  }

  private pointerDown = (e: PointerEvent) => {
    if (this.drag || this.game.solved || e.button !== 0) return;
    this.keyboard = false;
    this.dropHeld(false);
    const { x, y } = this.point(e);
    const block = this.blockAt(x, y);
    if (block < 0) return;
    this.settle();
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // The pointer is already gone; pointerup or pointercancel will follow.
    }
    const { min, max } = this.game.range(block);
    const pos = this.shown[block];
    this.cursor = block;
    this.drag = {
      pointer: e.pointerId,
      block,
      min,
      max: block === 0 && max === EXIT_COL ? EXIT_COL + EXIT_PULL : max,
      grip: (this.game.blocks[block].axis === 'h' ? x : y) - pos,
      notch: Math.round(pos * 2),
      atLimit: true,
      samples: [{ t: e.timeStamp, pos }],
    };
    this.request();
  };

  private pointerMove = (e: PointerEvent) => {
    const d = this.drag;
    if (!d || e.pointerId !== d.pointer) {
      if (!d && e.pointerType === 'mouse') {
        const { x, y } = this.point(e);
        this.canvas.style.cursor = !this.game.solved && this.blockAt(x, y) >= 0 ? 'grab' : '';
      }
      return;
    }
    this.canvas.style.cursor = 'grabbing';
    const { x, y } = this.point(e);
    const wanted = (this.game.blocks[d.block].axis === 'h' ? x : y) - d.grip;
    const pos = clamp(wanted, d.min, d.max);
    this.shown[d.block] = pos;
    d.samples.push({ t: e.timeStamp, pos });
    if (d.samples.length > 6) d.samples.shift();

    const limited = pos !== wanted;
    const notch = Math.round(pos * 2);
    if (limited && !d.atLimit) this.sound.bump();
    else if (notch !== d.notch) this.sound.tick();
    // Stay "at the limit" until clearly off it, so a trembling hand doesn't rattle.
    d.atLimit = limited || (d.atLimit && (pos - d.min < 0.05 || d.max - pos < 0.05));
    d.notch = notch;

    if (d.max > EXIT_COL && pos >= d.max) this.release(EXIT_COL);
    else this.request();
  };

  private pointerUp = (e: PointerEvent) => {
    const d = this.drag;
    if (!d || e.pointerId !== d.pointer) return;
    const last = d.samples[d.samples.length - 1];
    const first = d.samples.find((s) => last.t - s.t <= 80) ?? last;
    // Ignore old speed if the pointer rested before letting go.
    const fresh = e.timeStamp - last.t < 50 && last.t > first.t;
    const speed = fresh ? (last.pos - first.pos) / (last.t - first.t) : 0;
    // A flick helps a block into the cell it is entering but never past it: every move counts here.
    const flick = clamp(speed * 70, -0.3, 0.3);
    this.release(clamp(Math.round(last.pos + flick), d.min, Math.floor(d.max)));
  };

  private pointerCancel = (e: PointerEvent) => {
    if (!this.drag || e.pointerId !== this.drag.pointer) return;
    this.release(this.game.pos[this.drag.block]);
  };

  private release(to: number) {
    const { block } = this.drag!;
    this.drag = null;
    this.canvas.style.cursor = '';
    this.commit(block, to);
  }

  // ---- keyboard -------------------------------------------------------------

  private keyDown = (e: KeyboardEvent) => {
    if (this.drag || this.game.solved || e.ctrlKey || e.metaKey || e.altKey) return;
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (step) {
      e.preventDefault();
      this.keyboard = true;
      if (this.held) this.nudge(step[0], step[1]);
      else this.moveCursor(step[0], step[1]);
    } else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (e.repeat) return;
      this.keyboard = true;
      if (this.held) {
        this.dropHeld(true);
      } else {
        this.settle();
        this.held = { ...this.game.range(this.cursor), at: this.game.pos[this.cursor] };
        this.onAnnounce('Picked up. Arrow keys slide it, Space drops it.');
      }
    } else if (e.key === 'Escape' && this.held) {
      this.dropHeld(false);
    }
    this.request();
  };

  private nudge(dx: number, dy: number) {
    const held = this.held!;
    const delta = this.game.blocks[this.cursor].axis === 'h' ? dx : dy;
    if (!delta) return;
    const at = clamp(held.at + delta, held.min, held.max);
    if (at === held.at) {
      this.sound.bump();
      return;
    }
    held.at = at;
    this.settle();
    this.sound.tick();
    this.slideTo(this.cursor, at);
  }

  private dropHeld(keep: boolean) {
    if (!this.held) return;
    const { at } = this.held;
    this.held = null;
    this.settle();
    this.commit(this.cursor, keep ? at : this.game.pos[this.cursor]);
  }

  private moveCursor(dx: number, dy: number) {
    const centre = (i: number) => {
      const b = this.game.blocks[i];
      const mid = this.game.pos[i] + b.len / 2;
      return b.axis === 'h' ? [mid, b.line + 0.5] : [b.line + 0.5, mid];
    };
    const [cx, cy] = centre(this.cursor);
    let best = -1;
    let bestCost = Infinity;
    this.game.blocks.forEach((_, i) => {
      const [x, y] = centre(i);
      const along = (x - cx) * dx + (y - cy) * dy;
      const across = Math.abs((x - cx) * dy) + Math.abs((y - cy) * dx);
      const cost = along + across * 2;
      if (along > 0.1 && cost < bestCost) {
        best = i;
        bestCost = cost;
      }
    });
    if (best < 0) return;
    this.cursor = best;
    this.onAnnounce(this.describe(best));
  }

  private describe(i: number) {
    const b = this.game.blocks[i];
    const { min, max } = this.game.range(i);
    const at = this.game.pos[i];
    const [back, forward] = b.axis === 'h' ? ['left', 'right'] : ['up', 'down'];
    const name = i === 0 ? 'Target block' : `${b.axis === 'h' ? 'Horizontal' : 'Vertical'} block, length ${b.len}`;
    const [row, col] = b.axis === 'h' ? [b.line, at] : [at, b.line];
    return `${name}, row ${row + 1}, column ${col + 1}. Room: ${at - min} ${back}, ${max - at} ${forward}.`;
  }

  // ---- drawing --------------------------------------------------------------

  private resize() {
    const box = this.canvas.parentElement!.getBoundingClientRect();
    const size = Math.floor(Math.min(box.width, box.height));
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    if (size <= 0 || (size === this.size && dpr === this.dpr)) return;
    this.size = size;
    this.dpr = dpr;
    this.frame = Math.round(size * 0.05);
    this.cell = (size - this.frame * 2) / SIZE;
    this.canvas.width = this.canvas.height = Math.round(size * dpr);
    this.canvas.style.width = this.canvas.style.height = `${size}px`;
    this.backdrop = null;
    this.sprites = [];
    // Setting the canvas size clears it, so repaint now rather than flash.
    if (this.game) this.draw(performance.now());
  }

  private request = () => {
    this.frameRequest ||= requestAnimationFrame((t) => {
      this.frameRequest = 0;
      this.draw(t);
    });
  };

  private draw(now: number) {
    if (!this.size || !this.game) return;
    let fade = 1;
    const s = this.slide;
    let solved = false;
    if (s) {
      const t = clamp((now - s.start) / s.duration, 0, 1);
      const eased = s.leaving ? t * t : 1 - (1 - t) ** 3;
      this.shown[s.block] = s.from + (s.to - s.from) * eased;
      if (s.leaving) fade = 1 - clamp((t - 0.6) / 0.4, 0, 1);
      if (t === 1) {
        this.slide = null;
        solved = s.leaving;
      }
    }

    const { ctx, dpr, frame, cell } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.backdrop ??= paintBackdrop(this.size, frame, cell, dpr);
    ctx.drawImage(this.backdrop, 0, 0);

    const active = this.drag?.block ?? (this.held ? this.cursor : s?.block ?? -1);
    const order = this.game.blocks.map((_, i) => i).sort((a, b) => Number(a === active) - Number(b === active));
    for (const i of order) {
      const b = this.game.blocks[i];
      const p = this.shown[i];
      if (p >= OFF_BOARD) continue;
      const x = frame + (b.axis === 'h' ? p : b.line) * cell;
      const y = frame + (b.axis === 'h' ? b.line : p) * cell;
      const sprite = (this.sprites[i] ??= paintBlock(b, i, cell, dpr));
      const margin = cell * SHADOW * dpr;
      const lifted = i === this.drag?.block || (this.held !== null && i === this.cursor);
      ctx.globalAlpha = i === 0 ? fade : 1;
      ctx.filter = lifted ? 'brightness(1.13)' : 'none';
      ctx.drawImage(sprite, Math.round(x * dpr - margin), Math.round(y * dpr - margin));
      ctx.filter = 'none';

      if (this.keyboard && i === this.cursor && document.activeElement === this.canvas) {
        const w = (b.axis === 'h' ? b.len : 1) * cell;
        const h = (b.axis === 'h' ? 1 : b.len) * cell;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.strokeStyle = '#f4f7f8';
        ctx.lineWidth = this.held ? 4 : 2;
        ctx.beginPath();
        ctx.roundRect(x + cell * 0.02, y + cell * 0.02, w - cell * 0.04, h - cell * 0.04, cell * 0.15);
        ctx.stroke();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
      }
    }
    ctx.globalAlpha = 1;

    if (this.slide) this.request();
    if (solved) this.onSolved();
  }
}

// ---- metal ------------------------------------------------------------------

/** Room around each block sprite for its shadow, in cells. */
const SHADOW = 0.22;

function surface(width: number, height: number, dpr: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * dpr);
  canvas.height = Math.ceil(height * dpr);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);
  return { canvas, ctx };
}

/** Fine random scratches along one axis; the caller sets the clip. */
function brush(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, vertical: boolean, strength: number) {
  const across = vertical ? w : h;
  const along = vertical ? h : w;
  for (let a = 0; a < across; a += 0.5) {
    for (let k = 0; k < 2; k++) {
      const length = along * (0.2 + Math.random() * 0.8);
      const from = Math.random() * (along + length) - length;
      ctx.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},${Math.random() * strength})`;
      if (vertical) ctx.fillRect(x + a, y + from, 0.5, length);
      else ctx.fillRect(x + from, y + a, length, 0.5);
    }
  }
}

function paintBlock(b: Block, index: number, cell: number, dpr: number) {
  const target = index === 0;
  const vertical = b.axis === 'v';
  const m = cell * SHADOW;
  const gap = Math.max(1.5, cell * 0.035);
  const w = (vertical ? 1 : b.len) * cell - gap * 2;
  const h = (vertical ? b.len : 1) * cell - gap * 2;
  const { canvas, ctx } = surface(w + (gap + m) * 2, h + (gap + m) * 2, dpr);
  ctx.translate(m + gap, m + gap);
  const radius = cell * 0.13;
  const shape = (inset: number) => {
    ctx.beginPath();
    ctx.roundRect(inset, inset, w - inset * 2, h - inset * 2, radius - inset);
  };

  // Contact shadow first, then a softer one below. Canvas shadows ignore the transform.
  for (const [blur, drop, alpha] of [[0.05, 0.02, 0.7], [0.16, 0.07, 0.5]]) {
    ctx.shadowColor = `rgba(0,0,0,${alpha})`;
    ctx.shadowBlur = cell * blur * dpr;
    ctx.shadowOffsetY = cell * drop * dpr;
    ctx.fillStyle = '#000';
    shape(0);
    ctx.fill();
  }
  ctx.shadowColor = 'transparent';

  ctx.save();
  shape(0);
  ctx.clip();
  const tones = target
    ? ['#ff9357', '#f2662a', '#c9430f']
    : vertical
      ? ['#7d888d', '#626d72', '#495257']
      : ['#a9b2b5', '#8a9498', '#697377'];
  const base = ctx.createLinearGradient(0, 0, vertical ? w : 0, vertical ? 0 : h);
  tones.forEach((c, i) => base.addColorStop(i / 2, c));
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  brush(ctx, 0, 0, w, h, vertical, target ? 0.1 : 0.13);

  // A broad reflection across the grain, placed differently on every block.
  const at = 0.2 + ((index * 0.37) % 0.6);
  const sheen = ctx.createLinearGradient(0, 0, vertical ? 0 : w, vertical ? h : 0);
  sheen.addColorStop(Math.max(0, at - 0.2), 'rgba(255,255,255,0)');
  sheen.addColorStop(at, 'rgba(255,255,255,0.2)');
  sheen.addColorStop(Math.min(1, at + 0.2), 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  // Machined edge: lit from above, dark below.
  const edge = Math.max(1, cell * 0.02);
  const bevel = ctx.createLinearGradient(0, 0, 0, h);
  bevel.addColorStop(0, 'rgba(255,255,255,0.65)');
  bevel.addColorStop(Math.min(0.4, (cell * 0.3) / h), 'rgba(255,255,255,0.12)');
  bevel.addColorStop(1, 'rgba(0,0,0,0.5)');
  ctx.strokeStyle = bevel;
  ctx.lineWidth = edge;
  shape(edge / 2);
  ctx.stroke();

  // Cut marks: an arrow towards the exit on the target, grip grooves on the rest.
  const mark = (path: () => void) => {
    ctx.lineWidth = Math.max(1.5, cell * 0.045);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const [dy, colour] of [[ctx.lineWidth * 0.5, 'rgba(255,255,255,0.35)'], [0, target ? '#7a2404' : 'rgba(18,24,27,0.7)']] as const) {
      ctx.save();
      ctx.translate(w / 2, h / 2 + dy);
      ctx.strokeStyle = colour;
      ctx.beginPath();
      path();
      ctx.stroke();
      ctx.restore();
    }
  };
  if (target) {
    const a = cell * 0.17;
    mark(() => {
      ctx.moveTo(-cell * 0.42, 0);
      ctx.lineTo(cell * 0.42, 0);
      ctx.moveTo(cell * 0.42 - a, -a);
      ctx.lineTo(cell * 0.42, 0);
      ctx.lineTo(cell * 0.42 - a, a);
    });
  } else {
    const reach = cell * 0.15;
    mark(() => {
      for (const o of [-0.12, 0, 0.12]) {
        if (vertical) {
          ctx.moveTo(-reach, o * cell);
          ctx.lineTo(reach, o * cell);
        } else {
          ctx.moveTo(o * cell, -reach);
          ctx.lineTo(o * cell, reach);
        }
      }
    });
  }
  return canvas;
}

function paintBackdrop(size: number, frame: number, cell: number, dpr: number) {
  const { canvas, ctx } = surface(size, size, dpr);
  const inner = size - frame * 2;
  const gapTop = frame + EXIT_ROW * cell;

  // Brushed frame.
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(0, 0, size, size, frame * 0.8);
  ctx.clip();
  const metal = ctx.createLinearGradient(0, 0, size * 0.4, size);
  metal.addColorStop(0, '#4b5459');
  metal.addColorStop(0.45, '#2c3337');
  metal.addColorStop(1, '#3a4247');
  ctx.fillStyle = metal;
  ctx.fillRect(0, 0, size, size);
  brush(ctx, 0, 0, size, size, false, 0.09);
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(0.5, 0.5, size - 1, size - 1, frame * 0.8);
  ctx.stroke();

  // Dark glass well, with the opening cut through the right side of the frame.
  const well = new Path2D();
  well.roundRect(frame, frame, inner, inner, cell * 0.1);
  const opening = new Path2D();
  opening.rect(size - frame - 1, gapTop, frame + 1, cell);
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fill(opening);
  ctx.globalCompositeOperation = 'source-over';
  const glass = ctx.createLinearGradient(0, frame, 0, size - frame);
  glass.addColorStop(0, '#090c0e');
  glass.addColorStop(1, '#141a1d');
  ctx.fillStyle = glass;
  ctx.fill(well);
  ctx.fill(opening);

  ctx.save();
  ctx.clip(well);
  const pad = cell * 0.05;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      ctx.beginPath();
      ctx.roundRect(frame + c * cell + pad, frame + r * cell + pad, cell - pad * 2, cell - pad * 2, cell * 0.11);
      ctx.fillStyle = 'rgba(255,255,255,0.028)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.045)';
      ctx.stroke();
    }
  }
  const glare = ctx.createLinearGradient(frame, frame, size - frame, size - frame);
  glare.addColorStop(0.18, 'rgba(255,255,255,0)');
  glare.addColorStop(0.181, 'rgba(255,255,255,0.03)');
  glare.addColorStop(0.42, 'rgba(255,255,255,0.045)');
  glare.addColorStop(0.421, 'rgba(255,255,255,0)');
  ctx.fillStyle = glare;
  ctx.fillRect(frame, frame, inner, inner);
  // The frame casts a shadow into the well.
  const lip = ctx.createLinearGradient(0, frame, 0, frame + cell * 0.22);
  lip.addColorStop(0, 'rgba(0,0,0,0.7)');
  lip.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = lip;
  ctx.fillRect(frame, frame, inner, cell * 0.22);
  ctx.restore();

  // Orange-edged opening.
  ctx.fillStyle = '#ff7a3d';
  const rail = Math.max(2, frame * 0.12);
  ctx.fillRect(size - frame, gapTop - rail, frame, rail);
  ctx.fillRect(size - frame, gapTop + cell, frame, rail);
  ctx.strokeStyle = '#ff7a3d';
  ctx.lineWidth = Math.max(1.5, frame * 0.11);
  ctx.lineCap = ctx.lineJoin = 'round';
  const a = frame * 0.24;
  const cx = size - frame * 0.5;
  const cy = gapTop + cell / 2;
  ctx.beginPath();
  ctx.moveTo(cx - a / 2, cy - a);
  ctx.lineTo(cx + a / 2, cy);
  ctx.lineTo(cx - a / 2, cy + a);
  ctx.stroke();
  return canvas;
}
