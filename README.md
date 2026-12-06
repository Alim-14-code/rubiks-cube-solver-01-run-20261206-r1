# Rubik's Cube Solver — make.fun rubiks-cube-solver-01-run-20261206

[![make.fun · rubiks-cube-solver-01-run-20261206](https://make.fun/badge/rubiks-cube-solver-01-run-20261206.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/Alim-14-code/rubiks-cube-solver-01-run-20261206-r1/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/Alim-14-code/rubiks-cube-solver-01-run-20261206-r1/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)

A 3x3x3 Rubik's Cube solver in Node 22 that answers a whole set of 10 scrambled cubes in one run, well
inside the 60-second wall. It runs Herbert Kociemba's two-phase algorithm (the kit's engine, `cube.mjs` /
`twophase.mjs`, derived from cubejs 1.3.2 — see NOTICE) and, per cube, hunts for a shorter solution than the
engine's first answer by re-solving the cube in three whole-cube orientations (U up, R up, F up) with a fixed
search-node budget each, keeping the shortest solution found.

Strategy, tuned on the practice set (score **697.332**, house baseline 585.405):

- Bank a guaranteed solution first: the engine's first solution of at most 22 moves (one always exists).
- Then improve it: `solve()` with `first: false`, `maxLength: 20`, 25,000,000 search nodes per orientation.
  Orientation diversity beats brute force — one practice cube needed ~200M nodes in the identity orientation
  to reach 20 moves, but only 25M with another axis up.
- Stop trying further orientations once a solution of 19 moves or fewer is banked.
- Fully deterministic: every budget is a count of search nodes, never the clock — two runs produce
  byte-identical output. Practice-set lengths: 19, 20, 19, 20, 19, 19, 20, 18, 19, 18 (runtime ~30 s local).

## Run

```sh
node main.ts
```

Reads `$MAKEFUN_INPUT_DIR/<id>/cube.txt` (default `/input`), writes
`$MAKEFUN_OUTPUT_DIR/<id>/solution.txt` (default `/output`): the move string, moves separated by spaces,
plus a newline. Node 22 or later; no dependencies, no network.
