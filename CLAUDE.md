# Shardmarch

1v1 pixel-art auto-battler in the browser. TypeScript + Vite, no game engine, deployed to GitHub Pages at https://klingo.github.io/shardmarch/.

Before designing or changing anything, read the decision log. It holds what was agreed with the owner and why:

@docs/decisions.md

Other references: [docs/plan.md](docs/plan.md) (original plan, historical), [README.md](README.md) (play and develop), [src/data/README.md](src/data/README.md) (data fields, adding factions).

## Keep the records current

In the same commit as any change to the game:

- add or update the entry in `docs/decisions.md` for a new decision, a reversed one, or a finding that would change what someone does next;
- update its "Current balance" and "Open items" sections when they change;
- update the READMEs if controls, commands or data fields change.

## Commands

```
npm run dev        # local play, with a dev-only window.shardmarch helper (see src/main.ts)
npm test           # unit tests
npm run build      # type-check and production build
npm run sim        # balance report; -- --suite mono, --units, --show, --override file.json
```

## Rules for changes

- Tunable numbers go in `src/data/*.json`, not in code. New fields need a check in `src/data/build.ts`.
- `src/sim` stays deterministic and free of browser APIs. Players and AI act only through `Command`s.
- Simulation, UI and AI must not depend on unit or building names, so that factions can be added.
- Hard gets no extra income or different rules.
- After changing balance, AI or simulation, run `npm run sim` and `npm run sim -- --suite mono`. Use `-n 80` for a pairing before trusting a difference of a few percent.
- All art and sound is original and made in code. No external assets.

## Git

- Pushing to `main` deploys the live site. The owner agreed to commit and push after each milestone once tests pass.
- The repository uses SHA-256 object names, so workflow actions must support that (`actions/checkout` 6.0.3 or newer).
