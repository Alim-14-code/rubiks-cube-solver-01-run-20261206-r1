// rubiks-cube-solver-01-run-20261206-r1: a 3x3x3 solver on the kit's two-phase Kociemba engine (cube.mjs /
// twophase.mjs). For each cube it first banks a guaranteed solution (the engine's first solution of at most 22
// moves), then hunts for a shorter one in three whole-cube orientations — U up, R up, F up — with a fixed node
// budget per orientation, keeping the shortest solution found. It stops trying further orientations once a
// solution of 19 moves or fewer is banked.
//
// Deterministic: every budget is a count of search nodes, never the clock; two runs produce byte-identical output.
// Node 22, plain JavaScript in a .ts file (erasable syntax only). No network, no files besides the inputs.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Tuned on the practice set (see README): a single orientation needs ~20M nodes to reach 20 moves, while a
// different up-axis often reaches it in 25M where the first needed 200M — orientation diversity beats brute force.
// 25M nodes per orientation: 30M was tried and gave byte-identical practice results at +8 s, so 25M stays.
const NODES_PER_ORIENTATION = 25000000;
const MAX_LENGTH = 20;
const STOP_AT = 19;

// ---------------------------------------------------------------- whole-cube rotations
// A rotation relabels the cube so another axis is up: the facelet string is permuted in 3D and its letters are
// remapped through the same rotation, so the rotated string still parses (its centres still name their faces).
// A solution of the rotated cube maps back through the inverse letter map. All 24 rotations are generated; the
// driver uses one per up-axis (U, R, F), each with a different front face.

const FACES = 'URFDLB';
const NORMALS = { U: [0, 1, 0], R: [1, 0, 0], F: [0, 0, 1], D: [0, -1, 0], L: [-1, 0, 0], B: [0, 0, -1] };

// 3D position of facelet (face f, row r, col c), 0-based, in the net's convention (F at the bottom of U's picture,
// F at the top of D's; x right, y up, z out of F).
function faceletPos(f, r, c) {
  if (f === 0) return [c - 1, 1, r - 1]; // U
  if (f === 3) return [c - 1, -1, 1 - r]; // D
  if (f === 1) return [1, 1 - r, 1 - c]; // R
  if (f === 4) return [-1, 1 - r, c - 1]; // L
  if (f === 2) return [c - 1, 1 - r, 1]; // F
  return [1 - c, 1 - r, -1]; // B
}
const POS2IDX = new Map();
for (let f = 0; f < 6; f++) {
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      POS2IDX.set(faceletPos(f, r, c).join(',') + '|' + NORMALS[FACES[f]].join(','), 9 * f + 3 * r + c);
    }
  }
}
const mmul = (M, v) => [
  M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2],
  M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2],
  M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2],
];
const minv = (M) => {
  const T = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) T[i][j] = M[j][i];
  return T;
};
function rotations() {
  const out = [];
  for (const p of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
    for (const s0 of [1, -1]) for (const s1 of [1, -1]) for (const s2 of [1, -1]) {
      const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
      M[0][p[0]] = s0; M[1][p[1]] = s1; M[2][p[2]] = s2;
      const det = M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1])
        - M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0])
        + M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0]);
      if (det === 1) out.push(M);
    }
  }
  return out;
}
function rotateFacelets(s, M) {
  const Mi = minv(M);
  const pi = {};
  for (const f of FACES) {
    const n2 = mmul(M, NORMALS[f]);
    pi[f] = FACES[Object.keys(NORMALS).findIndex((k) => NORMALS[k].join(',') === n2.join(','))];
  }
  const out = new Array(54);
  for (let f = 0; f < 6; f++) {
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const p = mmul(Mi, faceletPos(f, r, c));
        const n = mmul(Mi, NORMALS[FACES[f]]);
        out[9 * f + 3 * r + c] = pi[s[POS2IDX.get(p.join(',') + '|' + n.join(','))]];
      }
    }
  }
  return { facelets: out.join(''), pi };
}
function unrotateMoves(moves, pi) {
  const inv = {};
  for (const k of Object.keys(pi)) inv[pi[k]] = k;
  return moves.map((m) => FACES.indexOf(inv[FACES[(m / 3) | 0]]) * 3 + (m % 3));
}
function pickOrientations() {
  const byAxis = {};
  for (const M of rotations()) {
    const newU = Object.keys(NORMALS).find((f) => mmul(M, NORMALS[f]).join(',') === '0,1,0');
    const newF = Object.keys(NORMALS).find((f) => mmul(M, NORMALS[f]).join(',') === '0,0,1');
    (byAxis[newU] ??= []).push({ M, newF });
  }
  const out = [];
  for (const axis of ['U', 'R', 'F']) {
    const seen = new Set();
    for (const o of byAxis[axis]) {
      if (!seen.has(o.newF)) {
        seen.add(o.newF);
        out.push(o.M);
        if (seen.size >= 1) break;
      }
    }
  }
  return out;
}
const ORIENTATIONS = pickOrientations();

// ---------------------------------------------------------------- driver

initTables();
for (const id of readdirSync(I).sort()) {
  const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  const cube = Cube.fromFacelets(facelets);
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  // Fallback: the engine's first solution of at most 22 moves (one always exists: God's number is 20).
  const first = solve(cube, { maxLength: 22, first: true });
  let best = first.moves !== null ? first.moves.slice() : null;
  for (const M of ORIENTATIONS) {
    if (best !== null && best.length <= STOP_AT) break;
    const { facelets: rf, pi } = rotateFacelets(facelets, M);
    const rc = Cube.fromFacelets(rf);
    if (rc === null) throw new Error(`${id}: rotated cube does not parse`);
    const r = solve(rc, { maxLength: MAX_LENGTH, nodes: NODES_PER_ORIENTATION });
    if (r.moves !== null) {
      const back = unrotateMoves(r.moves, pi);
      if (best === null || back.length < best.length) best = back;
    }
  }
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), (best ?? []).map(moveName).join(' ') + '\n');
}
