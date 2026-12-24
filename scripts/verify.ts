/** Proves every shipped level is well formed, solvable, and has the par it claims. */
import { Game, starsFor } from '../src/game.ts';
import { LEVELS } from '../src/levels.ts';
import { parse } from '../src/puzzle.ts';
import { solve } from '../src/solver.ts';

const problems: string[] = [];
const check = (ok: boolean, message: string) => {
  if (!ok) problems.push(message);
};

LEVELS.forEach(({ layout, par }, i) => {
  const name = `Level ${i + 1}`;
  const { blocks, start } = parse(layout);
  const path = solve(blocks, start);
  check(path?.length === par, `${name}: par is ${par}, solver found ${path?.length ?? 'no solution'}`);
  check(i === 0 || par >= LEVELS[i - 1].par, `${name}: easier than the level before it`);

  const game = new Game(layout);
  for (const move of path ?? []) check(game.move(move.block, move.to), `${name}: solution has an illegal move`);
  check(game.solved && game.moves === par, `${name}: replaying the solution does not win`);
  while (game.undo());
  check(game.moves === 0 && game.pos.join() === start.join(), `${name}: undo does not restore the start`);
  check(!game.move(0, 4), `${name}: the target can leave immediately`);
});

check(new Set(LEVELS.map((l) => l.layout)).size === LEVELS.length, 'Duplicate layouts');
check(starsFor(10, 10) === 3 && starsFor(15, 10) === 2 && starsFor(16, 10) === 1, 'Star thresholds are wrong');

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`${LEVELS.length} levels verified, par ${LEVELS[0].par} to ${LEVELS[LEVELS.length - 1].par}`);
