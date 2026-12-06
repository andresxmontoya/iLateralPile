'use strict';
// Run:  node --test web/tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const ILP = require('../js/core.js');

const near = (a, b, rel, msg) => {
  const tol = rel * Math.max(Math.abs(b), 1e-9) + 1e-9;
  assert.ok(Math.abs(a - b) <= tol, `${msg || ''} got ${a}, expected ${b} (rel ${rel})`);
};

const B = 0.305, E = 0.61, MY = 430;
const CLAY = { type: 'cohesive', cu: 47.9 };
const SAND = { type: 'cohesionless', gamma: 8.64, phi: 34 };
const pile = (head, L) => ({ b: B, L, e: E, head });

test('book example - cohesive', () => {
  let u = ILP.ultimate(CLAY, pile('free', 2.44), MY);
  assert.equal(u.mode, 'short'); near(u.Pult, 59.4, 0.005); near(u.Mmax, 77, 0.01);
  u = ILP.ultimate(CLAY, pile('free', 10), MY);
  assert.equal(u.mode, 'long'); near(u.Pult, 224, 0.005); near(u.Lcrit, 5.8, 0.01);
  u = ILP.ultimate(CLAY, pile('fixed', 10), MY);
  assert.equal(u.mode, 'long'); near(u.Pult, 419, 0.005); near(u.Lcrit, 7.27, 0.01);
  near(ILP.ultimate(CLAY, pile('fixed', 2.6), MY).Pult, 281, 0.01);
});

test('book example - cohesionless', () => {
  near(ILP.rankineKp(34), 3.54, 0.002);
  let u = ILP.ultimate(SAND, pile('free', 2.44), MY);
  near(u.Pult, 22.2, 0.005); near(u.f, 1.259, 0.005); near(u.Mmax, 32.2, 0.01);
  near(ILP.ultimate(SAND, pile('free', 12), MY).Pult, 153, 0.005);
  near(ILP.ultimate(SAND, pile('fixed', 3.59), MY).Pult, 180, 0.01);
  near(ILP.ultimate(SAND, pile('fixed', 6.25), MY).Pult, 251, 0.01);
});

test('design charts', () => {
  near(ILP.charts.figA3(2, 8) * 47.9 * B * B, 60, 0.02);
  const m = MY / (47.9 * B ** 3);
  near(ILP.charts.figA4Free(2, m) * 47.9 * B * B, 224, 0.01);
  near(ILP.charts.figA4Fixed(m) * 47.9 * B * B, 419, 0.01);
});

test('free-head diagram closes moment: M(0) = P e', () => {
  for (const soil of [CLAY, SAND]) for (const L of [2, 2.44, 3]) {
    const p = pile('free', L), u = ILP.ultimate(soil, p, MY), d = ILP.diagrams(soil, p, u);
    near(d.Mground, u.Pult * E, 1e-3, soil.type + ' L=' + L);
  }
});

test('beam: long pile vs Hetenyi / Matlock-Reese', () => {
  const EI = 36000, b = 0.305, kh = 20000;
  const beta = Math.pow(kh * b / (4 * EI), 0.25);
  let r = ILP.solvePile({ EI, L: 6 / beta, e: 0, b, kind: 'constant', k: kh, head: 'free', P: 50, nBelow: 240 });
  near(r.yGround, 2 * beta * 50 / (kh * b), 0.01);
  const nh = 8000, T = Math.pow(EI / nh, 0.2);
  r = ILP.solvePile({ EI, L: 6 * T, e: 0.5, b, kind: 'linear', k: nh, head: 'free', P: 40, nBelow: 240 });
  near(r.yGround, 2.435 * 40 * T ** 3 / EI + 1.623 * 20 * T ** 2 / EI, 0.015);
});

test('beam: rigid pile', () => {
  const r = ILP.solvePile({ EI: 2e7, L: 2, e: 0.8, b: 0.4, kind: 'linear', k: 12000, head: 'free', P: 30, nBelow: 100 });
  near(r.yGround, ILP.rigidHeadDeflection(30, 0.8, 2, 0.4, 'linear', 12000, 'free'), 0.01);
});

/* ---------------- parity with the Python reference implementation ---------------- */
const fx = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'tests', 'fixtures', 'parity.json'), 'utf8'));

