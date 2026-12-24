import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-600.css';
import './style.css';
import { Sound } from './audio.ts';
import { Board } from './board.ts';
import { Game, starsFor, twoStarLimit } from './game.ts';
import { LEVELS } from './levels.ts';
import { load, store } from './storage.ts';

const TIERS = ['Easy', 'Medium', 'Hard', 'Expert', 'Master'];
const PER_TIER = LEVELS.length / TIERS.length;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const levelsDialog = $<HTMLDialogElement>('levels');
const winDialog = $<HTMLDialogElement>('win');
const undoButton = $<HTMLButtonElement>('undo');
const restartButton = $<HTMLButtonElement>('restart');
const muteButton = $<HTMLButtonElement>('mute');

const save = load();
const sound = new Sound();
const board = new Board($<HTMLCanvasElement>('board'), sound);
let index = Math.max(0, LEVELS.findIndex((l) => l.layout === save.current));
let game: Game;

const plural = (n: number) => `${n} ${n === 1 ? 'move' : 'moves'}`;

function starRow(count: number) {
  const row = document.createElement('span');
  row.className = 'stars';
  row.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 3; i++) {
    row.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 20 20" class="${i < count ? 'on' : ''}"><path d="M10 1.8l2.5 5.3 5.8.7-4.3 4 1.1 5.7L10 14.7l-5.1 2.8L6 11.8l-4.3-4 5.8-.7z"/></svg>`);
  }
  return row;
}

function persist() {
  // Coming back after a win opens the next level.
  save.current = LEVELS[game.solved ? Math.min(index + 1, LEVELS.length - 1) : index].layout;
  save.moves = game.solved ? [] : game.log;
  store(save);
}

function render() {
  const { layout, par } = LEVELS[index];
  const best = save.best[layout];
  $('tier').textContent = TIERS[Math.floor(index / PER_TIER)];
  $('level').textContent = String(index + 1);
  $('moves').textContent = String(game.moves);
  $('par').textContent = String(par);
  $('best').textContent = best ? String(best) : '–';
  $('hint').hidden = index !== 0 || !!best;
  $('rating').replaceChildren(starRow(best ? starsFor(best, par) : 0));
  undoButton.disabled = restartButton.disabled = game.moves === 0;
  if (game.solved) {
    undoButton.disabled = true;
    restartButton.disabled = false;
  }
}

function openLevel(next: number, resume = false) {
  index = next;
  game = new Game(LEVELS[index].layout);
  if (resume) {
    // Stop at the first move that no longer fits, so a damaged save can't break the board.
    for (const m of save.moves) if (game.solved || !game.move(m.block, m.to)) break;
    if (game.solved) game.restart();
  }
  board.setGame(game);
  persist();
  render();
}

function restart() {
  game.restart();
  board.sync();
  persist();
  render();
}

function setMuted(muted: boolean) {
  save.muted = sound.muted = muted;
  muteButton.setAttribute('aria-pressed', String(muted));
  muteButton.title = muted ? 'Turn sound on (M)' : 'Turn sound off (M)';
}

function showLevels() {
  const list = $('level-list');
  list.replaceChildren();
  let total = 0;
  TIERS.forEach((tier, t) => {
    const section = document.createElement('section');
    const heading = document.createElement('h3');
    heading.textContent = tier;
    const grid = document.createElement('div');
    grid.className = 'level-grid';
    for (let i = t * PER_TIER; i < (t + 1) * PER_TIER; i++) {
      const { layout, par } = LEVELS[i];
      const best = save.best[layout];
      const stars = best ? starsFor(best, par) : 0;
      total += stars;
      const button = document.createElement('button');
      button.className = 'level';
      button.classList.toggle('done', !!best);
      if (i === index) button.setAttribute('aria-current', 'true');
      button.setAttribute('aria-label', `Level ${i + 1}, par ${par}, ${best ? `solved in ${best}, ${stars} of 3 stars` : 'not solved'}`);
      const number = document.createElement('b');
      number.textContent = String(i + 1);
      const status = document.createElement('small');
      status.textContent = best ? `${best} (par ${par})` : `Par ${par}`;
      button.append(number, starRow(stars), status);
      button.onclick = () => {
        levelsDialog.close();
        if (i !== index || game.solved) openLevel(i);
        $('board').focus({ preventScroll: true });
      };
      grid.append(button);
    }
    section.append(heading, grid);
    list.append(section);
  });
  $('total').textContent = `${total} of ${LEVELS.length * 3} stars`;
  levelsDialog.showModal();
  list.querySelector<HTMLElement>('[aria-current]')?.focus();
}

board.onAnnounce = (message) => ($('live').textContent = message);

board.onMove = () => {
  if (game.solved) {
    // Record the win now, not after the exit animation, in case the page closes.
    const { layout } = LEVELS[index];
    save.best[layout] = Math.min(game.moves, save.best[layout] ?? Infinity);
  }
  persist();
  render();
};

board.onSolved = () => {
  const { par } = LEVELS[index];
  const stars = starsFor(game.moves, par);
  $('win-title').textContent = stars === 3 ? 'Perfect escape' : 'Escaped';
  $('win-stars').replaceChildren(starRow(stars));
  $('win-text').textContent =
    stars === 3
      ? `${plural(game.moves)}. No shorter solution exists.`
      : `${plural(game.moves)}. Par is ${par}; ${stars === 2 ? 'match it for three stars' : `${twoStarLimit(par)} or fewer earns two stars`}.`;
  $('next').textContent = index + 1 < LEVELS.length ? 'Next level' : 'All levels';
  winDialog.showModal();
  $('next').focus();
};

$('next').onclick = () => {
  winDialog.close();
  if (index + 1 < LEVELS.length) openLevel(index + 1);
  else showLevels();
};
$('replay').onclick = () => {
  winDialog.close();
  restart();
};
undoButton.onclick = () => board.undo();
restartButton.onclick = restart;
$('open-levels').onclick = showLevels;
$('close-levels').onclick = () => levelsDialog.close();
levelsDialog.onclick = (e) => {
  if (e.target === levelsDialog) levelsDialog.close();
};
muteButton.onclick = () => {
  setMuted(!save.muted);
  persist();
  sound.snap();
};

addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || levelsDialog.open || winDialog.open) return;
  const key = e.key.toLowerCase();
  if (key === 'u') undoButton.click();
  else if (key === 'r') restartButton.click();
  else if (key === 'm') muteButton.click();
  else if (key === 'l') showLevels();
});

setMuted(save.muted);
openLevel(index, true);
