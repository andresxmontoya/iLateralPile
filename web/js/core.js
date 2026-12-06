/* iLateralPile - calculation core (JavaScript port of the Python package).
 *
 * Broms (1964a,b; 1965) ultimate lateral resistance of single piles, an elastic
 * Winkler beam for service-load deflections, AISC 360-22 / ACI 318-19 section
 * capacities and ASCE 7-22 load combinations.
 *
 * All quantities are SI-consistent (kN, m, kPa, kN/m3) - the UI converts to and
 * from U.S. customary units. Python and JS are kept identical; see
 * tests/test_parity.py and web/tests/core.test.js.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ILP = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SQ23 = Math.sqrt(2 / 3);            // 0.8165  (article: 0.816)
  var C_LONG = (2 / 3) * SQ23;            // 0.5443  (article: 0.544)
  var KSI = 6894.757293168, IN = 0.0254, FT = 0.3048, KIP = 4.4482216152605;
  var E_STEEL = 200e6;                     // kPa (29,000 ksi)

  function rankineKp(phi) { return Math.pow(Math.tan((45 + phi / 2) * Math.PI / 180), 2); }

  function quadPos(a, b, c) {
    var d = b * b - 4 * a * c;
    if (d < 0) return 0;
    return Math.max((-b + Math.sqrt(d)) / (2 * a), 0);
  }

  function bisectIncreasing(fun, hiGuess) {
    if (fun(0) >= 0) return 0;
    var hi = hiGuess || 1, lo = 0, i;
    for (i = 0; i < 200; i++) { if (fun(hi) > 0) break; hi *= 2; }
    for (i = 0; i < 200; i++) {
      var mid = 0.5 * (lo + hi);
      if (fun(mid) > 0) hi = mid; else lo = mid;
      if (hi - lo <= 1e-14 * Math.max(hi, 1)) break;
    }
    return 0.5 * (lo + hi);
  }

  function mode(name, P, o) {
    var m = { name: name, P: P, f: 0, g: 0, Mmax: 0, Mhead: 0, Q: 0, valid: true, Lcrit: 0 };
    for (var k in o) m[k] = o[k];
    return m;
  }

  /* ------------------------------------------------------------------ cohesive */
  function cohesiveFree(cu, b, L, e, My, Mt) {
    Mt = Mt || 0;
    var out = {}, lam = L / b - 1.5, eps = e / b + 1.5, mt = Mt / (cu * b * b * b);
    if (lam <= 0) out.short = mode('short', 0, {});
    else {
      var x = quadPos(1 / 36, eps + 0.5 * lam, mt - 2.25 * lam * lam);
      var P = x * cu * b * b, f = P / (9 * cu * b), g = L - 1.5 * b - f;
      out.short = mode('short', P, { f: f, g: g, Mmax: 2.25 * cu * b * g * g, valid: g >= -1e-9 });
    }
    var m = My / (cu * b * b * b);
    var xl = quadPos(1 / 18, eps, mt - m);
    var Pl = xl * cu * b * b, fl = Pl / (9 * cu * b), gl = Math.sqrt(My / (2.25 * cu * b));
    out.long = mode('long', Pl, { f: fl, g: gl, Mmax: My, Lcrit: 1.5 * b + fl + gl });
    return out;
  }

  function cohesiveFixed(cu, b, L, MyPos, MyNeg) {
    if (MyNeg == null) MyNeg = MyPos;
    var out = {}, lam = L / b - 1.5;
    var Ps = Math.max(9 * cu * b * (L - 1.5 * b), 0);
    out.short = mode('short', Ps, { f: L - 1.5 * b, Mhead: Ps * (0.5 * L + 0.75 * b) });
    if (lam > 0) {
      var m = MyNeg / (cu * b * b * b);
      var x = quadPos(1 / 36, 1.5 + 0.5 * lam, -(m + 2.25 * lam * lam));
      var P = x * cu * b * b, f = P / (9 * cu * b), g = L - 1.5 * b - f;
      out.intermediate = mode('intermediate', P, { f: f, g: g, Mhead: MyNeg,
        Mmax: 2.25 * cu * b * g * g, valid: g >= -1e-9 });
    } else out.intermediate = mode('intermediate', 0, { valid: false });
    var ml = (MyPos + MyNeg) / (cu * b * b * b);
    var xl = quadPos(1 / 18, 1.5, -ml);
    var Pl = xl * cu * b * b, fl = Pl / (9 * cu * b), gl = Math.sqrt(MyPos / (2.25 * cu * b));
    out.long = mode('long', Pl, { f: fl, g: gl, Mhead: MyNeg, Mmax: MyPos, Lcrit: 1.5 * b + fl + gl });
    return out;
  }

  /* ---------------------------------------------------------------- cohesionless */
  function cohesionlessFree(gamma, phi, b, L, e, My, Mt) {
    Mt = Mt || 0;
    var Kp = rankineKp(phi), K = gamma * b * Kp, out = {};
    var P = Math.max((0.5 * K * L * L * L - Mt) / (e + L), 0);
    var f = SQ23 * Math.sqrt(P / K);
    out.short = mode('short', P, { f: f, Mmax: P * (e + f) - P * f / 3 + Mt,
      Q: 1.5 * K * L * L - P, valid: f <= L + 1e-9 });
    var Pl = bisectIncreasing(function (p) { return p * e + C_LONG * p * Math.sqrt(p / K) + Mt - My; },
      Math.max(My / Math.max(e, 1e-9), 1));
    var fl = SQ23 * Math.sqrt(Pl / K);
    out.long = mode('long', Pl, { f: fl, Mmax: My, valid: fl <= L + 1e-9 });
    return out;
  }

  function cohesionlessFixed(gamma, phi, b, L, e, MyPos, MyNeg) {
    if (MyNeg == null) MyNeg = MyPos;
    var Kp = rankineKp(phi), K = gamma * b * Kp, out = {};
    var Ps = 1.5 * K * L * L;
    out.short = mode('short', Ps, { f: L, Mhead: Ps * 2 * L / 3 });
    var Pi = MyNeg / L + 0.5 * K * L * L, Q = K * L * L - MyNeg / L, fi = SQ23 * Math.sqrt(Pi / K);
    out.intermediate = mode('intermediate', Pi, { f: fi, Q: Q, Mhead: MyNeg,
      Mmax: Pi * fi * 2 / 3 - MyNeg, valid: Q >= -1e-9 });
    var tot = MyPos + MyNeg;
    var Pl = bisectIncreasing(function (p) { return p * e + C_LONG * p * Math.sqrt(p / K) - tot; },
      Math.max(tot / Math.max(e, 1e-9), 1));
    var fl = SQ23 * Math.sqrt(Pl / K);
    out.long = mode('long', Pl, { f: fl, Mhead: MyNeg, Mmax: MyPos, valid: fl <= L + 1e-9 });
    return out;
  }

  /* ------------------------------------------------------------------ governing */
  function ultimate(soil, pile, My, MyNeg) {
    var b = pile.b, L = pile.L, e = pile.e, head = pile.head || 'free';
    var Mt = head === 'free' ? (pile.Mt || 0) : 0, cands;
    if (soil.type === 'cohesive')
      cands = head === 'free' ? cohesiveFree(soil.cu, b, L, e, My, Mt) : cohesiveFixed(soil.cu, b, L, My, MyNeg);
    else
      cands = head === 'free' ? cohesionlessFree(soil.gamma, soil.phi, b, L, e, My, Mt)
        : cohesionlessFixed(soil.gamma, soil.phi, b, L, e, My, MyNeg);
    var gov = null, k;
    for (k in cands) if (cands[k].valid && (gov === null || cands[k].P < gov.P)) gov = cands[k];
    return { soil: soil.type, head: head, Pult: gov.P, mode: gov.name, f: gov.f, g: gov.g,
      Mmax: gov.Mmax, Mhead: gov.Mhead, Q: gov.Q, Lcrit: gov.Lcrit, candidates: cands,
      inputs: { b: b, L: L, e: e, My: My, Mt: Mt } };
  }

  function capacityVsLength(soil, pile, My, lengths, MyNeg) {
    return lengths.map(function (L) {
      var p = {}; for (var k in pile) p[k] = pile[k]; p.L = L;
      var u = ultimate(soil, p, My, MyNeg);
      return { L: L, P: u.Pult, mode: u.mode, cands: u.candidates };
    });
  }

  function freeHeadMomentAtLoad(soil, pile, P) {
    var b = pile.b, e = pile.e, Mt = pile.Mt || 0;
    if (soil.type === 'cohesive') {
      var f = P / (9 * soil.cu * b);
      return { M: P * (e + 1.5 * b + 0.5 * f) + Mt, f: f };
    }
    var K = soil.gamma * b * rankineKp(soil.phi), f2 = SQ23 * Math.sqrt(P / K);
    return { M: P * (e + f2) - P * f2 / 3 + Mt, f: f2 };
  }

  /* ----------------------------------------------------------------- diagrams */
  function diagrams(soil, pile, ult, n) {
    n = n || 240;
    var b = pile.b, L = pile.L, e = pile.e, head = ult.head, P = ult.Pult;
    var Mt = head === 'free' ? (pile.Mt || 0) : 0;
    var segs = [], Qend = 0, zEnd = L, Mtop = null, truncated = false, i;
    if (ult.soil === 'cohesive') {
      var q = 9 * soil.cu * b, z0 = 1.5 * b;
      if (head === 'fixed' && ult.mode === 'short') segs = [[z0, L, q, q]];
      else {
        var f = ult.f, gg;
        if (ult.mode === 'long') { zEnd = Math.min(L, 1.5 * b + f + ult.g); gg = zEnd - 1.5 * b - f; }
        else gg = ult.g;
        var zr = z0 + f + gg / 2;
        segs = [[z0, zr, q, q], [zr, z0 + f + gg, -q, -q]];
        zEnd = z0 + f + gg;
      }
    } else {
      var K = soil.gamma * b * rankineKp(soil.phi), slope = 3 * K;
      if (ult.mode === 'long') {
        zEnd = ult.f; segs = [[0, zEnd, 0, slope * zEnd]]; truncated = true;
        Mtop = head === 'free' ? (P * e + Mt) : (P * e - ult.Mhead);
      } else {
        segs = [[0, L, 0, slope * L]];
        if (ult.mode === 'intermediate' || (head === 'free' && ult.mode === 'short')) Qend = ult.Q;
      }
    }
    var set = {};
    function addZ(z) { set[Number(z.toFixed(12))] = 1; }
    addZ(0); addZ(zEnd);
    segs.forEach(function (s) { addZ(s[0]); addZ(s[1]); });
    for (i = 0; i <= n; i++) addZ(zEnd * i / n);
    var zs = Object.keys(set).map(Number).filter(function (z) { return z >= 0 && z <= zEnd + 1e-12; })
      .sort(function (a, c) { return a - c; });
    function intP(z) {
      var tot = 0;
      segs.forEach(function (s) {
        var hi = Math.min(z, s[1]);
        if (hi <= s[0]) return;
        var sl = (s[3] - s[2]) / (s[1] - s[0]);
        tot += 0.5 * (s[2] + s[2] + sl * (hi - s[0])) * (hi - s[0]);
      });
      return tot;
    }
    function pAt(z) {
      for (var j = 0; j < segs.length; j++) {
        var s = segs[j];
        if (z >= s[0] && z <= s[1]) return s[2] + (s[3] - s[2]) * (z - s[0]) / (s[1] - s[0]);
      }
      return 0;
    }
    var V = zs.map(function (z) { return P - intP(z); });
    var C = [0];
    for (i = 1; i < zs.length; i++) C.push(C[i - 1] + 0.5 * (V[i] + V[i - 1]) * (zs[i] - zs[i - 1]));
    var M = Mtop === null ? C.map(function (c) { return c - C[C.length - 1]; })
      : C.map(function (c) { return Mtop + c; });
    return { z: zs, p: zs.map(pAt), V: V, M: M, zEnd: zEnd, Q: Qend, truncated: truncated, Mground: M[0] };
  }

  /* ------------------------------------------------------- elastic beam (Winkler) */
  function solveDense(A, b, n) {           // in-place Gaussian elimination, partial pivoting
    var i, j, k, p, t, f;
    for (k = 0; k < n; k++) {
      p = k; t = Math.abs(A[k * n + k]);
      for (i = k + 1; i < n; i++) if (Math.abs(A[i * n + k]) > t) { t = Math.abs(A[i * n + k]); p = i; }
      if (p !== k) {
        for (j = 0; j < n; j++) { t = A[k * n + j]; A[k * n + j] = A[p * n + j]; A[p * n + j] = t; }
        t = b[k]; b[k] = b[p]; b[p] = t;
      }
      var piv = A[k * n + k];
      for (i = k + 1; i < n; i++) {
        f = A[i * n + k] / piv;
        if (f === 0) continue;
        for (j = k; j < n; j++) A[i * n + j] -= f * A[k * n + j];
        b[i] -= f * b[k];
      }
    }
    var x = new Float64Array(n);
    for (i = n - 1; i >= 0; i--) {
      t = b[i];
      for (j = i + 1; j < n; j++) t -= A[i * n + j] * x[j];
      x[i] = t / A[i * n + i];
    }
    return x;
  }

  function solvePile(o) {
    var EI = o.EI, L = o.L, e = o.e, b = o.b, kind = o.kind, k = o.k, head = o.head || 'free';
    var P = o.P == null ? 1 : o.P, Mt = o.Mt || 0, nb = o.nBelow || 120, i, j;
    var h = L / nb, na = e > 0 ? Math.max(2, Math.ceil(e / h)) : 0;
    var z = [];
    for (i = 0; i < na; i++) z.push(-e + e * i / na);
    for (i = 0; i <= nb; i++) z.push(L * i / nb);
    var N = z.length, nd = 2 * N;
    var K = new Float64Array(nd * nd);
    for (i = 0; i < N - 1; i++) {
      var hh = z[i + 1] - z[i], c = EI / (hh * hh * hh);
      var ke = [[12, 6 * hh, -12, 6 * hh], [6 * hh, 4 * hh * hh, -6 * hh, 2 * hh * hh],
        [-12, -6 * hh, 12, -6 * hh], [6 * hh, 2 * hh * hh, -6 * hh, 4 * hh * hh]];
      for (var r = 0; r < 4; r++) for (var s = 0; s < 4; s++) K[(2 * i + r) * nd + 2 * i + s] += c * ke[r][s];
    }
    function kline(zz) { return kind === 'constant' ? k * b : k * Math.max(zz, 0); }
    for (i = 0; i < N; i++) {
      if (z[i] < -1e-12) continue;
      var trib = 0;
      if (i > 0 && z[i - 1] >= -1e-12) trib += 0.5 * (z[i] - z[i - 1]);
      if (i < N - 1) trib += 0.5 * (z[i + 1] - z[i]);
      K[2 * i * nd + 2 * i] += kline(z[i]) * trib;
    }
    var free = [];
    for (i = 0; i < nd; i++) if (!(head === 'fixed' && i === 1)) free.push(i);
    var m = free.length, A = new Float64Array(m * m), rhs = new Float64Array(m);
    for (i = 0; i < m; i++) for (j = 0; j < m; j++) A[i * m + j] = K[free[i] * nd + free[j]];
    rhs[0] = P;
    if (head === 'free') rhs[1] = Mt;
    var xs = solveDense(A, rhs, m), sol = new Float64Array(nd);
    for (i = 0; i < m; i++) sol[free[i]] = xs[i];
    var y = new Float64Array(N), th = new Float64Array(N), M = new Float64Array(N),
      V = new Float64Array(N), cnt = new Float64Array(N), p = new Float64Array(N);
    for (i = 0; i < N; i++) { y[i] = sol[2 * i]; th[i] = sol[2 * i + 1]; }
    for (i = 0; i < N - 1; i++) {
      var h2 = z[i + 1] - z[i], y1 = y[i], t1 = th[i], y2 = y[i + 1], t2 = th[i + 1];
      [[0, i], [1, i + 1]].forEach(function (xn) {
        var xi = xn[0], nd_ = xn[1];
        var ypp = (-6 + 12 * xi) * y1 / (h2 * h2) + (-4 + 6 * xi) * t1 / h2 +
          (6 - 12 * xi) * y2 / (h2 * h2) + (-2 + 6 * xi) * t2 / h2;
        M[nd_] += EI * ypp;
        V[nd_] += EI * (12 * y1 / (h2 * h2 * h2) + 6 * t1 / (h2 * h2) - 12 * y2 / (h2 * h2 * h2) + 6 * t2 / (h2 * h2));
        cnt[nd_] += 1;
      });
    }
    for (i = 0; i < N; i++) { M[i] /= cnt[i]; V[i] /= cnt[i]; p[i] = z[i] >= -1e-12 ? kline(z[i]) * y[i] : 0; }
    return { z: z, y: y, theta: th, M: M, V: V, p: p, yGround: y[na], yHead: y[0], thetaGround: th[na], iGround: na };
  }

  /* the model is linear: superpose a unit load solution and a unit moment solution */
  function serviceResponse(o) {
    var base = { EI: o.EI, L: o.L, e: o.e, b: o.b, kind: o.kind, k: o.k, head: o.head, nBelow: o.nBelow };
    var u1 = solvePile(Object.assign({ P: 1, Mt: 0 }, base));
    var P = o.P, Mt = o.Mt || 0, u2 = null;
    if (o.head === 'free' && Mt !== 0) u2 = solvePile(Object.assign({ P: 0, Mt: 1 }, base));
    function comb(key) {
      var a = u1[key], out = new Float64Array(a.length);
      for (var i = 0; i < a.length; i++) out[i] = P * a[i] + (u2 ? Mt * u2[key][i] : 0);
      return out;
    }
    var res = { z: u1.z, y: comb('y'), theta: comb('theta'), M: comb('M'), V: comb('V'), p: comb('p'),
      iGround: u1.iGround, unit: u1, unitM: u2 };
    res.yGround = res.y[u1.iGround]; res.yHead = res.y[0]; res.thetaGround = res.theta[u1.iGround];
    return res;
  }

  function relativeStiffness(EI, kind, k, b) {
    return kind === 'constant' ? Math.pow(k * b / (4 * EI), 0.25) : Math.pow(k / EI, 0.2);
  }

  function rigidHeadDeflection(P, e, L, b, kind, k, head) {
    var s0 = kind === 'constant' ? k * b : 0, s1 = kind === 'constant' ? 0 : k;
    var I0 = s0 * L + s1 * L * L / 2, I1 = s0 * L * L / 2 + s1 * Math.pow(L, 3) / 3,
      I2 = s0 * Math.pow(L, 3) / 3 + s1 * Math.pow(L, 4) / 4;
    if (head === 'fixed') return P / I0;
    var det = -I0 * I2 + I1 * I1;
    return (P * (-I2) - (-I1) * (-P * e)) / det;
  }

  /* ------------------------------------------------------------------ sections */
  function steelPipe(D, t, Fy, E, corrosion) {
    E = E || E_STEEL; corrosion = corrosion || 0;
    var te = Math.max(t - corrosion, 1e-9), d = D - 2 * te;
    var A = Math.PI / 4 * (D * D - d * d), I = Math.PI / 64 * (Math.pow(D, 4) - Math.pow(d, 4));
    var S = I / (D / 2), Z = (Math.pow(D, 3) - Math.pow(d, 3)) / 6;
    var lam = D / te, lp = 0.07 * E / Fy, lr = 0.31 * E / Fy, Mp = Fy * Z, cls, Mn;
    if (lam <= lp) { cls = 'compact'; Mn = Mp; }
    else if (lam <= lr) { cls = 'noncompact'; Mn = Math.min((0.021 * E / lam + Fy) * S, Mp); }
    else { cls = 'slender'; Mn = Math.min(0.33 * E / lam, Fy) * S; }
    return { D: D, t: te, A: A, I: I, S: S, Z: Z, Mp: Mp, Mn: Mn, lambda: lam, lambdaP: lp,
      lambdaR: lr, cls: cls, EI: E * I, Py: Fy * A, Fy: Fy };
  }

  function flexureWithAxial(Mn, Pr, Pc) {
    var r = Pc > 0 ? Math.min(Math.abs(Pr) / Pc, 1) : 0;
    return r >= 0.2 ? Math.max(Mn * 9 / 8 * (1 - r), 0) : Mn * (1 - 0.5 * r);
  }

  function beta1(fcKpa) {
    var fc = fcKpa / KSI;
    return fc <= 4 ? 0.85 : Math.max(0.85 - 0.05 * (fc - 4), 0.65);
  }

  function rcCircular(D, cover, dSpiral, nBars, dBar, fc, fy, Pax, spiral, Es) {
    Es = Es || E_STEEL; Pax = Pax || 0; spiral = spiral !== false;
    var r = D / 2, rs = r - cover - dSpiral - dBar / 2, Ab = Math.PI * dBar * dBar / 4;
    var Ag = Math.PI * D * D / 4, Ast = nBars * Ab, b1 = beta1(fc), ey = fy / Es, i, d = [];
    for (i = 0; i < nBars; i++) d.push(r - rs * Math.cos(2 * Math.PI * i / nBars));
    function forces(c) {
      var a = Math.min(b1 * c, D), Ac, yb;
      if (a >= D - 1e-12) { Ac = Ag; yb = 0; }
      else {
        var al = Math.acos((r - a) / r), seg = al - Math.sin(al) * Math.cos(al);
        Ac = r * r * seg; yb = seg > 0 ? 2 * r * Math.pow(Math.sin(al), 3) / (3 * seg) : 0;
      }
      var Cc = 0.85 * fc * Ac, Pn = Cc, Mn = Cc * yb;
      for (var j = 0; j < d.length; j++) {
        var eps = 0.003 * (c - d[j]) / c, fs = Math.max(-fy, Math.min(fy, Es * eps));
        if (d[j] < a) fs -= 0.85 * fc;
        Pn += fs * Ab; Mn += fs * Ab * (r - d[j]);
      }
      return [Pn, Mn];
    }
    var P0 = 0.85 * fc * (Ag - Ast) + fy * Ast, lo = 1e-4 * D, hi = 30 * D;
    if (Pax >= forces(hi)[0] - 1e-9 || Pax <= forces(lo)[0] + 1e-9)
      return { Mn: 0, phi: 0.65, phiMn: 0, c: NaN, epsT: NaN, P0: P0, Ag: Ag, Ast: Ast, ok: false,
        Ec: 4700 * Math.sqrt(fc / 1000) * 1000, Ig: Math.PI * Math.pow(D, 4) / 64, beta1: b1 };
    for (i = 0; i < 200; i++) { var mid = 0.5 * (lo + hi); if (forces(mid)[0] < Pax) lo = mid; else hi = mid; }
    var c = 0.5 * (lo + hi), Mn = forces(c)[1], et = 0.003 * (Math.max.apply(null, d) - c) / c;
    var phiC = spiral ? 0.75 : 0.65, phi;
    if (et <= ey) phi = phiC; else if (et >= ey + 0.003) phi = 0.9;
    else phi = phiC + (0.9 - phiC) * (et - ey) / 0.003;
    return { Mn: Mn, phi: phi, phiMn: phi * Mn, c: c, epsT: et, P0: P0, Ag: Ag, Ast: Ast, ok: true,
      Ec: 4700 * Math.sqrt(fc / 1000) * 1000, Ig: Math.PI * Math.pow(D, 4) / 64, beta1: b1 };
  }

  /* ------------------------------------------------------------------ ASCE 7-22 */
  function roofMax(l) {
    var a = [l.Lr || 0, l.S || 0, l.R || 0];
    return a.reduce(function (m, v) { return Math.abs(v) > Math.abs(m) ? v : m; }, 0);
  }
  function bestOf(rows) {
    var best = {}, order = [];
    rows.forEach(function (r) {
      if (!(r[0] in best)) { best[r[0]] = r[1]; order.push(r[0]); }
      else if (Math.abs(r[1]) > Math.abs(best[r[0]])) best[r[0]] = r[1];
    });
    return order.map(function (k) { return { combo: k, value: best[k] }; })
      .sort(function (a, b) { return Math.abs(b.value) - Math.abs(a.value); });
  }
  function combos(l, kind) {
    var D = l.D || 0, L = l.L || 0, S = l.S || 0, W = l.W || 0, E = l.E || 0, ro = roofMax(l), rows = [];
    [1, -1].forEach(function (sw) {
      [1, -1].forEach(function (se) {
        var w = sw * W, e = se * E;
        if (kind === 'lrfd') rows.push(
          ['1.4D', 1.4 * D], ['1.2D + 1.6L + 0.5(Lr|S|R)', 1.2 * D + 1.6 * L + 0.5 * ro],
          ['1.2D + 1.6(Lr|S|R) + 0.5W', 1.2 * D + 1.6 * ro + 0.5 * w],
          ['1.2D + 1.6(Lr|S|R) + L', 1.2 * D + 1.6 * ro + L],
          ['1.2D + 1.0W + L + 0.5(Lr|S|R)', 1.2 * D + w + L + 0.5 * ro],
          ['1.2D + 1.0E + L + 0.2S', 1.2 * D + e + L + 0.2 * S],
          ['0.9D + 1.0W', 0.9 * D + w], ['0.9D + 1.0E', 0.9 * D + e]);
        else rows.push(
          ['D', D], ['D + L', D + L], ['D + (Lr|S|R)', D + ro],
          ['D + 0.75L + 0.75(Lr|S|R)', D + 0.75 * L + 0.75 * ro],
          ['D + 0.6W', D + 0.6 * w], ['D + 0.7E', D + 0.7 * e],
          ['D + 0.75L + 0.75(0.6W) + 0.75(Lr|S|R)', D + 0.75 * L + 0.45 * w + 0.75 * ro],
          ['D + 0.75L + 0.75(0.7E) + 0.75S', D + 0.75 * L + 0.525 * e + 0.75 * S],
          ['0.6D + 0.6W', 0.6 * D + 0.6 * w], ['0.6D + 0.7E', 0.6 * D + 0.7 * e]);
      });
    });
    return bestOf(rows);
  }
  function governingLoads(l) {
    var lr = combos(l, 'lrfd'), ad = combos(l, 'asd');
    return { Pu: Math.abs(lr[0].value), PuCombo: lr[0].combo, Pa: Math.abs(ad[0].value),
      PaCombo: ad[0].combo, lrfd: lr, asd: ad };
  }

  /* -------------------------------------------------------------------- analyze */
  function sectionProperties(sec) {
    var kind = sec.kind || 'custom';
    if (kind === 'custom')
      return { kind: kind, Mn: sec.My, MyEff: sec.My, MyNegEff: sec.MyNeg || sec.My, EI: sec.EI || null,
        D: null, phiB: null, notes: [] };
    if (kind === 'pipe') {
      var sp = steelPipe(sec.D, sec.t, sec.Fy, sec.E || E_STEEL, sec.corrosion || 0);
      var Pr = sec.Paxial || 0, Mn = Pr ? flexureWithAxial(sp.Mn, Pr, sp.Py) : sp.Mn, notes = [];
      if (sp.cls !== 'compact') notes.push('noncompactPipe');
      return { kind: kind, Mn: sp.Mn, MyEff: Mn, MyNegEff: Mn, EI: sp.EI, D: sp.D, phiB: 0.9, section: sp, notes: notes };
    }
    var r = rcCircular(sec.D, sec.cover, sec.dSpiral, sec.nBars, sec.dBar, sec.fc, sec.fy, sec.Paxial || 0, sec.spiral);
    return { kind: kind, Mn: r.Mn, MyEff: r.Mn, MyNegEff: r.Mn,
      EI: (sec.EIfactor == null ? 0.5 : sec.EIfactor) * r.Ec * r.Ig, D: sec.D, phiB: r.phi, section: r,
      notes: r.ok ? [] : ['rcOutOfRange'] };
  }

  function mkCheck(id, label, demand, cap, unit, basis) {
    var ratio = cap ? demand / cap : Infinity;
    return { id: id, label: label, demand: demand, capacity: cap, unit: unit, ratio: ratio,
      ok: ratio <= 1 + 1e-9, basis: basis };
  }

  function analyze(inp) {
    var soil = inp.soil, pile = Object.assign({ head: 'free', Mt: 0 }, inp.pile);
    var sec = sectionProperties(inp.section), des = inp.design || {}, stf = inp.stiffness || {};
    if (sec.D) pile.b = sec.D;
    var warnings = sec.notes.slice();
    var ult = ultimate(soil, pile, sec.MyEff, sec.MyNegEff);
    var kind = soil.type === 'cohesive' ? 'constant' : 'linear';
    var kraw = kind === 'constant' ? stf.kh : stf.nh, red = stf.reduction || 1, EI = sec.EI;
    var hasService = !!(kraw && EI), kEff = hasService ? kraw * red : null;
    var out = { section: sec, pile: pile, ultimate: ult, kind: kind, kEff: kEff, checks: [], warnings: warnings };
    if (soil.type === 'cohesionless') out.Kp = rankineKp(soil.phi);
    function service(P) {
      return serviceResponse({ EI: EI, L: pile.L, e: pile.e, b: pile.b, kind: kind, k: kEff,
        head: pile.head, P: P, Mt: pile.Mt || 0 });
    }
    var FS = des.FS || 2.5, phiR = des.phiR == null ? 0.6 : des.phiR, Om = des.OmegaB || 1.67;
    var phiB = des.phiB || sec.phiB || 0.9, Mn = sec.MyEff;
    function momentAt(P) {
      if (pile.head === 'free') return { M: freeHeadMomentAtLoad(soil, pile, P).M, how: 'broms' };
      if (hasService) { var r = service(P), m = 0; for (var i = 0; i < r.M.length; i++) m = Math.max(m, Math.abs(r.M[i])); return { M: m, how: 'winkler' }; }
      return null;
    }
    if (des.Pa) {
      out.checks.push(mkCheck('asd_cap', 'asd_cap', des.Pa, ult.Pult / FS, 'force', { FS: FS }));
      var ma = momentAt(des.Pa);
      if (ma && Mn) out.checks.push(mkCheck('asd_mom', 'asd_mom', ma.M, Mn / Om, 'moment', { Omega: Om, how: ma.how }));
      if (hasService) {
        var r = service(des.Pa), mm = 0;
        for (var i = 0; i < r.M.length; i++) mm = Math.max(mm, Math.abs(r.M[i]));
        out.service = { P: des.Pa, r: r, yGround: r.yGround, yHead: r.yHead, thetaGround: r.thetaGround, Mmax: mm };
        if (des.yAllow) out.checks.push(mkCheck('defl', 'defl', Math.abs(r.yHead), des.yAllow, 'length', { red: red }));
      }
      if (des.Pa > 0.5 * ult.Pult) warnings.push('elasticRange');
    }
    if (des.Pu) {
      out.checks.push(mkCheck('lrfd_cap', 'lrfd_cap', des.Pu, phiR * ult.Pult, 'force', { phiR: phiR }));
      var mu = momentAt(des.Pu);
      if (mu && Mn) out.checks.push(mkCheck('lrfd_mom', 'lrfd_mom', mu.M, phiB * Mn, 'moment', { phiB: phiB, how: mu.how }));
    }
    out.diagrams = diagrams(soil, pile, ult);
    return out;
  }

  /* ----------------------------------------------------- design-chart curves */
  var charts = {
    eBCohesive: [0, 1, 2, 4, 8, 16], eBCohesionless: [0, 1, 2, 4, 8, 16, 32],
    figA3: function (eb, Lb) { var lam = Lb - 1.5; return lam <= 0 ? 0 : quadPos(1 / 36, eb + 1.5 + 0.5 * lam, -2.25 * lam * lam); },
    figA4Free: function (eb, m) { return quadPos(1 / 18, eb + 1.5, -m); },
    figA4Fixed: function (m) { return quadPos(1 / 18, 1.5, -2 * m); },
    figA8Free: function (eb, mu) {
      var lo = 0, hi = 1, i;
      while (hi * (eb + C_LONG * Math.sqrt(hi)) < mu) hi *= 2;
      for (i = 0; i < 200; i++) { var mid = 0.5 * (lo + hi); if (mid * (eb + C_LONG * Math.sqrt(mid)) < mu) lo = mid; else hi = mid; }
      return 0.5 * (lo + hi);
    },
    figA8Fixed: function (mu) { return Math.pow(2 * mu / C_LONG, 2 / 3); }
  };

  return { SQ23: SQ23, C_LONG: C_LONG, KSI: KSI, IN: IN, FT: FT, KIP: KIP, E_STEEL: E_STEEL,
    rankineKp: rankineKp, cohesiveFree: cohesiveFree, cohesiveFixed: cohesiveFixed,
    cohesionlessFree: cohesionlessFree, cohesionlessFixed: cohesionlessFixed, ultimate: ultimate,
    capacityVsLength: capacityVsLength, freeHeadMomentAtLoad: freeHeadMomentAtLoad, diagrams: diagrams,
    solvePile: solvePile, serviceResponse: serviceResponse, relativeStiffness: relativeStiffness,
    rigidHeadDeflection: rigidHeadDeflection, steelPipe: steelPipe, flexureWithAxial: flexureWithAxial,
    rcCircular: rcCircular, beta1: beta1, combos: combos, governingLoads: governingLoads,
    sectionProperties: sectionProperties, analyze: analyze, charts: charts };
});