test('parity: ultimate loads (216 cases)', () => {
  for (const c of fx.ultimate) {
    const u = ILP.ultimate(c.soil, c.pile, c.My, c.My_neg);
    const tag = JSON.stringify([c.soil.type, c.pile]);
    near(u.Pult, c.Pult, 1e-9, tag); assert.equal(u.mode, c.mode, tag);
    near(u.f, c.f, 1e-9, tag); near(u.g, c.g, 1e-9, tag); near(u.Mmax, c.Mmax, 1e-9, tag);
    near(u.Q, c.Q, 1e-9, tag); near(u.Lcrit, c.Lcrit, 1e-9, tag);
    for (const k in c.cands) { near(u.candidates[k].P, c.cands[k][0], 1e-9, tag + k); assert.equal(u.candidates[k].valid, c.cands[k][1], tag + k); }
    const d = ILP.diagrams(c.soil, c.pile, u, 40);
    assert.equal(d.z.length, c.diag.n, tag); near(d.zEnd, c.diag.z_end, 1e-9, tag);
    near(Math.min(...d.M), c.diag.Mmin, 1e-7, tag); near(Math.max(...d.M), c.diag.Mmax, 1e-7, tag);
    near(d.M[0], c.diag.M0, 1e-7, tag);
  }
});

test('parity: finite-element service response', () => {
  for (const c of fx.fe) {
    const r = ILP.serviceResponse({ EI: c.EI, L: c.L, e: c.e, b: c.b, kind: c.kind, k: c.k, head: c.head, P: c.P, Mt: c.Mt });
    const tag = JSON.stringify([c.kind, c.head, c.L, c.e]);
    near(r.yGround, c.y_ground, 1e-7, tag); near(r.yHead, c.y_head, 1e-7, tag);
    near(r.thetaGround, c.theta_ground, 1e-6, tag);
    near(Math.max(...Array.from(r.M).map(Math.abs)), c.M_absmax, 1e-6, tag); near(r.V[0], c.V_top, 1e-6, tag);
  }
});

test('parity: nonlinear p-y analysis (Python reference)', () => {
  assert.ok(fx.py.length >= 12);
  for (const c of fx.py) {
    const tag = c.name + ' ' + c.head + ' L=' + c.L;
    const o = { EI: c.EI, L: c.L, e: c.e, b: c.b, head: c.head, soil: c.soil };
    const r = ILP.pySolve(Object.assign({ P: c.P, Mt: c.head === 'free' ? -c.M : 0 }, o));
    assert.equal(r.converged, c.converged, tag); assert.equal(r.iters, c.iters, tag);
    near(r.yHead, c.y_head, 1e-7, tag); near(r.yGround, c.y_ground, 1e-7, tag); near(r.Mmax, c.M_max, 1e-7, tag);
    near(r.ratioMax, c.ratio_max, 1e-7, tag);
    near(Array.from(r.p).reduce((s, v) => s + Math.abs(v), 0), c.p_sum, 1e-7, tag);
    const lc = ILP.pyLoadCurve(Object.assign({ mr: c.M / c.P, yAllow: 0.0254 }, o), 450, 2 * c.P, 20);
    assert.equal(lc.status, c.curve.status, tag); assert.equal(lc.P.length, c.curve.n, tag);
    near(lc.yHead[lc.yHead.length - 1], c.curve.y_last, 1e-7, tag);
    if (c.curve.P_struct != null) near(lc.Pstruct, c.curve.P_struct, 1e-7, tag);
    if (c.curve.P_defl != null) near(lc.Pdefl, c.curve.P_defl, 1e-7, tag);
  }
});

test('parity: sections', () => {
  const pipes = [[0.305, 0.019, 40, 0], [0.4064, 0.0095, 45, 0], [0.6, 0.008, 50, 0.001], [0.9, 0.007, 35, 0]];
  pipes.forEach((p, i) => {
    const s = ILP.steelPipe(p[0], p[1], p[2] * 6894.757, undefined, p[3]), r = fx.sections.pipe[i];
    near(s.Mn, r.Mn, 1e-9); near(s.Z, r.Z, 1e-9); near(s.EI, r.EI, 1e-9); assert.equal(s.cls, r.class);
  });
  fx.sections.rc.forEach(c => {
    const a = c.args, s = ILP.rcCircular(a.D, a.cover, a.d_spiral, a.n_bars, a.d_bar, a.fc, a.fy, a.P_axial, a.spiral);
    near(s.Mn, c.res.Mn, 1e-7); near(s.phi, c.res.phi, 1e-9); near(s.c, c.res.c, 1e-7);
  });
});

