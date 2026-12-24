# Instructions for agents

Unblock Escape is a sliding-block puzzle built with Vite, TypeScript and Canvas. No framework, no backend.

## Shipping

- **Always push all completed changes directly to the `main` branch.** Do not leave finished work on a feature branch or in an unmerged pull request.
- **Every push to `main` must build cleanly.** Before pushing, run `npm test` and `npm run build`; both must pass.
- **Every push to `main` deploys to GitHub Pages automatically** through `.github/workflows/deploy.yml`. After pushing, check that the run succeeded (`gh run watch`) and that the live site works: https://krugou.github.io/unblock-escape/
- If a deployment fails, fix it straight away. Do not skip or weaken the level check to get it through.

## Layout

| File | Purpose |
| --- | --- |
| `src/puzzle.ts` | Board rules: parsing, occupancy, how far a block can slide |
| `src/solver.ts` | Shortest solution, and hardest position reachable from a board |
| `src/levels.ts` | Generated level data; do not edit by hand |
| `src/game.ts` | One attempt: moves, undo, restart, stars |
| `src/board.ts` | Canvas drawing, pointer and keyboard input |
| `src/audio.ts`, `src/storage.ts` | Sounds, saved progress |
| `src/i18n.ts` | All English and Finnish text |
| `src/main.ts` | Connects the above to the page |
| `scripts/verify.ts` | `npm test`: proves each level is solvable and its par is minimal |
| `scripts/generate.ts` | `npm run generate -- <seconds>`: makes a new level set |

## Rules to keep

- Put every player-facing string, including screen reader text, in `src/i18n.ts` in both languages.
- One move is one block sliding any distance. Par, the solver and the move counter must all agree on this.
- `puzzle.ts`, `solver.ts`, `game.ts` and `levels.ts` run directly in Node, so keep DOM code out of them and use `.ts` import extensions.
- Progress is keyed by level layout. Regenerating levels drops players' progress on the levels it replaces.
- Keep `base: './'` in `vite.config.ts`; the site is served from a subfolder.
