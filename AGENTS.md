# AGENTS.md — start here (any agent: Codex, Astra, Claude, others)

Checked against `main` on 2026-12-16. Short on purpose; every line was checked by running it.

1. **The rules are `CLAUDE.md`. Read it in full before you change anything.** It is the one working agreement
   for every agent on this repo, whatever its name says. Most of all: rule 10 (verify by looking, at the owner's
   screen: 2560 x 1300 at device pixel ratio 1), rule 15 (nothing may shimmer in motion, and blur is not a fix),
   rule 16 (buildings are made in Blender; the `data/apartments/*.json` recipes are legacy). Then read the top of
   `HANDOFF.md`.
2. **The product is v2, at `/v2/`** (`v2/`, three.js). The root address `/` still serves the old v1 app (`index.html`,
   `js/`). Look, speed and building work goes into v2. `window.__v2` in the page is the handle the checks use.
3. **Run it:** from the repo root, `python3 scripts/serve.py 8442`, then open `http://127.0.0.1:8442/v2/`.
   Add `?intro=0` to skip the opening flight.
4. **Check it:** `npm ci --prefix scripts/verify` once, then
   `VERIFY_URL=http://127.0.0.1:8442 node scripts/verify/<script>.mjs`. Chrome is found by itself (or set
   `CHROME_PATH`). On a Mac, headless Chrome draws on the CPU unless it gets `--use-angle=metal`; the v2 map tools
   pass it; for the others set `VERIFY_GL=hardware` (`v2-flycam.mjs` on the CPU did not finish in 220 s on this repo's
   Intel Mac; with it, all 20 checks in about 2 minutes). `scripts/verify/README.md` lists the timing traps; each one cost real hours.
5. **Downtown buildings:** the ranked job list, what each job must show, and a before/after proof that fails on a
   result that did not change are in `docs/astra/` (`DOWNTOWN-JOBS.md`, `scripts/verify/v2-proof.mjs`; added by pull request #686).
6. **Tiles need inputs that are not in this repo.** `scripts/v2/build_tiles.mjs` reads Blender builds and their
   packages from folders on the owner's Mac. Build one building at a time with `--only <slug>` (safe once pull request #687 is in; before it, `--only`
   rewrote every tile and could drop a third of the city), then check that
   `git status` shows only that tile plus `v2/tiles/manifest.json` and its inventory. A full rebuild on a machine
   with an incomplete export cache drops buildings.
7. **The repo is public.** No photographs, no keys, no personal details, nothing from outside the repo that names
   a person or a private path. Textures only from sources whose licence allows it, credited in `v2/credits.html`.

The previous `AGENTS.md` (a copy of the rules as of 2026-10-11, with the owner's dated directions of September and
October) is kept as `docs/AGENTS-2026-10-11.md` (unchanged apart from an out-of-date note on top). It is history: where it disagrees with `CLAUDE.md`,
`CLAUDE.md` wins.
