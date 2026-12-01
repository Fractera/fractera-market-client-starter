# Migration «block → section» — 2026-12-01

Node step 717-2: one word, «section», for a designed part of a page; a section is one folder `components/sections/<kind>/`; a page's
list is `body`. «Block» keeps one meaning — the address of a container (`data-block`, `#block=`, `npm run blocks:ids`).
Script `scripts/migrate-sections.mjs`, map `scripts/migrate-sections.map.json`.

## Done (1)

- rewritten `development-docs/steps-done/10.md`

## For your eye (1)

Each line: change the sense «section» to «section» (in Russian «секция»), keep the address; a line that is right as it is stays.

- `development-docs/steps-done/10.md:22` — «block» left — the sense «section» becomes «section»; the address (`data-block`) stays: «**Mistakes.** K10: the eyes on '127.0.0.1' saw the island stuck on its skeleton — 'next dev' blocks its dev resources for that origin; 'localhost' works. An edit of 'sandbox.mjs' under a running 'next»

## Then

`npm run prebuild`, `npx tsc --noEmit`, the build, `npm run eyes` on a page with sections, one commit.