test('parity: square RC pile section', () => {
  fx.rcsq.forEach(c => {
    const a = c.args, s = ILP.rcSquare(a.B, a.cover, a.d_tie, a.n_bars, a.d_bar, a.fc, a.fy, a.P_axial, a.spiral === true);
    near(s.Mn, c.res.Mn, 1e-7); near(s.phi, c.res.phi, 1e-9); near(s.c, c.res.c, 1e-7); near(s.P0, c.res.P0, 1e-12); assert.equal(s.nBars, c.res.n_bars);
  });
});

test('parity: full analysis', () => {
  for (const c of fx.full) {
    const i = c.input;
    const r = ILP.analyze({
      soil: i.soil, pile: i.pile, stiffness: i.stiffness,
      section: { kind: 'pipe', D: i.section.D, t: i.section.t, Fy: i.section.Fy },
      design: { Pa: i.design.Pa, Pu: i.design.Pu, FS: i.design.FS, phiR: i.design.phi_R, yAllow: i.design.y_allow }
    });
    near(r.ultimate.Pult, c.Pult, 1e-9); assert.equal(r.ultimate.mode, c.mode);
    for (const ck of r.checks) { near(ck.demand, c.checks[ck.id][0], 1e-6, ck.id); near(ck.capacity, c.checks[ck.id][1], 1e-9, ck.id); }
    near(r.service.yHead, c.y_head, 1e-7);
  }
});

test('ASCE 7-22 combinations', () => {
  const g = ILP.governingLoads({ D: 10, L: 5, W: 20, E: 30, S: 4 });
  const lr = Object.fromEntries(g.lrfd.map(r => [r.combo, r.value])), ad = Object.fromEntries(g.asd.map(r => [r.combo, r.value]));
  near(lr['1.2D + 1.0E + L + 0.2S'], 12 + 30 + 5 + 0.8, 1e-12);
  near(ad['D + 0.7E'], 31, 1e-12); near(ad['D + 0.6W'], 22, 1e-12);
});

// ---------------------------------------------------------------- p-y nonlinear analysis
const pyIntegP = r => { let s = 0; for (let i = r.iGround; i < r.z.length - 1; i++) s += 0.5 * (r.p[i] + r.p[i + 1]) * (r.z[i + 1] - r.z[i]); return s; };
const PYCLAY = { type: 'cohesive', cu: 71.8, gamma: 8.95, eps50: 0.01, J: 0.5, cyc: false };
test('p-y: Matlock curve shape (pu plateau at 8 y50, cube root below)', () => {
  const c = ILP.makeCurve(PYCLAY, 0.9144, 5);
  near(c.p(8 * c.y50) / c.pu, 1, 1e-12);
  near(c.p(c.y50) / c.pu, 0.5, 1e-12);
  near(c.p(-c.y50), -c.p(c.y50), 1e-12);
  near(c.pcap, Math.min((3 + 8.95 * 5 / 71.8 + 0.5 * 5 / 0.9144) * 71.8 * 0.9144, 9 * 71.8 * 0.9144), 1e-12);
});
test('p-y: static equilibrium sum(p dz) = P (clay and sand)', () => {
  const rc = ILP.pySolve({ EI: 1.4e5, L: 7.62, e: 0.9144, b: 0.9144, head: 'free', P: 133, soil: PYCLAY });
  assert.ok(rc.converged); near(pyIntegP(rc), 133, 1e-6);
  const rs = ILP.pySolve({ EI: 1.4e5, L: 10, e: 0.5, b: 0.6, head: 'free', P: 100, soil: { type: 'cohesionless', gamma: 9.5, phi: 35, knh: 16000 } });
  assert.ok(rs.converged); near(pyIntegP(rs), 100, 1e-6);
});
test('p-y: softening - deflection grows faster than load', () => {
  const o = { EI: 1.4e5, L: 7.62, e: 0.9144, b: 0.9144, head: 'free', soil: PYCLAY };
  const a = ILP.pySolve(Object.assign({ P: 50 }, o)), b2 = ILP.pySolve(Object.assign({ P: 200 }, o));
  assert.ok(Math.abs(b2.yHead) / Math.abs(a.yHead) > 4);
});
test('p-y: load curve stops at structural yield and interpolates it', () => {
  const lc = ILP.pyLoadCurve({ EI: 1.4e5, L: 7.62, e: 0.9144, b: 0.9144, head: 'free', soil: PYCLAY, yAllow: 0.0254 }, 400, 300, 30);
  assert.equal(lc.status, 'yield'); assert.ok(lc.Pstruct > 0 && lc.Pdefl > 0 && lc.Pdefl < lc.Pstruct);
});
