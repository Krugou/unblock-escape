/** All text the player sees or hears. `fi` is typed after `en`, so a missing string fails the build. */

const en = {
  // Static page text, placed by data-t attributes in index.html
  description: 'Slide the metal blocks aside and get the orange one out. 30 puzzles, each with a proven minimum move count.',
  mute: 'Mute sound',
  board: 'Puzzle board. Arrow keys choose a block, Space picks it up and drops it.',
  status: 'Level status',
  chooseLevel: 'Choose a level (L)',
  level: 'Level',
  levels: 'Levels',
  moves: 'Moves',
  par: 'Par',
  best: 'Best',
  undo: 'Undo',
  undoTitle: 'Undo (U)',
  restart: 'Restart',
  restartTitle: 'Restart level (R)',
  hint: 'Drag blocks along their length. Get the orange one out through the gap on the right.',
  close: 'Close',
  resetScores: 'Reset scores',
  resetConfirm: 'Reset your best results and stars on every level?',
  replay: 'Replay',
};

const enText = {
  ...en,
  tiers: ['Easy', 'Medium', 'Hard', 'Expert', 'Master'],
  soundOn: 'Turn sound on (M)',
  soundOff: 'Turn sound off (M)',
  nextLevel: 'Next level',
  allLevels: 'All levels',
  total: (stars: number, of: number) => `${stars} of ${of} stars`,
  parOf: (par: number) => `Par ${par}`,
  bestOf: (best: number, par: number) => `${best} (par ${par})`,
  levelLabel: (n: number, par: number, best: number | undefined, stars: number) =>
    `Level ${n}, par ${par}, ${best ? `solved in ${best}, ${stars} of 3 stars` : 'not solved'}`,
  perfect: 'Perfect escape',
  escaped: 'Escaped',
  perfectText: (moves: number) => `${moves} moves. No shorter solution exists.`,
  twoStarText: (moves: number, par: number) => `${moves} moves. Par is ${par}; match it for three stars.`,
  oneStarText: (moves: number, par: number, limit: number) => `${moves} moves. Par is ${par}; ${limit} or fewer earns two stars.`,
  pickedUp: 'Picked up. Arrow keys slide it, Space drops it.',
  block: (target: boolean, horizontal: boolean, len: number, row: number, col: number, back: number, forward: number) =>
    `${target ? 'Target block' : `${horizontal ? 'Horizontal' : 'Vertical'} block, length ${len}`}, row ${row}, column ${col}. ` +
    `Room: ${back} ${horizontal ? 'left' : 'up'}, ${forward} ${horizontal ? 'right' : 'down'}.`,
};

type Text = typeof enText;
type StaticKey = keyof typeof en;

const fi: Text = {
  description: 'Siirrä metallipalikat pois tieltä ja vie oranssi palikka ulos. 30 pulmaa, joiden lyhin ratkaisu on todistettu.',
  mute: 'Mykistä äänet',
  board: 'Pelilauta. Valitse palikka nuolinäppäimillä, poimi ja laske se välilyönnillä.',
  status: 'Tason tilanne',
  chooseLevel: 'Valitse taso (L)',
  level: 'Taso',
  levels: 'Tasot',
  moves: 'Siirrot',
  par: 'Minimi',
  best: 'Paras',
  undo: 'Kumoa',
  undoTitle: 'Kumoa (U)',
  restart: 'Aloita alusta',
  restartTitle: 'Aloita taso alusta (R)',
  hint: 'Vedä palikoita niiden pituussuunnassa. Vie oranssi palikka ulos oikean reunan aukosta.',
  close: 'Sulje',
  resetScores: 'Nollaa tulokset',
  resetConfirm: 'Nollataanko kaikkien tasojen parhaat tulokset ja tähdet?',
  replay: 'Uudelleen',
  tiers: ['Helppo', 'Keskivaikea', 'Vaikea', 'Ekspertti', 'Mestari'],
  soundOn: 'Laita äänet päälle (M)',
  soundOff: 'Mykistä äänet (M)',
  nextLevel: 'Seuraava taso',
  allLevels: 'Kaikki tasot',
  total: (stars, of) => `${stars} / ${of} tähteä`,
  parOf: (par) => `Minimi ${par}`,
  bestOf: (best, par) => `${best} (min. ${par})`,
  levelLabel: (n, par, best, stars) =>
    `Taso ${n}, minimi ${par}, ${best ? `paras tulos ${best}, tähtiä ${stars} / 3` : 'ratkaisematta'}`,
  perfect: 'Täydellinen pako',
  escaped: 'Pako onnistui',
  perfectText: (moves) => `${moves} siirtoa. Lyhyempää ratkaisua ei ole.`,
  twoStarText: (moves, par) => `${moves} siirtoa. Kolmeen tähteen tarvitaan minimi, ${par} siirtoa.`,
  oneStarText: (moves, par, limit) => `${moves} siirtoa. Minimi on ${par}, ja kahteen tähteen riittää ${limit}.`,
  pickedUp: 'Poimittu. Siirrä nuolinäppäimillä, laske välilyönnillä.',
  block: (target, horizontal, len, row, col, back, forward) =>
    `${target ? 'Oranssi kohdepalikka' : `${horizontal ? 'Vaakapalikka' : 'Pystypalikka'}, pituus ${len}`}, rivi ${row}, sarake ${col}. ` +
    `Tilaa ${horizontal ? 'vasemmalle' : 'ylös'} ${back}, ${horizontal ? 'oikealle' : 'alas'} ${forward}.`,
};

const TEXTS = { en: enText, fi };
export type Lang = keyof typeof TEXTS;

export const isLang = (v: unknown): v is Lang => v === 'en' || v === 'fi';

/** Finnish if the browser prefers it over English, otherwise English. */
export const browserLang = (): Lang =>
  navigator.languages.map((l) => l.slice(0, 2).toLowerCase()).find(isLang) ?? 'en';

/** Current texts; a live binding that changes with setLang. */
export let t: Text = enText;

export function setLang(lang: Lang) {
  t = TEXTS[lang];
  document.documentElement.lang = lang;
  document.querySelector('meta[name="description"]')!.setAttribute('content', t.description);
  for (const el of document.querySelectorAll<HTMLElement>('[data-t]')) el.textContent = t[el.dataset.t as StaticKey];
  for (const el of document.querySelectorAll<HTMLElement>('[data-t-label]')) el.setAttribute('aria-label', t[el.dataset.tLabel as StaticKey]);
  for (const el of document.querySelectorAll<HTMLElement>('[data-t-title]')) el.title = t[el.dataset.tTitle as StaticKey];
}
