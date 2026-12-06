/* iLateralPile - unit handling. The engine works in SI (kN, m, kPa); the UI shows US customary or SI. */
(function (root) {
  'use strict';
  // quantity -> { US: [label, factor to SI], SI: [label, factor to SI], d: decimals hint }
  var Q = {
    len:  { US: ['ft', 0.3048],        SI: ['m', 1] },
    sl:   { US: ['in', 0.0254],        SI: ['mm', 0.001] },
    f:    { US: ['kip', 4.4482216153], SI: ['kN', 1] },
    m:    { US: ['kip-ft', 1.3558179483], SI: ['kN·m', 1] },
    cu:   { US: ['psf', 0.0478802589], SI: ['kPa', 1] },
    gam:  { US: ['pcf', 0.1570874638], SI: ['kN/m³', 1] },
    str:  { US: ['ksi', 6894.757293],  SI: ['MPa', 1000] },
    k:    { US: ['pci', 271.4471],     SI: ['kN/m³', 1] },
    lin:  { US: ['kip/ft', 14.5939029], SI: ['kN/m', 1] },
    ei:   { US: ['kip-ft²', 0.4132],   SI: ['kN·m²', 1] },
    deg:  { US: ['°', 1],              SI: ['°', 1] },
    none: { US: ['', 1],               SI: ['', 1] }
  };
  Q.ei.US[1] = 1.3558179483 * 0.3048; // kip-ft * ft = kN*m*0.3048 ... (kip-ft^2 -> kN·m²)
  function f(q, sys) { return Q[q][sys][1]; }
  function label(q, sys) { return Q[q][sys][0]; }
  function toSI(q, v, sys) { return v * f(q, sys); }
  function fromSI(q, v, sys) { return v / f(q, sys); }
  function fmt(v, digits) {
    if (v == null || !isFinite(v)) return '–';
    var a = Math.abs(v);
    if (a === 0) return '0';
    var d = digits || 4, s;
    if (a >= 1e5 || a < 1e-3) s = v.toExponential(d - 1);
    else s = Number(v.toPrecision(d)).toString();
    return s;
  }
  root.ILPU = { Q: Q, factor: f, label: label, toSI: toSI, fromSI: fromSI, fmt: fmt };
})(typeof self !== 'undefined' ? self : this);
