import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow-condensed/latin-600.css';
import './style.css';
import { Sound } from './audio.ts';
import { Board } from './board.ts';
import { Game, starsFor, twoStarLimit } from './game.ts';
import { setLang, t, type Lang } from './i18n.ts';
import { LEVELS } from './levels.ts';
import { load, store } from './storage.ts';

const PER_TIER = LEVELS.length / t.tiers.length;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const levelsDialog = $<HTMLDialogElement>('levels');
const winDialog = $<HTMLDialogElement>('win');
const undoButton = $<HTMLButtonElement>('undo');
const restartButton = $<HTMLButtonElement>('restart');
const langButton = $<HTMLButtonElement>('lang');
const muteButton = $<HTMLButtonElement>('mute');

const save = load();
const sound = new Sound();
const board = new Board($<HTMLCanvasElement>('board'), sound);
let index = Math.max(0, LEVELS.findIndex((l) => l.layout === save.current));
let game: Game;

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
  $('tier').textContent = t.tiers[Math.floor(index / PER_TIER)];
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
  muteButton.title = muted ? t.soundOn : t.soundOff;
}

function applyLang(lang: Lang) {
  save.lang = lang;
  setLang(lang);
  // The button offers the other language, in that language.
  const [code, name, other] = lang === 'fi' ? ['EN', 'In English', 'en'] : ['FI', 'Suomeksi', 'fi'];
  langButton.textContent = code;
  langButton.title = name;
  langButton.setAttribute('aria-label', name);
  langButton.lang = other;
  setMuted(save.muted);
}

function showLevels() {
  const list = $('level-list');
  list.replaceChildren();
  let total = 0;
  t.tiers.forEach((tier, row) => {
    const section = document.createElement('section');
    const heading = document.createElement('h3');
    heading.textContent = tier;
    const grid = document.createElement('div');
    grid.className = 'level-grid';
    for (let i = row * PER_TIER; i < (row + 1) * PER_TIER; i++) {
      const { layout, par } = LEVELS[i];
      const best = save.best[layout];
      const stars = best ? starsFor(best, par) : 0;
      total += stars;
      const button = document.createElement('button');
      button.className = 'level';
      button.classList.toggle('done', !!best);
      if (i === index) button.setAttribute('aria-current', 'true');
      button.setAttribute('aria-label', t.levelLabel(i + 1, par, best, stars));
      const number = document.createElement('b');
      number.textContent = String(i + 1);
      const status = document.createElement('small');
      status.textContent = best ? t.bestOf(best, par) : t.parOf(par);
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
  $('total').textContent = t.total(total, LEVELS.length * 3);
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
  $('win-title').textContent = stars === 3 ? t.perfect : t.escaped;
  $('win-stars').replaceChildren(starRow(stars));
  $('win-text').textContent =
    stars === 3
      ? t.perfectText(game.moves)
      : stars === 2
        ? t.twoStarText(game.moves, par)
        : t.oneStarText(game.moves, par, twoStarLimit(par));
  $('next').textContent = index + 1 < LEVELS.length ? t.nextLevel : t.allLevels;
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
$('reset-scores').onclick = () => {
  if (!confirm(t.resetConfirm)) return;
  save.best = {};
  persist();
  render();
  levelsDialog.close();
  showLevels();
};
levelsDialog.onclick = (e) => {
  if (e.target === levelsDialog) levelsDialog.close();
};
langButton.onclick = () => {
  applyLang(save.lang === 'fi' ? 'en' : 'fi');
  persist();
  render();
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

applyLang(save.lang);
openLevel(index, true);
