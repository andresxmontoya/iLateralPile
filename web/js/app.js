/* iLateralPile - UI. Every chart is recomputed from ILP (core.js) whenever an input changes. */
(function () {
  'use strict';
  var U = ILPU, I = ILPI, ILP = window.ILP, Chart = ILPChart, t = I.t;
  var C = { free: '#2f78a8', cur: '#a8503a', fixed: '#b8892f', grey: '#bdb5aa', ink: '#4a5b6a', slate: '#3b4b5a' };

  /* ------------------------------------------------------------------ state (always SI) */
  function si(q, v) { return U.toSI(q, v, 'US'); }
  var PRESETS = {
    article: function () {
      return {
        meta: { name: 'Broms worked example (SI)', by: '', date: '' },
        soil: { type: 'cohesive', cu: 47.9, gamma: 8.64, phi: 34, eps50: 0.01, J: 0.5, cyc: 'static', kpy: 16300 }, stiff: { kh: 25000, nh: 5000, red: 1 },
        pile: { head: 'free', L: 2.44, e: 0.61, Mt: 0 },
        sec: { kind: 'custom', b: 0.305, My: 430, EI: 35000, D: 0.305, t: 0.019, Fy: 276000, Paxial: 0,
          Drc: 0.9144, Bsq: 0.6096, cover: 0.0762, dSpiral: 0.0127, nBars: 12, dBar: 0.0254, fc: 27579, fy: 413685, EIf: 0.5 },
        des: { Pa: 20, Ma: 6, Pu: 30, Mu: 9, FS: 2.5, phiR: 0.6, phiB: 0.9, Omega: 1.67, yAllow: 0.0127 },
        loads: { D: 0, L: 0, S: 0, W: 0, E: 0 }, opt: { py: 'on' }
      };
    },
    pipeSand: function () {
      return {
        meta: { name: '16-in pipe pile in sand (US)', by: '', date: '' },
        soil: { type: 'cohesionless', cu: si('cu', 1500), gamma: si('gam', 57), phi: 34, eps50: 0.01, J: 0.5, cyc: 'static', kpy: si('k', 60) }, stiff: { kh: si('k', 100), nh: si('k', 14), red: 1 },
        pile: { head: 'free', L: si('len', 30), e: si('len', 2), Mt: 0 },
        sec: { kind: 'pipe', b: si('sl', 16), My: 430, EI: 35000, D: si('sl', 16), t: si('sl', 0.5), Fy: si('str', 45), Paxial: si('f', 20),
          Drc: si('sl', 36), Bsq: si('sl', 24), cover: si('sl', 3), dSpiral: si('sl', 0.5), nBars: 12, dBar: si('sl', 1), fc: si('str', 4), fy: si('str', 60), EIf: 0.5 },
        des: { Pa: si('f', 12), Ma: si('m', 6), Pu: si('f', 18), Mu: si('m', 9), FS: 2.5, phiR: 0.6, phiB: 0.9, Omega: 1.67, yAllow: si('sl', 1) },
        loads: { D: 0, L: 0, S: 0, W: si('f', 15), E: 0 }, opt: { py: 'on' }
      };
    },
    rcClay: function () {
      return {
        meta: { name: '36-in RC drilled shaft in clay (US)', by: '', date: '' },
        soil: { type: 'cohesive', cu: si('cu', 1500), gamma: si('gam', 57), phi: 34, eps50: 0.01, J: 0.5, cyc: 'static', kpy: si('k', 60) }, stiff: { kh: si('k', 100), nh: si('k', 14), red: 1 },
        pile: { head: 'free', L: si('len', 25), e: si('len', 3), Mt: 0 },
        sec: { kind: 'rc', b: si('sl', 36), My: 430, EI: 35000, D: si('sl', 16), t: si('sl', 0.5), Fy: si('str', 45), Paxial: si('f', 150),
          Drc: si('sl', 36), Bsq: si('sl', 24), cover: si('sl', 3), dSpiral: si('sl', 0.5), nBars: 12, dBar: si('sl', 1), fc: si('str', 4), fy: si('str', 60), EIf: 0.5 },
        des: { Pa: si('f', 30), Ma: si('m', 20), Pu: si('f', 42), Mu: si('m', 28), FS: 2.5, phiR: 0.6, phiB: 0.9, Omega: 1.67, yAllow: si('sl', 0.75) },
        loads: { D: 0, L: 0, S: 0, W: si('f', 30), E: 0 }, opt: { py: 'on' }
      };
    }
  };
  var state = PRESETS.pipeSand();
  var ui = { sys: 'US', lang: 'en', tab: 'charts', sweep: 'e', views: {} };
  var res = null, errMsg = null;

  /* ------------------------------------------------------------------ small DOM helpers */
  function h(tag, attrs, kids) {
    var n = document.createElement(tag);
    if (attrs) for (var k in attrs) { if (k === 'text') n.textContent = attrs[k]; else if (k === 'class') n.className = attrs[k]; else if (attrs[k] != null) n.setAttribute(k, attrs[k]); }
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function $(id) { return document.getElementById(id); }
  function getp(path) { var o = state; path.split('.').forEach(function (k) { o = o[k]; }); return o; }
  function setp(path, v) { var a = path.split('.'), o = state; for (var i = 0; i < a.length - 1; i++) o = o[a[i]]; o[a[a.length - 1]] = v; }
  function F(q, v) { return U.fromSI(q, v, ui.sys); }
  function fmtU(q, v, d) { return U.fmt(F(q, v), d || 4) + ' ' + U.label(q, ui.sys); }
  function fnum(v, d) { return U.fmt(v, d || 4); }
  function linspace(a, b, n) { var o = []; for (var i = 0; i < n; i++) o.push(a + (b - a) * i / (n - 1)); return o; }
  function logspace(a, b, n) { var la = Math.log10(a), lb = Math.log10(b), o = []; for (var i = 0; i < n; i++) o.push(Math.pow(10, la + (lb - la) * i / (n - 1))); return o; }

  /* ------------------------------------------------------------------ input definitions */
  var isClay = function () { return state.soil.type === 'cohesive'; };
  var secIs = function (k) { return function () { return state.sec.kind === k; }; };
  var isRCk = function (k) { return k === 'rc' || k === 'rcsq'; };
  var secRC = function () { return isRCk(state.sec.kind); };
  var pyOn = function () { return !state.opt || state.opt.py !== 'off'; };
  var pyClay = function () { return pyOn() && isClay(); };
  var pySand = function () { return pyOn() && !isClay(); };
  var FIELDS = [
    { sec: 'soil', items: [
      { type: 'select', p: 'soil.type', lab: 'soilType', opts: [['cohesive', 'cohesive'], ['cohesionless', 'cohesionless']] },
      { p: 'soil.cu', q: 'cu', lab: 'cu', show: isClay, min: 1, ref: 1 },
      { p: 'soil.gamma', q: 'gam', lab: 'gamma', show: function () { return !isClay(); }, min: 0.1, ref: 1 },
      { p: 'soil.phi', q: 'deg', lab: 'phi', show: function () { return !isClay(); }, min: 20, max: 50, step: 0.5, ref: 1 }
    ] },
    { sec: 'pile', items: [
      { type: 'select', p: 'pile.head', lab: 'head', opts: [['free', 'free'], ['fixed', 'fixed']] },
      { p: 'pile.L', q: 'len', lab: 'L', min: 0.1 },
      { p: 'pile.e', q: 'len', lab: 'e', min: 0 }
    ] },
    { sec: 'section', items: [
      { type: 'select', p: 'sec.kind', lab: 'secKind', opts: [['pipe', 'pipe'], ['rc', 'rc'], ['rcsq', 'rcsq'], ['custom', 'custom']] },
      { p: 'sec.D', q: 'sl', lab: 'D', show: secIs('pipe'), min: 0.01 },
      { p: 'sec.t', q: 'sl', lab: 't', show: secIs('pipe'), min: 0.0001 },
      { p: 'sec.Fy', q: 'str', lab: 'Fy', show: secIs('pipe'), min: 1 },
      { p: 'sec.Drc', q: 'sl', lab: 'D', show: secIs('rc'), min: 0.1 },
      { p: 'sec.Bsq', q: 'sl', lab: 'Bsq', show: secIs('rcsq'), min: 0.1 },
      { p: 'sec.cover', q: 'sl', lab: 'cover', show: secRC, min: 0 },
      { p: 'sec.dSpiral', q: 'sl', lab: 'dSpiral', show: secIs('rc'), min: 0 },
      { p: 'sec.dSpiral', q: 'sl', lab: 'dTie', show: secIs('rcsq'), min: 0 },
      { p: 'sec.nBars', q: 'none', lab: 'nBars', show: secIs('rc'), min: 4, step: 1 },
      { p: 'sec.nBars', q: 'none', lab: 'nBarsSq', show: secIs('rcsq'), min: 4, step: 4 },
      { p: 'sec.dBar', q: 'sl', lab: 'dBar', show: secRC, min: 0.001 },
      { p: 'sec.fc', q: 'str', lab: 'fc', show: secRC, min: 1 },
      { p: 'sec.fy', q: 'str', lab: 'fyr', show: secRC, min: 1 },
      { p: 'sec.EIf', q: 'none', lab: 'EIf', show: secRC, min: 0.1, max: 1, step: 0.05 },
      { p: 'sec.b', q: 'sl', lab: 'b', show: secIs('custom'), min: 0.01 },
      { p: 'sec.My', q: 'm', lab: 'My', show: secIs('custom'), min: 0.001 },
      { p: 'sec.EI', q: 'ei', lab: 'EI', show: secIs('custom'), min: 1 },
      { p: 'sec.Paxial', q: 'f', lab: 'Paxial', show: function () { return state.sec.kind !== 'custom'; }, min: 0 },
      { type: 'secinfo' }
    ] },
    { sec: 'design', items: [
      { type: 'hdr', lab: 'loadsH' },
      { p: 'des.Pa', q: 'f', lab: 'Pa', min: 0 },
      { p: 'des.Ma', q: 'm', lab: 'Ma', show: function () { return state.pile.head === 'free'; } },
      { p: 'des.Pu', q: 'f', lab: 'Pu', min: 0 },
      { p: 'des.Mu', q: 'm', lab: 'Mu', show: function () { return state.pile.head === 'free'; } },
      { type: 'eeq' },
      { type: 'hdr', lab: 'factorsH' },
      { p: 'des.FS', q: 'none', lab: 'FS', min: 1, step: 0.1 },
      { p: 'des.phiR', q: 'none', lab: 'phiR', min: 0.1, max: 1, step: 0.05 },
      { p: 'des.phiB', q: 'none', lab: 'phiB', min: 0.1, max: 1, step: 0.05, show: function () { return !secRC(); } },
      { p: 'des.Omega', q: 'none', lab: 'Omega', min: 1, step: 0.01 },
      { p: 'des.yAllow', q: 'sl', lab: 'yAllow', min: 0, show: pyOn, ref: 1 }
    ] },
    { sec: 'optSec', items: [
      { type: 'select', p: 'opt.py', lab: 'optPy', opts: [['on', 'optOn'], ['off', 'optOff']] },
      { type: 'note', lab: 'optNote', show: pyOn },
      { p: 'soil.gamma', q: 'gam', lab: 'gamma', show: pyClay, min: 0.1, ref: 1 },
      { p: 'stiff.kh', q: 'k', lab: 'kh', show: pyClay, min: 0, ref: 1 },
      { p: 'stiff.nh', q: 'k', lab: 'nh', show: pySand, min: 0, ref: 1 },
      { type: 'terz', show: pySand },
      { p: 'stiff.red', q: 'none', lab: 'red', min: 0.05, max: 1.5, step: 0.05, help: 'redHelp', show: pyOn, ref: 1 },
      { type: 'vesic', show: pyClay },
      { type: 'hdr', lab: 'pyH', show: pyOn },
      { p: 'soil.eps50', q: 'none', lab: 'eps50', show: pyClay, min: 0.002, max: 0.05, step: 0.001, ref: 1 },
      { p: 'soil.J', q: 'none', lab: 'Jfac', show: pyClay, min: 0.25, max: 0.5, step: 0.05, ref: 1 },
      { p: 'soil.kpy', q: 'k', lab: 'kpy', show: pySand, min: 0, ref: 1 },
      { type: 'select', p: 'soil.cyc', lab: 'pyLoadType', opts: [['static', 'pyStatic'], ['cyclic', 'pyCyclic']], show: pyOn }
    ] }
  ];
  var inputEls = [];   // {el, def}

  mkNumber.used = {};
  function infoBtn(key) {
    var b = h('button', { type: 'button', class: 'info', 'aria-expanded': 'false', 'aria-label': 'ref', text: 'i' });
    b.addEventListener('click', function (ev) {
      ev.preventDefault(); ev.stopPropagation();
      var box = b.closest('.field, .helper-f').querySelector('.refbox'), open = box.hidden;
      box.hidden = !open; b.setAttribute('aria-expanded', open);
    });
    return b;
  }
  function mkNumber(def) {
    var id = 'in_' + def.p.replace('.', '_'); if (mkNumber.used[id]) id += '_' + def.lab; mkNumber.used[id] = 1;
    var inp = h('input', { type: 'number', id: id, inputmode: 'decimal', step: def.step || 'any', class: 'num' });
    if (def.min != null) inp.min = def.min; if (def.max != null) inp.max = def.max;
    var unit = h('span', { class: 'unit' });
    var row = h('label', { class: 'field', for: id }, [h('span', { class: 'lab' }, [h('span', { 'data-k': def.lab }), def.ref ? infoBtn() : null]), h('span', { class: 'ctl' }, [inp, unit])]);
    if (def.ref) row.appendChild(h('small', { class: 'refbox', hidden: '', 'data-k': 'ref_' + def.lab }));
    if (def.help) row.appendChild(h('small', { 'data-k': def.help, class: 'help' }));
    inp.addEventListener('input', function () {
      var v = parseFloat(inp.value);
      if (!isFinite(v)) return;
      setp(def.p, U.toSI(def.q, v, ui.sys));
      recompute();
    });
    inputEls.push({ row: row, inp: inp, unit: unit, def: def });
    return row;
  }
  function mkSelect(def) {
    var sel = h('select', { id: 'sel_' + def.p.replace('.', '_') });
    def.opts.forEach(function (o) { sel.appendChild(h('option', { value: o[0], 'data-k': o[1] })); });
    var row = h('label', { class: 'field wide', for: sel.id }, [h('span', { class: 'lab', 'data-k': def.lab }), h('span', { class: 'ctl' }, [sel])]);
    sel.addEventListener('change', function () { setp(def.p, sel.value); syncVisibility(); if (def.p === 'opt.py') { showTab(); } recompute(); });
    inputEls.push({ row: row, sel: sel, def: def });
    return row;
  }

  function buildSidebar() {
    var host = $('inputs');
    FIELDS.forEach(function (S) {
      var fs = h('fieldset', { class: 'grp' }, [h('legend', { 'data-k': S.sec })]);
      S.items.forEach(function (d) {
        var row;
        if (d.type === 'select') row = mkSelect(d);
        else if (d.type === 'terz') row = terzRow(d);
        else if (d.type === 'vesic') row = vesicRow(d);
        else if (d.type === 'secinfo') { row = h('div', { class: 'secinfo', id: 'secinfo' }); inputEls.push({ row: row, def: d }); }
        else if (d.type === 'note') { row = h('p', { class: 'help', 'data-k': d.lab }); inputEls.push({ row: row, def: d }); }
        else if (d.type === 'hdr') { row = h('div', { class: 'subhdr', 'data-k': d.lab }); inputEls.push({ row: row, def: d }); }
        else if (d.type === 'eeq') { row = h('div', { class: 'secinfo', id: 'eeqinfo' }); inputEls.push({ row: row, def: d }); }
        else row = mkNumber(d);
        fs.appendChild(row);
      });
      host.appendChild(fs);
    });
  }

  function terzRow(d) {
    var sel = h('select', { id: 'terz' }, [h('option', { value: '', 'data-k': 'terzPick' })]);
    [['loose', 'dry', 7], ['medium', 'dry', 21], ['dense', 'dry', 56], ['loose', 'subm', 4], ['medium', 'subm', 14], ['dense', 'subm', 34]].forEach(function (r) {
      sel.appendChild(h('option', { value: r[2], 'data-terz': r[0] + '|' + r[1] }));
    });
    sel.addEventListener('change', function () {
      if (!sel.value) return;
      state.stiff.nh = si('k', parseFloat(sel.value)); syncInputs(); recompute();
    });
    terzRow.update = function () {      // show the preset that matches the current nh (blank if the value was typed by hand)
      var m = '';
      Array.prototype.forEach.call(sel.options, function (o) { if (o.value && Math.abs(si('k', parseFloat(o.value)) - state.stiff.nh) < 1e-6 * Math.max(state.stiff.nh, 1)) m = o.value; });
      sel.value = m;
    };
    var row = h('label', { class: 'field wide', for: 'terz' }, [h('span', { class: 'lab', 'data-k': 'terz' }), h('span', { class: 'ctl' }, [sel])]);
    inputEls.push({ row: row, def: d });
    return row;
  }

  var vesicState = { Es: si('str', 1.5), nu: 0.4 };
  function vesicKh() {
    if (!res || !res.section.EI) return null;
    var b = res.pile.b, Es = vesicState.Es, nu = vesicState.nu;
    return 0.65 * Math.pow(Es * Math.pow(b, 4) / res.section.EI, 1 / 12) * Es / (b * (1 - nu * nu));
  }
  function vesicRow(d) {
    var es = h('input', { type: 'number', step: 'any', class: 'num', id: 'ves_es' }), nu = h('input', { type: 'number', step: 0.05, class: 'num', id: 'ves_nu', min: 0, max: 0.5 });
    var out = h('output', { id: 'ves_out' }), btn = h('button', { type: 'button', class: 'btn sm', 'data-k': 'apply' });
    var unitEs = h('span', { class: 'unit' });
    var box = h('div', { class: 'helper' }, [h('div', { class: 'helper-h', 'data-k': 'vesic' }),
      h('label', { class: 'field' }, [h('span', { class: 'lab' }, [h('span', { 'data-k': 'Es' }), infoBtn()]), h('span', { class: 'ctl' }, [es, unitEs]), h('small', { class: 'refbox', hidden: '', 'data-k': 'ref_Es' })]),
      h('label', { class: 'field' }, [h('span', { class: 'lab' }, [h('span', { 'data-k': 'nu' }), infoBtn()]), h('span', { class: 'ctl' }, [nu]), h('small', { class: 'refbox', hidden: '', 'data-k': 'ref_nu' })]),
      h('div', { class: 'helper-r' }, ['kh ≈ ', out, ' ', btn])]);
    es.addEventListener('input', function () { var v = parseFloat(es.value); if (isFinite(v) && v > 0) { vesicState.Es = U.toSI('str', v, ui.sys); updateVesic(); } });
    nu.addEventListener('input', function () { var v = parseFloat(nu.value); if (isFinite(v) && v >= 0 && v < 0.5) { vesicState.nu = v; updateVesic(); } });
    btn.addEventListener('click', function () { var k = vesicKh(); if (k) { state.stiff.kh = k; syncInputs(); recompute(); } });
    vesicRow.update = function () { es.value = fnum(F('str', vesicState.Es), 4); nu.value = vesicState.nu; unitEs.textContent = U.label('str', ui.sys); var k = vesicKh(); out.textContent = k ? fmtU('k', k, 3) : '–'; };
    inputEls.push({ row: box, def: d });
    return box;
  }
  function updateVesic() { if (vesicRow.update) vesicRow.update(); if (terzRow.update) terzRow.update(); }

  var loadInputs = {};
  function updateLoads() { renderEeq(); }

  function renderEeq() {
    var box = $('eeqinfo'); if (!box) return; box.textContent = '';
    var d = state.des;
    [['A', d.Pa, d.Ma, 'Pa'], ['U', d.Pu, d.Mu, 'Pu']].forEach(function (c) {
      if (!(c[1] > 0)) return;
      box.appendChild(h('div', { class: 'si-row' }, [h('span', { text: t('eEq') + ' (' + (c[0] === 'A' ? 'ASD' : 'LRFD') + ')' }), h('b', { text: fmtU('len', eEq(c[1], c[2]), 4) })]));
    });
  }
  function syncInputs() {
    inputEls.forEach(function (x) {
      if (x.inp) { x.inp.value = fnum(F(x.def.q, getp(x.def.p)), 5); x.unit.textContent = U.label(x.def.q, ui.sys); }
      if (x.sel) x.sel.value = getp(x.def.p);
    });
    for (var k in loadInputs) { loadInputs[k].inp.value = fnum(F('f', state.loads[k]), 5); loadInputs[k].unit.textContent = U.label('f', ui.sys); }
    $('meta_name').value = state.meta.name; $('meta_by').value = state.meta.by; $('meta_date').value = state.meta.date;
    updateVesic(); updateLoads(); syncVisibility(); if (window.__tabsBuilt) showTab();
  }
  function syncVisibility() {
    inputEls.forEach(function (x) { x.row.hidden = x.def.show ? !x.def.show() : false; });
  }
  function applyLabels() {
    document.documentElement.lang = I.get();
    document.querySelectorAll('[data-k]').forEach(function (n) { n.textContent = t(n.getAttribute('data-k')); });
    document.querySelectorAll('option[data-terz]').forEach(function (o) {
      var p = o.getAttribute('data-terz').split('|');
      o.textContent = t(p[0]) + ' (' + t(p[1]) + ') – ' + o.value + ' pci';
    });
    document.title = 'iLateralPile - ' + t('tag');
    $('lang').value = I.get();
  }

  /* ------------------------------------------------------------------ analysis */
  function buildInput() {
    var s = state, soil = s.soil.type === 'cohesive' ? { type: 'cohesive', cu: s.soil.cu } : { type: 'cohesionless', gamma: s.soil.gamma, phi: s.soil.phi };
    var sec;
    if (s.sec.kind === 'pipe') sec = { kind: 'pipe', D: s.sec.D, t: s.sec.t, Fy: s.sec.Fy, Paxial: s.sec.Paxial };
    else if (s.sec.kind === 'rc') sec = { kind: 'rc', D: s.sec.Drc, cover: s.sec.cover, dSpiral: s.sec.dSpiral, nBars: Math.round(s.sec.nBars), dBar: s.sec.dBar, fc: s.sec.fc, fy: s.sec.fy, Paxial: s.sec.Paxial, spiral: true, EIfactor: s.sec.EIf };
    else if (s.sec.kind === 'rcsq') sec = { kind: 'rcsq', D: s.sec.Bsq, cover: s.sec.cover, dSpiral: s.sec.dSpiral, nBars: Math.max(4, Math.round(s.sec.nBars / 4) * 4), dBar: s.sec.dBar, fc: s.sec.fc, fy: s.sec.fy, Paxial: s.sec.Paxial, EIfactor: s.sec.EIf };
    else sec = { kind: 'custom', My: s.sec.My, MyNeg: s.sec.My, EI: s.sec.EI };
    var des = { Pa: s.des.Pa, Pu: s.des.Pu, FS: s.des.FS, phiR: s.des.phiR, OmegaB: s.des.Omega, yAllow: pyOn() ? s.des.yAllow : 0 };
    if (!isRCk(s.sec.kind)) des.phiB = s.des.phiB;
    return { soil: soil, pile: { b: s.sec.b, L: s.pile.L, e: s.pile.e, head: s.pile.head, Mt: s.pile.Mt }, section: sec, design: des,
      stiffness: pyOn() ? { kh: s.stiff.kh, nh: s.stiff.nh, reduction: s.stiff.red } : { kh: 0, nh: 0, reduction: 1 } };
  }

  /* Load cases. The engineer enters the governing shear V and its concomitant moment M at the pile head.
     Under proportional loading the pair is equivalent to a lateral load V acting at e_eq = e + M/V above ground
     (Broms: a head moment is handled as extra eccentricity). Service deflections use the real geometry (e, M). */
  function eEq(P, M) { return state.pile.e + (state.pile.head === 'free' && P > 0 ? M / P : 0); }
  function runCase(kind) {
    var d = state.des, P = kind === 'A' ? d.Pa : d.Pu, M = kind === 'A' ? d.Ma : d.Mu, inp = buildInput();
    inp.pile.e = eEq(P, M); inp.pile.Mt = 0;
    var des = { FS: d.FS, phiR: d.phiR, OmegaB: d.Omega, yAllow: 0 };
    if (!isRCk(state.sec.kind)) des.phiB = d.phiB;
    if (kind === 'A') des.Pa = P; else des.Pu = P;
    inp.design = des;
    return ILP.analyze(inp);
  }
  function svcResp(P, M) {
    var head = state.pile.head;
    return ILP.serviceResponse({ EI: res.section.EI, L: res.pile.L, e: state.pile.e, b: res.pile.b, kind: res.kind, k: res.kEff, head: head, P: P, Mt: head === 'free' ? -(M || 0) : 0 });   // engine: positive Mt opposes P; V and M are taken in the same sense (overturning), so Mt = -M
  }
  var resA = null, resU = null;
  function recompute() {
    errMsg = null;
    try {
      resA = runCase('A'); resU = runCase('U');
      res = state.des.Pu > 0 ? resU : resA;
      var checks = resA.checks.concat(resU.checks), ws = resA.warnings.concat(resU.warnings).filter(function (w, i, a) { return a.indexOf(w) === i; });
      res.service = null; pyCache = null;
      if (pyOn() && state.des.Pa > 0 && res.kEff && res.section.EI) {
        var r = svcResp(state.des.Pa, state.des.Ma), yh = Math.abs(r.yHead);
        res.service = { P: state.des.Pa, r: r, yGround: r.yGround, yHead: r.yHead };
        if (state.des.yAllow) { var rt = yh / state.des.yAllow; checks.splice(2, 0, { id: 'defl', demand: yh, capacity: state.des.yAllow, unit: 'length', ratio: rt, ok: rt <= 1 + 1e-9 }); }
      }
      if (state.pile.head === 'fixed' && (state.des.Ma || state.des.Mu)) ws.push('fixedMoment');
      res.checks = checks; res.warnings = ws;
    } catch (err) { res = null; resA = resU = null; errMsg = String(err && err.message || err); }
    renderKPIs(); renderSecInfo(); updateVesic(); updateLoads(); renderTab();
  }

  /* ------------------------------------------------------------------ KPIs */
  function renderKPIs() {
    var box = $('kpis'); box.textContent = '';
    if (!res) { box.appendChild(h('div', { class: 'kpi err', text: t('err') + (errMsg ? ': ' + errMsg : '') })); return; }
    var u = res.ultimate, des = state.des;
    function card(lab, val, sub, cls) { box.appendChild(h('div', { class: 'kpi ' + (cls || '') }, [h('div', { class: 'kpi-l', text: lab }), h('div', { class: 'kpi-v', text: val }), h('div', { class: 'kpi-s', text: sub || '' })])); }
    card(t('kPult'), fmtU('f', u.Pult, 4), t('mode') + ': ' + t(u.mode) + (state.pile.head === 'free' && res.pile.e !== state.pile.e ? ' · e eq = ' + fmtU('len', res.pile.e, 3) : ''));
    var uA = (des.Pa > 0 ? resA : res).ultimate;
    card(t('kPa'), fmtU('f', uA.Pult / (des.FS || 1), 4), 'FS = ' + fnum(des.FS, 3) + (des.Pa > 0 ? ' · Pult = ' + fmtU('f', uA.Pult, 4) : ''));
    card(t('kPhi'), fmtU('f', (des.phiR || 0) * u.Pult, 4), 'φR = ' + fnum(des.phiR, 3));
    if (pyOn()) card(t('kDef'), res.service ? fmtU('sl', Math.abs(res.service.yHead), 3) : '–', res.service ? 'Pa = ' + fmtU('f', res.service.P, 3) : t('noService').slice(0, 0));
    var bad = res.checks.filter(function (c) { return !c.ok; }), n = res.checks.length;
    var cls = !n ? 'neutral' : bad.length ? 'ng' : 'ok', icon = !n ? '–' : bad.length ? '✖' : '✔';
    card(t('kStatus'), icon + ' ' + (!n ? t('noChecks') : bad.length ? t('fail') : t('pass')), n ? (n - bad.length) + ' / ' + n : '', cls);
  }
  function renderSecInfo() {
    var box = $('secinfo'); if (!box) return;
    box.textContent = '';
    if (!res) return;
    var s = res.section, rows = [];
    if (s.kind === 'pipe') { var p = s.section; rows = [['Mn', fmtU('m', s.Mn, 4)], ['Mp = Fy·Z', fmtU('m', p.Mp, 4)], ['D/t', fnum(p.lambda, 3) + ' (' + p.cls + ')'], ['EI', fmtU('ei', s.EI, 4)]]; }
    else if (s.kind === 'rc' || s.kind === 'rcsq') { var r = s.section; rows = [['Mn', fmtU('m', r.Mn, 4)], ['φ', fnum(r.phi, 3)], ['φMn', fmtU('m', r.phiMn, 4)], ['EIeff', fmtU('ei', s.EI, 4)]]; }
    else rows = [['My', fmtU('m', s.Mn, 4)], ['EI', fmtU('ei', s.EI, 4)]];
    rows.forEach(function (r) { box.appendChild(h('div', { class: 'si-row' }, [h('span', { text: r[0] }), h('b', { text: r[1] })])); });
  }

  /* ------------------------------------------------------------------ chart plumbing */
  var instances = {}, cfgs = {};
  function card(id, title, opts) {
    opts = opts || {};
    var box = h('div', { class: 'chart-box', id: id });
    var btn = h('button', { type: 'button', class: 'btn sm ghost', 'aria-pressed': 'false' });
    var head = h('div', { class: 'card-h' }, [h('h3', { text: title }), opts.extra || null, btn]);
    var el = h('section', { class: 'card ' + (opts.cls || '') }, [head, box, opts.note ? h('p', { class: 'cnote', text: opts.note }) : null]);
    btn.textContent = t('table');
    btn.addEventListener('click', function () {
      ui.views[id] = !ui.views[id]; btn.setAttribute('aria-pressed', ui.views[id]); btn.textContent = ui.views[id] ? t('chartView') : t('table');
      plot(id, cfgs[id]);
    });
    el._btn = btn;
    return el;
  }
  function plot(id, cfg) {
    var box = $(id); if (!box) return;
    cfgs[id] = cfg;
    if (!cfg) { box.textContent = ''; instances[id] = null; return; }
    if (ui.views[id]) { if (instances[id] && instances[id].ro) instances[id].ro.disconnect(); instances[id] = null; box.textContent = ''; box.className = 'chart-box tbl'; box.appendChild(Chart.table(cfg)); return; }
    box.className = 'chart-box';
    if (!instances[id] || instances[id].box !== box || !box.classList.contains('ilp-chart')) {
      if (instances[id] && instances[id].ro) instances[id].ro.disconnect();
      box.textContent = '';
      instances[id] = new Chart(box, cfg);
    } else instances[id].setConfig(cfg);
  }

  function axisDomain(vals, pad) {
    var lo = Math.min.apply(null, vals.concat([0])), hi = Math.max.apply(null, vals.concat([0]));
    if (hi === lo) hi = lo + 1;
    var p = (hi - lo) * (pad == null ? 0.08 : pad);
    return [lo < 0 ? lo - p : 0, hi > 0 ? hi + p : 0];
  }
  function niceLog(vals) {
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    return [Math.pow(10, Math.floor(Math.log10(lo))), Math.pow(10, Math.ceil(Math.log10(hi)))];
  }
  function sysMark(label) { return label; }
  function mapPts(pts, fx, fy) { return pts.map(function (p) { return [fx(p[0]), fy(p[1])]; }); }

  /* ------------------------------------------------------------------ tab 1: design charts */
  function chartsTab() {
    var host = $('tab-charts'); host.textContent = '';
    host.appendChild(h('p', { class: 'note', text: t('chartsNote') }));
    var grid = h('div', { class: 'grid2' });
    if (isClay()) { grid.appendChild(card('ch_a3', t('figA3'))); grid.appendChild(card('ch_a4', t('figA4'))); }
    else { grid.appendChild(card('ch_s', t('figShortSand'))); grid.appendChild(card('ch_a8', t('figA8'))); }
    host.appendChild(grid);
  }
  function drawCharts() {
    if (!res) { ['ch_a3', 'ch_a4', 'ch_s', 'ch_a8'].forEach(function (i) { plot(i, null); }); return; }
    var u = res.ultimate, p = res.pile, b = p.b, L = p.L, e = p.e, Lb = L / b, eb = e / b, head = p.head;
    var My = res.section.MyEff, MyN = res.section.MyNegEff, myAvg = 0.5 * (My + MyN);
    var fam = isClay() ? ILP.charts.eBCohesive : ILP.charts.eBCohesionless;
    function famLabel(x) { return 'e/b = ' + x; }
    if (isClay()) {
      var cu = state.soil.cu, nrm = cu * b * b, m = My / (cu * b * b * b), mAvg = myAvg / (cu * b * b * b);
      // ---- A.3
      var Lmax = Math.max(12, Math.ceil(Lb * 1.3)), xs = linspace(1.5, Lmax, 70), series = [];
      fam.forEach(function (x) { series.push({ name: famLabel(x), color: C.grey, width: 1.25, label: 'e/b ' + x, legend: false, pts: xs.map(function (l) { return [l, ILP.charts.figA3(x, l)]; }) }); });
      series.push({ name: 'Fixed head', color: C.fixed, width: 2, label: t('fixedHead'), pts: xs.map(function (l) { return [l, 9 * (l - 1.5)]; }) });
      var plateau = head === 'free' ? ILP.charts.figA4Free(eb, m) : ILP.charts.figA4Fixed(mAvg);
      if (head === 'free') series.push({ name: 'e/b = ' + fnum(eb, 3) + ' (' + t('currentDesign') + ')', color: C.cur, width: 2.5, pts: xs.map(function (l) { return [l, ILP.charts.figA3(eb, l)]; }) });
      var pt = u.candidates.short.P / nrm;
      plot('ch_a3', {
        title: t('figA3'), series: series, x: { domain: [0, Lmax], label: t('xLb') }, y: { domain: [0, Math.max(plateau * 1.35, pt * 1.25)], label: t('yPcub'), fmt: function (v) { return fnum(v, 4); } },
        hlines: [{ y: plateau, color: C.cur, label: t('longLimit'), anchor: 'start', dy: -5 }],
        points: [{ x: Lb, y: pt, color: C.cur, label: fnum(F('f', u.candidates.short.P), 3) + ' ' + U.label('f', ui.sys), legend: t('currentDesign') }], aspect: 0.8
      });
      // ---- A.4
      var lo = Math.pow(10, Math.min(0, Math.floor(Math.log10(Math.max(m, 1e-3))) - 1)), hi = Math.pow(10, Math.max(3, Math.ceil(Math.log10(m)) + 1)), ms = logspace(lo, hi, 80), s4 = [];
      fam.forEach(function (x) { s4.push({ name: famLabel(x), color: C.grey, width: 1.25, label: 'e/b ' + x, legend: false, pts: ms.map(function (mm) { return [mm, ILP.charts.figA4Free(x, mm)]; }) }); });
      s4.push({ name: t('fixedHead'), color: head === 'fixed' ? C.cur : C.fixed, width: head === 'fixed' ? 2.5 : 2, label: t('fixedHead'), pts: ms.map(function (mm) { return [mm, ILP.charts.figA4Fixed(mm)]; }) });
      if (head === 'free') s4.push({ name: 'e/b = ' + fnum(eb, 3) + ' (' + t('currentDesign') + ')', color: C.cur, width: 2.5, pts: ms.map(function (mm) { return [mm, ILP.charts.figA4Free(eb, mm)]; }) });
      var ymax = Math.max.apply(null, s4.map(function (s) { return s.pts[s.pts.length - 1][1]; }));
      var ptL = u.candidates.long.P / nrm;
      plot('ch_a4', { title: t('figA4'), series: s4, x: { type: 'log', domain: [lo, hi], label: t('xMcu') }, y: { domain: [0, ymax * 1.05], label: t('yPcub') },
        points: [{ x: head === 'free' ? m : mAvg, y: ptL, color: C.cur, label: fnum(F('f', u.candidates.long.P), 3) + ' ' + U.label('f', ui.sys), legend: t('currentDesign') }], aspect: 0.8 });
    } else {
      var g = state.soil.gamma, Kp = res.Kp, K3 = g * Kp * b * b * b, mu = My / (g * Kp * Math.pow(b, 4)), muAvg = myAvg / (g * Kp * Math.pow(b, 4));
      var Lmx = Math.max(10, Math.ceil(Lb * 1.3)), xl = linspace(1, Lmx, 70), ss = [];
      fam.forEach(function (x) { ss.push({ name: famLabel(x), color: C.grey, width: 1.25, label: 'e/b ' + x, legend: false, pts: xl.map(function (l) { return [l, 0.5 * l * l * l / (x + l)]; }) }); });
      ss.push({ name: t('fixedHead'), color: C.fixed, width: 2, label: t('fixedHead'), pts: xl.map(function (l) { return [l, 1.5 * l * l]; }) });
      if (head === 'free') ss.push({ name: 'e/b = ' + fnum(eb, 3) + ' (' + t('currentDesign') + ')', color: C.cur, width: 2.5, pts: xl.map(function (l) { return [l, 0.5 * l * l * l / (eb + l)]; }) });
      var plat = head === 'free' ? ILP.charts.figA8Free(eb, mu) : ILP.charts.figA8Fixed(muAvg), pS = u.candidates.short.P / K3;
      plot('ch_s', { title: t('figShortSand'), series: ss, x: { domain: [0, Lmx], label: t('xLb') }, y: { domain: [0, Math.max(plat * 1.35, pS * 1.25)], label: t('ySand') },
        hlines: [{ y: plat, color: C.cur, label: t('longLimit'), anchor: 'start', dy: -5 }],
        points: [{ x: Lb, y: pS, color: C.cur, label: fnum(F('f', u.candidates.short.P), 3) + ' ' + U.label('f', ui.sys), legend: t('currentDesign') }], aspect: 0.8 });
      var lo8 = Math.pow(10, Math.min(0, Math.floor(Math.log10(Math.max(mu, 1e-3))) - 1)), hi8 = Math.pow(10, Math.max(3, Math.ceil(Math.log10(mu)) + 1)), mus = logspace(lo8, hi8, 80), s8 = [];
      fam.forEach(function (x) { s8.push({ name: famLabel(x), color: C.grey, width: 1.25, label: 'e/b ' + x, legend: false, pts: mus.map(function (q) { return [q, ILP.charts.figA8Free(x, q)]; }) }); });
      s8.push({ name: t('fixedHead'), color: head === 'fixed' ? C.cur : C.fixed, width: head === 'fixed' ? 2.5 : 2, label: t('fixedHead'), pts: mus.map(function (q) { return [q, ILP.charts.figA8Fixed(q)]; }) });
      if (head === 'free') s8.push({ name: 'e/b = ' + fnum(eb, 3) + ' (' + t('currentDesign') + ')', color: C.cur, width: 2.5, pts: mus.map(function (q) { return [q, ILP.charts.figA8Free(eb, q)]; }) });
      var allY = []; s8.forEach(function (s) { s.pts.forEach(function (q) { allY.push(q[1]); }); });
      var yd = niceLog(allY.filter(function (v) { return v > 0; }));
      plot('ch_a8', { title: t('figA8'), series: s8, x: { type: 'log', domain: [lo8, hi8], label: t('xMsand') }, y: { type: 'log', domain: yd, label: t('ySand') },
        points: [{ x: head === 'free' ? mu : muAvg, y: u.candidates.long.P / K3, color: C.cur, label: fnum(F('f', u.candidates.long.P), 3) + ' ' + U.label('f', ui.sys), legend: t('currentDesign') }], aspect: 0.8 });
    }
  }

  /* ------------------------------------------------------------------ tab 2: capacity vs length */
  function lengthTab() {
    var host = $('tab-length'); host.textContent = '';
    var sel = h('select', { id: 'sweepSel' }, [h('option', { value: 'e', text: t('sweepE') }), h('option', { value: 'My', text: t('sweepMy') }), h('option', { value: 's', text: t('sweepS') })]);
    sel.value = ui.sweep; sel.addEventListener('change', function () { ui.sweep = sel.value; drawSweep(); });
    host.appendChild(card('ch_len', t('capLen'), { cls: 'wide' }));
    host.appendChild(card('ch_sweep', t('sweep'), { cls: 'wide', extra: h('label', { class: 'inline' }, [t('sweepVar') + ' ', sel]), note: t('sweepNote') }));
  }
  function ultSafe(soil, pile, My, MyN) { try { var r = ILP.ultimate(soil, pile, My, MyN); return r.Pult; } catch (e) { return NaN; } }
  function drawLength() {
    if (!res) { plot('ch_len', null); return; }
    var p = res.pile, b = p.b, My = res.section.MyEff, MyN = res.section.MyNegEff, soil = res.ultimate.soil === 'cohesive' ? { type: 'cohesive', cu: state.soil.cu } : { type: 'cohesionless', gamma: state.soil.gamma, phi: state.soil.phi };
    var Lmax = Math.max(2 * p.L, 20 * b), Ls = linspace(Math.max(1.6 * b, 0.05), Lmax, 80);
    var fr = ILP.capacityVsLength(soil, Object.assign({}, p, { head: 'free' }), My, Ls, MyN), fx = ILP.capacityVsLength(soil, Object.assign({}, p, { head: 'fixed' }), My, Ls, MyN);
    var fL = function (v) { return F('len', v); }, fF = function (v) { return F('f', v); };
    var series = [
      { name: t('freeHead'), color: C.free, width: 2.5, label: t('freeHead'), unit: U.label('f', ui.sys), pts: fr.map(function (r) { return [fL(r.L), fF(r.P)]; }) },
      { name: t('fixedHead'), color: C.fixed, width: 2.5, label: t('fixedHead'), unit: U.label('f', ui.sys), pts: fx.map(function (r) { return [fL(r.L), fF(r.P)]; }) }
    ];
    var cur = p.head === 'free' ? fr : fx;
    ['short', 'intermediate', 'long'].forEach(function (k) {
      var pts = cur.map(function (r) { var c = r.cands[k]; return c && isFinite(c.P) && c.P >= 0 ? [fL(r.L), fF(c.P)] : null; }).filter(Boolean);
      if (pts.length > 2) series.push({ name: t(k), color: C.grey, width: 1.25, dash: '5 4', legend: false, tip: false, table: false, pts: pts });
    });
    var ymax = Math.max.apply(null, series.slice(0, 2).map(function (s) { return Math.max.apply(null, s.pts.map(function (q) { return q[1]; })); }));
    var hl = [], des = state.des;
    if (des.Pa) hl.push({ y: fF(des.Pa * des.FS), color: C.ink, label: t('required') + ' = ' + fnum(fF(des.Pa * des.FS), 4), anchor: 'start', dy: -5 });
    if (des.Pu) hl.push({ y: fF(des.Pu / des.phiR), color: C.ink, dash: '2 3', label: t('requiredU') + ' = ' + fnum(fF(des.Pu / des.phiR), 4), anchor: 'start', dy: 12 });
    var yTop = Math.max(ymax * 0.7, 1);
    plot('ch_len', { title: t('capLen'), series: series, x: { domain: [fL(Ls[0]) * 0, fL(Lmax)], label: t('xL') + ' (' + U.label('len', ui.sys) + ')', tipLabel: 'L' },
      y: { domain: [0, Math.min(ymax * 1.05, Math.max(yTop * 1.6, fF(res.ultimate.Pult) * 1.8))], label: t('yPult') + ' (' + U.label('f', ui.sys) + ')' }, hlines: hl,
      vlines: [{ x: fL(p.L), color: C.cur, label: 'L = ' + fnum(fL(p.L), 3), ly: 12 }],
      points: [{ x: fL(p.L), y: fF(res.ultimate.Pult), color: C.cur, label: fnum(fF(res.ultimate.Pult), 3) + ' ' + U.label('f', ui.sys) + ' (' + t(res.ultimate.mode) + ')', legend: t('currentDesign') }], aspect: 0.62 });
  }
  function drawSweep() {
    if (!res) { plot('ch_sweep', null); return; }
    var s = state, p = res.pile, My = res.section.MyEff, MyN = res.section.MyNegEff, clay = isClay(), b = p.b;
    var soil0 = clay ? { type: 'cohesive', cu: s.soil.cu } : { type: 'cohesionless', gamma: s.soil.gamma, phi: s.soil.phi };
    var xs, xf, xlabel, curX, build;
    if (ui.sweep === 'e') { var emax = Math.max(3 * p.e, 3 * b, 0.5); xs = linspace(0, emax, 50); curX = p.e; xf = function (v) { return F('len', v); }; xlabel = t('sweepE') + ' (' + U.label('len', ui.sys) + ')'; build = function (x, head) { return ultSafe(soil0, Object.assign({}, p, { e: x, head: head }), My, MyN); }; }
    else if (ui.sweep === 'My') { xs = linspace(0.25 * My, 2.5 * My, 50); curX = My; xf = function (v) { return F('m', v); }; xlabel = t('sweepMy') + ' (' + U.label('m', ui.sys) + ')'; build = function (x, head) { return ultSafe(soil0, Object.assign({}, p, { head: head }), x, x * (MyN / My)); }; }
    else if (clay) { xs = linspace(0.4 * s.soil.cu, 1.8 * s.soil.cu, 50); curX = s.soil.cu; xf = function (v) { return F('cu', v); }; xlabel = 'cu (' + U.label('cu', ui.sys) + ')'; build = function (x, head) { return ultSafe({ type: 'cohesive', cu: x }, Object.assign({}, p, { head: head }), My, MyN); }; }
    else { xs = linspace(20, 42, 50); curX = s.soil.phi; xf = function (v) { return v; }; xlabel = 'φ (°)'; build = function (x, head) { return ultSafe({ type: 'cohesionless', gamma: s.soil.gamma, phi: x }, Object.assign({}, p, { head: head }), My, MyN); }; }
    var fF = function (v) { return F('f', v); };
    function line(head) { return xs.map(function (x) { return [xf(x), fF(build(x, head))]; }).filter(function (q) { return isFinite(q[1]); }); }
    var a = line('free'), c = line('fixed');
    if (!a.length || !c.length) { plot('ch_sweep', null); return; }
    var ymax = Math.max.apply(null, a.concat(c).map(function (q) { return q[1]; }));
    plot('ch_sweep', { title: t('sweep'), series: [
      { name: t('freeHead'), color: C.free, width: 2.5, label: t('freeHead'), unit: U.label('f', ui.sys), pts: a },
      { name: t('fixedHead'), color: C.fixed, width: 2.5, label: t('fixedHead'), unit: U.label('f', ui.sys), pts: c }],
      x: { domain: [a[0][0], a[a.length - 1][0]], label: xlabel }, y: { domain: [0, ymax * 1.08], label: t('yPult') + ' (' + U.label('f', ui.sys) + ')' },
      points: [{ x: xf(curX), y: fF(res.ultimate.Pult), color: C.cur, label: fnum(fF(res.ultimate.Pult), 3), legend: t('currentDesign') }], aspect: 0.5 });
  }

  /* ------------------------------------------------------------------ tab 3: ultimate diagrams */
  function diagTab() {
    var host = $('tab-diag'); host.textContent = '';
    host.appendChild(h('p', { class: 'note', text: t('diagNote') }));
    var grid = h('div', { class: 'grid4' });
    grid.appendChild(card('ch_schem', t('schematic'), { cls: 'tall' }));
    grid.appendChild(card('ch_dp', t('diagP'), { cls: 'tall' }));
    grid.appendChild(card('ch_dv', t('diagV'), { cls: 'tall' }));
    grid.appendChild(card('ch_dm', t('diagM'), { cls: 'tall' }));
    host.appendChild(grid);
    if (res && res.diagrams.truncated) host.appendChild(h('p', { class: 'note warn', text: t('w_trunc') }));
  }
  function depthCfg(title, zs, vs, fq, qname) {
    var xv = vs.map(function (v) { return fq(v); }), z = zs.map(function (v) { return F('len', v); });
    var pts = z.map(function (zz, i) { return [xv[i], zz]; }), dom = axisDomain(xv, 0.12), imax = 0;
    xv.forEach(function (v, i) { if (Math.abs(v) > Math.abs(xv[imax])) imax = i; });
    return { title: title, swap: true, hover: 'y', legend: false, series: [{ name: title, color: C.slate, width: 2.25, area: { axis: 'x', base: 0, opacity: 0.14 }, pts: pts, unit: qname }],
      x: { domain: dom, label: title + ' (' + qname + ')' }, y: { domain: [0, z[z.length - 1]], reverse: true, label: t('depth') + ' (' + U.label('len', ui.sys) + ')', tipLabel: 'z' },
      vlines: [{ x: 0, color: '#8a8a8a', dash: '0' }], points: [{ x: xv[imax], y: z[imax], color: C.cur, r: 4.5, label: fnum(xv[imax], 3), dy: imax === 0 ? 16 : -8 }], margin: { l: 52, r: 14 }, height: 360 };
  }
  function drawDiag() {
    if (!res) { ['ch_schem', 'ch_dp', 'ch_dv', 'ch_dm'].forEach(function (i) { plot(i, null); }); return; }
    var d = res.diagrams;
    plot('ch_dp', depthCfg(t('diagP'), d.z, d.p, function (v) { return F('lin', v); }, U.label('lin', ui.sys)));
    plot('ch_dv', depthCfg(t('diagV'), d.z, d.V, function (v) { return F('f', v); }, U.label('f', ui.sys)));
    plot('ch_dm', depthCfg(t('diagM'), d.z, d.M, function (v) { return F('m', v); }, U.label('m', ui.sys)));
    plot('ch_schem', schematicCfg());
  }
  function schematicCfg() {
    var p = res.pile, u = res.ultimate, d = res.diagrams, b = p.b, L = p.L, e = Math.max(p.e, 0.02 * L), zs = e + 0.12 * L;
    var box = $('ch_schem'), W = Math.max(box.clientWidth || 260, 220), H = 360, ppm = (H - 40) / (L + zs + 0.04 * L), half = (W - 64) / 2 / ppm, bs = Math.max(b / 2, 9 / ppm);
    var zTop = -e, ctx = [], soilC = '#e4d9cd';
    var sh = [];
    sh.push({ type: 'rect', x0: -half, x1: half, y0: 0, y1: L * 1.04, fill: soilC, opacity: 1 });
    sh.push({ type: 'line', x0: -half, x1: half, y0: 0, y1: 0, color: '#7a6f62', sw: 2 });
    sh.push({ type: 'rect', x0: -bs, x1: bs, y0: zTop, y1: L, fill: '#9aa8b5', opacity: 1, stroke: '#3b4b5a', sw: 1 });
    if (p.head === 'fixed') sh.push({ type: 'rect', x0: -bs * 2.2, x1: bs * 2.2, y0: zTop - 0.06 * L, y1: zTop, fill: '#4a5b6a', opacity: 1 });
    sh.push({ type: 'line', x0: -half + 0.1 * half, x1: -bs * 1.05, y0: zTop, y1: zTop, color: '#25303a', sw: 2.2, arrow: true, layer: 'over' });
    sh.push({ type: 'text', x: -half + 0.1 * half, y: zTop, dy: -8, text: 'Pult = ' + fnum(F('f', u.Pult), 3) + ' ' + U.label('f', ui.sys), anchor: 'start', bold: true });
    var fz = u.soil === 'cohesive' ? 1.5 * b + u.f : u.f;
    if (u.mode === 'short' && isFinite(fz) && fz < L) {
      sh.push({ type: 'line', x0: -half, x1: half, y0: fz, y1: fz, color: C.cur, sw: 1.25, dash: '5 4' });
      sh.push({ type: 'text', x: half, y: fz, dx: -4, dy: -5, text: 'f', anchor: 'end', bold: true });
    }
    sh.push({ type: 'text', x: half, y: 0, dx: -4, dy: 14, text: t('ground'), anchor: 'end' });
    sh.push({ type: 'text', x: bs * 1.6, y: L, dy: 14, text: 'L = ' + fmtU('len', L, 3), anchor: 'start' });
    sh.push({ type: 'text', x: bs * 1.8, y: zTop / 2, dy: 4, text: 'e = ' + fmtU('len', p.e, 3), anchor: 'start' });
    sh.push({ type: 'text', x: -half + 0.1 * half, y: zTop, dy: 16, text: t(p.head), anchor: 'start' });
    return { title: t('schematic'), hover: false, legend: false, xAxis: false, yAxis: false, height: H, margin: { l: 8, r: 8, t: 20, b: 20 }, series: [],
      x: { domain: [-half, half] }, y: { domain: [zTop - 0.08 * L, L * 1.06], reverse: true }, shapes: sh };
  }

  /* ------------------------------------------------------------------ tab 4: service response */
  function svcTab() {
    var host = $('tab-service'); host.textContent = '';
    host.appendChild(h('p', { class: 'note', text: t('svcNote') }));
    host.appendChild(h('p', { class: 'note', id: 'svcLoad' }));
    var grid = h('div', { class: 'grid3' });
    grid.appendChild(card('ch_sy', t('svcY'), { cls: 'tall' })); grid.appendChild(card('ch_sm', t('svcM'), { cls: 'tall' })); grid.appendChild(card('ch_sv', t('svcV'), { cls: 'tall' }));
    host.appendChild(grid);
    host.appendChild(card('ch_ld', t('loadDef'), { cls: 'wide' }));
    host.appendChild(h('p', { class: 'note warn', id: 'svcWarn' }));
  }
  function drawService() {
    var ok = res && res.kEff && res.section.EI;
    $('svcWarn').textContent = ok ? '' : t('noService');
    $('svcLoad').textContent = ok ? ('P = ' + fmtU('f', state.des.Pa || res.ultimate.Pult / 2, 4) + (state.des.Pa ? ' (Pa)' : ' (Pult/2)')) : '';
    if (!ok) { ['ch_sy', 'ch_sm', 'ch_sv', 'ch_ld'].forEach(function (i) { plot(i, null); }); return; }
    var Pshow = state.des.Pa || res.ultimate.Pult / 2, Mshow = state.des.Pa ? state.des.Ma : 0, r = svcResp(Pshow, Mshow), zmax = F('len', res.pile.L);
    function prof(title, arr, fq, q) {
      var z = Array.from(r.z).map(function (v) { return F('len', v); }), xv = Array.from(arr).map(fq);
      var cfg = depthCfg(title, r.z, Array.from(arr), fq, U.label(q, ui.sys));
      cfg.series[0].color = C.free; cfg.points[0].color = C.free; cfg.series[0].name = title;
      cfg.y.domain = [z[0], zmax]; cfg.hlines = [{ y: 0, color: '#8a8a8a', dash: '0', label: t('ground'), anchor: 'end', dy: -4 }];
      return cfg;
    }
    plot('ch_sy', prof(t('svcY'), r.y, function (v) { return F('sl', v); }, 'sl'));
    plot('ch_sm', prof(t('svcM'), r.M, function (v) { return F('m', v); }, 'm'));
    plot('ch_sv', prof(t('svcV'), r.V, function (v) { return F('f', v); }, 'f'));
    var u1 = r.unit.y[0], u2 = r.unitM ? r.unitM.y[0] : 0, Pmax = res.ultimate.Pult * 0.75;
    var mr = (state.pile.head === 'free' && state.des.Pa > 0) ? -(state.des.Ma || 0) / state.des.Pa : 0, ys = u1 + mr * u2;   // proportional loading M = P (Ma/Pa); engine sign: Mt = -M
    var Ps = linspace(0, Pmax, 40), pts = Ps.map(function (P) { return [F('sl', Math.abs(P * ys)), F('f', P)]; });
    var yPa = state.des.Pa ? F('sl', Math.abs(state.des.Pa * ys)) : null, xmax = pts[pts.length - 1][0], vl = [];
    if (state.des.yAllow) { var ya = F('sl', state.des.yAllow); vl.push({ x: ya, color: C.ink, label: t('allow') + ' ' + fnum(ya, 3), ly: 12 }); xmax = Math.max(xmax, ya * 1.1); }
    plot('ch_ld', { title: t('loadDef'), series: [{ name: t('loadDef'), color: C.free, width: 2.5, pts: pts, unit: U.label('f', ui.sys) }], legend: false, x: { domain: [0, xmax], label: t('xY') + ' (' + U.label('sl', ui.sys) + ')', tipLabel: 'y' },
      y: { domain: [0, F('f', Pmax) * 1.05], label: 'P (' + U.label('f', ui.sys) + ')' }, vlines: vl,
      hlines: [{ y: F('f', res.ultimate.Pult / 2), color: C.ink, label: t('pHalf') + ' = ' + fnum(F('f', res.ultimate.Pult / 2), 3), anchor: 'start', dy: -5 }],
      points: yPa == null ? [] : [{ x: yPa, y: F('f', state.des.Pa), color: C.cur, label: 'Pa', legend: 'Pa' }], aspect: 0.5 });
  }


  /* ------------------------------------------------------------------ tab: nonlinear p-y analysis (Matlock / Reese-API) */
  var pyCache = null;
  function pySoilObj() {
    var s = state.soil, cyc = s.cyc === 'cyclic';
    return s.type === 'cohesive' ? { type: 'cohesive', cu: s.cu, gamma: s.gamma, eps50: s.eps50, J: s.J, cyc: cyc } : { type: 'cohesionless', gamma: s.gamma, phi: s.phi, knh: s.kpy, cyc: cyc };
  }
  function pyBase() { return { EI: res.section.EI, L: res.pile.L, e: state.pile.e, b: res.pile.b, head: state.pile.head, soil: pySoilObj() }; }
  function pyAt(P, M) { var o = pyBase(); o.P = P; o.Mt = o.head === 'free' ? -(M || 0) : 0; return ILP.pySolve(o); }
  function pyAnalysis() {
    if (pyCache) return pyCache;
    if (!res || !res.section.EI) return null;
    var d = state.des, out = { cases: [], clay: isClay() }, hasLin = !!res.kEff;
    try {
      [['A', d.Pa, d.Ma], ['U', d.Pu, d.Mu]].forEach(function (c) {
        if (!(c[1] > 0)) return;
        out.cases.push({ id: c[0], P: c[1], M: c[2] || 0, lin: hasLin ? svcResp(c[1], c[2]) : null, py: pyAt(c[1], c[2]) });
      });
      var mr = state.pile.head === 'free' && d.Pa > 0 ? (d.Ma || 0) / d.Pa : 0;
      out.mr = mr;
      out.curve = ILP.pyLoadCurve(Object.assign(pyBase(), { mr: mr, yAllow: d.yAllow }), res.section.MyEff, 1.6 * res.ultimate.Pult, 40);
      if (hasLin) { var r1 = svcResp(1, 1 * mr); out.ysLin = Math.abs(r1.yHead); }
      out.Pshow = d.Pa > 0 ? d.Pa : res.ultimate.Pult / (d.FS || 2);
      out.Mshow = d.Pa > 0 ? d.Ma : 0;
      out.show = { lin: hasLin ? svcResp(out.Pshow, out.Mshow) : null, py: pyAt(out.Pshow, out.Mshow) };
    } catch (err) { out.error = String(err && err.message || err); }
    pyCache = out; return out;
  }
  function pyTab() {
    var host = $('tab-py'); host.textContent = '';
    host.appendChild(h('p', { class: 'note', text: t('pyNote') }));
    host.appendChild(h('p', { class: 'note warn', id: 'pyWarn' }));
    var g1 = h('div', { class: 'grid2' });
    g1.appendChild(card('ch_pycv', t('pyCurves'), { cls: 'tall' })); g1.appendChild(card('ch_pyld', t('pyLD'), { cls: 'tall' }));
    host.appendChild(g1);
    var g3 = h('div', { class: 'grid3' });
    g3.appendChild(card('ch_pyy', t('svcY'), { cls: 'tall' })); g3.appendChild(card('ch_pym', t('svcM'), { cls: 'tall' })); g3.appendChild(card('ch_pyp', t('pyP'), { cls: 'tall' }));
    host.appendChild(g3);
    host.appendChild(h('h3', { text: t('pyCmp') })); host.appendChild(h('div', { class: 'tscroll', id: 'pyTable' })); host.appendChild(h('div', { class: 'useRow', id: 'pyUse' }));
    host.appendChild(h('p', { class: 'note', text: t('pyLimits') }));
  }
  function pyRows(a) {
    var d = state.des, u = res.ultimate, rows = [], f = function (q, v, n) { return fnum(F(q, v), n || 4); };
    function row(lab, lin, py, q, n) { var ok = lin != null && isFinite(lin) && lin !== 0; rows.push([lab, lin == null ? '–' : f(q, lin, n), f(q, py, n), ok ? fnum(py / lin, 3) : '–']); }
    a.cases.forEach(function (c) {
      var tag = c.id === 'A' ? 'ASD' : 'LRFD', hd = tag + ' · P = ' + fmtU('f', c.P, 4) + ', M = ' + fmtU('m', c.M, 4);
      rows.push([hd, '', '', '']);
      row(t('pyYhead') + ' (' + U.label('sl', ui.sys) + ')', c.lin ? Math.abs(c.lin.yHead) : null, Math.abs(c.py.yHead), 'sl');
      var lm = null; if (c.lin) { lm = 0; for (var i = 0; i < c.lin.M.length; i++) lm = Math.max(lm, Math.abs(c.lin.M[i])); }
      row('Mmax (' + U.label('m', ui.sys) + ')', lm, c.py.Mmax, 'm');
      rows.push([t('pyRatio') + ' max p/pu', '', fnum(c.py.ratioMax, 3), c.py.ratioMax > 0.8 ? '⚠' : '']);
    });
    var cv = a.curve;
    rows.push([t('pyCap'), '', '', '']);
    rows.push([t('kPult') + ' Broms (' + U.label('f', ui.sys) + ')', '', f('f', u.Pult), '']);
    rows.push([t('pyPstruct') + ' (' + U.label('f', ui.sys) + ')', '', cv.Pstruct ? f('f', cv.Pstruct) : t('pyNone'), cv.Pstruct ? fnum(cv.Pstruct / u.Pult, 3) : '']);
    if (d.yAllow) rows.push([t('pyPdefl') + ' (' + U.label('f', ui.sys) + ')', '', cv.Pdefl ? f('f', cv.Pdefl) : t('pyNone'), cv.Pdefl && d.Pa ? fnum(cv.Pdefl / d.Pa, 3) + ' ×Pa' : '']);
    var r = a.show.py, b = res.pile.b, zi = function (zz) { var k = r.iGround; while (k < r.z.length - 1 && r.z[k] < zz) k++; return k; };
    rows.push([t('pyKsec') + ' (P = ' + fmtU('f', a.Pshow, 3) + ')', '', '', '']);
    [1, 3].forEach(function (m) {
      var k = zi(m * b), ks = r.kSec[k], lab = a.clay ? 'kh,sec (z = ' + m + 'b) (' + U.label('k', ui.sys) + ')' : 'nh,sec (z = ' + m + 'b) (' + U.label('k', ui.sys) + ')';
      var eq = a.clay ? ks / b : ks / (b * r.z[k]), ent = a.clay ? state.stiff.kh : state.stiff.nh;
      rows.push([lab, f('k', ent * state.stiff.red), f('k', eq), ent ? fnum(eq / (ent * state.stiff.red), 3) : '–']);
    });
    return rows;
  }
  function drawPY() {
    var a = res ? pyAnalysis() : null, ids = ['ch_pycv', 'ch_pyld', 'ch_pyy', 'ch_pym', 'ch_pyp'];
    if (!a || a.error) { $('pyWarn').textContent = a && a.error ? a.error : t('noService'); ids.forEach(function (i) { plot(i, null); }); $('pyTable').textContent = ''; $('pyUse').textContent = ''; return; }
    var warn = [];
    if (a.cases.some(function (c) { return !c.py.converged; }) || !a.show.py.converged) warn.push(t('pyNoConv'));
    $('pyWarn').textContent = warn.filter(function (w, i, x) { return x.indexOf(w) === i; }).join(' ');
    var b = res.pile.b, soil = pySoilObj(), L = res.pile.L, zs = [0.5, 1, 2, 4].map(function (m) { return m * b; }).filter(function (z) { return z <= L; });
    var cols = [C.free, C.fixed, C.cur, C.ink], ymaxC = a.clay ? 14 * 2.5 * state.soil.eps50 * b : 0.06 * b, ser = [], xm = F('sl', ymaxC);
    zs.forEach(function (z, i) {
      var sm = ILP.pyCurveSamples(soil, b, z, ymaxC, 60);
      ser.push({ name: 'z = ' + fnum(F('len', z), 3) + ' ' + U.label('len', ui.sys), color: cols[i % 4], width: 2, unit: U.label('lin', ui.sys), pts: sm.y.map(function (y, k) { return [F('sl', y), F('lin', sm.p[k])]; }) });
    });
    plot('ch_pycv', { title: t('pyCurves'), series: ser, x: { domain: [0, xm], label: t('xY') + ' y (' + U.label('sl', ui.sys) + ')', tipLabel: 'y' }, y: { domain: [0, Math.max.apply(null, ser.map(function (s) { return s.pts[s.pts.length - 1][1]; })) * 1.1], label: 'p (' + U.label('lin', ui.sys) + ')' }, aspect: 0.8 });
    var cv = a.curve, d = state.des, Pu_ = res.ultimate.Pult, fP = function (v) { return F('f', v); }, fy = function (v) { return F('sl', v); };
    var sr = [{ name: t('pyNL'), color: C.cur, width: 2.5, unit: U.label('f', ui.sys), pts: cv.yHead.map(function (y, i) { return [fy(y), fP(cv.P[i])]; }) }];
    var xmax = Math.max(cv.yHead[cv.yHead.length - 1], d.yAllow || 0) * 1.1;
    if (a.ysLin) { var Pl = Math.min(cv.P[cv.P.length - 1], xmax / a.ysLin); sr.push({ name: t('pyLin'), color: C.free, width: 2, dash: '5 4', unit: U.label('f', ui.sys), pts: [[0, 0], [fy(Pl * a.ysLin), fP(Pl)]] }); }
    var hl = [{ y: fP(Pu_), color: C.ink, label: 'Pult Broms = ' + fnum(fP(Pu_), 3), anchor: 'start', dy: -5 }], vl = [], pts = [];
    if (d.Pa > 0) { hl.push({ y: fP(d.Pa), color: C.grey, dash: '2 3', label: 'Pa = ' + fnum(fP(d.Pa), 3), anchor: 'start', dy: 12 }); }
    if (d.yAllow) vl.push({ x: fy(d.yAllow), color: C.ink, label: t('allow') + ' ' + fnum(fy(d.yAllow), 3), ly: 12 });
    if (cv.Pstruct) pts.push({ x: fy(cv.yHead[cv.yHead.length - 1]), y: fP(cv.Pstruct), color: C.fixed, legend: t('pyPstruct') });
    plot('ch_pyld', { title: t('pyLD'), series: sr, x: { domain: [0, fy(xmax)], label: t('xY') + ' (' + U.label('sl', ui.sys) + ')', tipLabel: 'y' }, y: { domain: [0, fP(Math.max(cv.P[cv.P.length - 1], Pu_) * 1.1)], label: 'P (' + U.label('f', ui.sys) + ')' }, hlines: hl, vlines: vl, points: pts, aspect: 0.8 });
    var r = a.show.py, rl = a.show.lin;
    function prof(title, key, fq, q) {
      var z = Array.from(r.z).map(function (v) { return F('len', v); }), s = [{ name: t('pyNL'), color: C.cur, width: 2.25, pts: z.map(function (zz, i) { return [fq(r[key][i]), zz]; }), unit: U.label(q, ui.sys) }], all = s[0].pts.map(function (p) { return p[0]; });
      if (rl) { s.push({ name: t('pyLin'), color: C.free, width: 1.75, dash: '5 4', pts: z.map(function (zz, i) { return [fq(rl[key][i]), zz]; }), unit: U.label(q, ui.sys) }); all = all.concat(s[1].pts.map(function (p) { return p[0]; })); }
      return { title: title, swap: true, hover: 'y', series: s, x: { domain: axisDomain(all, 0.12), label: title + ' (' + U.label(q, ui.sys) + ')' }, y: { domain: [z[0], F('len', L)], reverse: true, label: t('depth') + ' (' + U.label('len', ui.sys) + ')', tipLabel: 'z' },
        vlines: [{ x: 0, color: '#8a8a8a', dash: '0' }], hlines: [{ y: 0, color: '#8a8a8a', dash: '0', label: t('ground'), anchor: 'end', dy: -4 }], margin: { l: 52, r: 14 }, height: 360 };
    }
    plot('ch_pyy', prof(t('svcY'), 'y', function (v) { return F('sl', v); }, 'sl'));
    plot('ch_pym', prof(t('svcM'), 'M', function (v) { return F('m', v); }, 'm'));
    var cfgP = prof(t('pyP'), 'p', function (v) { return F('lin', v); }, 'lin'), z = Array.from(r.z).map(function (v) { return F('len', v); }), sp = [];
    var pmx = 0; for (var i = r.iGround; i < r.z.length; i++) pmx = Math.max(pmx, Math.abs(r.p[i]));
    for (var i2 = r.iGround; i2 < r.z.length; i2++) { sp.push([F('lin', r.pu[i2]), z[i2]]); if (r.pu[i2] > 2.5 * pmx) break; }
    cfgP.series.push({ name: 'pu', color: C.grey, width: 1.5, dash: '2 3', pts: sp, unit: U.label('lin', ui.sys) });
    if (rl) cfgP.series.splice(1, 1);
    cfgP.x.domain = axisDomain(Array.from(r.p).map(function (v) { return F('lin', v); }).concat(sp.map(function (q) { return q[0]; })), 0.08);
    plot('ch_pyp', cfgP);
    var rows = pyRows(a), tb = h('table', { class: 'tbl' }, [h('thead', null, [h('tr', null, [t('pyItem'), t('pyLin'), t('pyNL'), t('pyRel')].map(function (x) { return h('th', { text: x }); }))])]), bd = h('tbody');
    rows.forEach(function (rw) { var hd = rw[1] === '' && rw[2] === '' && rw[3] === ''; bd.appendChild(h('tr', { class: hd ? 'sub' : '' }, hd ? [h('th', { colspan: 4, text: rw[0] })] : rw.map(function (x, i) { return h('td', { class: i ? 'n' : '', text: x }); }))); });
    tb.appendChild(bd); $('pyTable').textContent = ''; $('pyTable').appendChild(tb);
    var use = $('pyUse'); use.textContent = '';
    [1, 3].forEach(function (m) {
      var rr = a.show.py, bb = res.pile.b, kk = rr.iGround; while (kk < rr.z.length - 1 && rr.z[kk] < m * bb) kk++;
      var eqv = a.clay ? rr.kSec[kk] / bb : rr.kSec[kk] / (bb * rr.z[kk]), red = state.stiff.red || 1, nv = eqv / red;
      if (!isFinite(nv) || !(nv > 0)) return;
      var btn = h('button', { type: 'button', class: 'btn', text: t('useSec') + ' (z = ' + m + 'b): ' + (a.clay ? 'kh' : 'nh') + ' = ' + fmtU('k', nv, 3) });
      btn.addEventListener('click', function () { setp(a.clay ? 'stiff.kh' : 'stiff.nh', nv); syncInputs(); recompute(); });
      use.appendChild(btn);
    });
    use.appendChild(h('small', { class: 'help', text: t('useSecNote') }));
  }

  /* ------------------------------------------------------------------ tab 5: checks & report */
  function reportTab() {
    var host = $('tab-report'); host.textContent = '';
    var wrap = h('div', { id: 'reportBody' });
    host.appendChild(wrap);
  }
  function drawReport() {
    var wrap = $('reportBody'); wrap.textContent = '';
    if (!res) { wrap.appendChild(h('p', { class: 'note warn', text: t('err') + (errMsg ? ': ' + errMsg : '') })); return; }
    ILPReport.render(wrap, { state: state, res: res, resA: resA, resU: resU, sys: ui.sys, lang: ui.lang, t: t, h: h, cfgs: cfgs, Chart: Chart, verifyRows: verifyRows, py: pyAnalysis, pyRows: pyRows,
      ensure: function () { renderTab(true, ['report', 'verify', 'charts']); } });
  }

  /* ------------------------------------------------------------------ tab 6: verification */
  function verifyRows() {
    var B = 0.305, E = 0.61, MY = 430, CLAY = { type: 'cohesive', cu: 47.9 }, SAND = { type: 'cohesionless', gamma: 8.64, phi: 34 };
    function U_(soil, head, L) { return ILP.ultimate(soil, { b: B, L: L, e: E, head: head }, MY, MY); }
    return [
      ['Clay, free, L = 2.44 m: Pult (kN)', 59.4, U_(CLAY, 'free', 2.44).Pult], ['Clay, free, L = 2.44 m: Mmax (kN·m)', 77, U_(CLAY, 'free', 2.44).Mmax],
      ['Clay, free, L = 10 m: Pult (kN)', 224, U_(CLAY, 'free', 10).Pult], ['Clay, free: critical length (m)', 5.8, U_(CLAY, 'free', 10).Lcrit],
      ['Clay, fixed, L = 2.6 m: Pult (kN)', 281, U_(CLAY, 'fixed', 2.6).Pult], ['Clay, fixed, L = 10 m: Pult (kN)', 419, U_(CLAY, 'fixed', 10).Pult], ['Clay, fixed: critical length (m)', 7.27, U_(CLAY, 'fixed', 10).Lcrit],
      ['Sand: Kp (φ = 34°)', 3.54, ILP.rankineKp(34)], ['Sand, free, L = 2.44 m: Pult (kN)', 22.2, U_(SAND, 'free', 2.44).Pult], ['Sand, free, L = 2.44 m: f (m)', 1.259, U_(SAND, 'free', 2.44).f], ['Sand, free, L = 2.44 m: Mmax (kN·m)', 32.2, U_(SAND, 'free', 2.44).Mmax],
      ['Sand, free, L = 12 m: Pult (kN)', 153, U_(SAND, 'free', 12).Pult], ['Sand, fixed, L = 3.59 m: Pult (kN)', 180, U_(SAND, 'fixed', 3.59).Pult], ['Sand, fixed, L = 6.25 m: Pult (kN)', 251, U_(SAND, 'fixed', 6.25).Pult], ['Sand, fixed, L = 12 m: Pult (kN)', 251, U_(SAND, 'fixed', 12).Pult]
    ];
  }
  function drawVerify() {
    var host = $('tab-verify'); host.textContent = '';
    host.appendChild(h('h2', { text: t('verTitle') })); host.appendChild(h('p', { class: 'note', text: t('verNote') }));
    var rows = verifyRows();
    var tb = h('table', { class: 'tbl' }, [h('thead', null, [h('tr', null, [t('verItem'), t('verArticle'), t('verProgram'), t('verDiff')].map(function (x) { return h('th', { text: x }); }))])]), bd = h('tbody');
    rows.forEach(function (r) { var d = (r[2] - r[1]) / r[1] * 100; bd.appendChild(h('tr', { class: Math.abs(d) <= 1 ? 'ok' : 'ng' }, [h('td', { text: r[0] }), h('td', { class: 'n', text: fnum(r[1], 4) }), h('td', { class: 'n', text: fnum(r[2], 4) }), h('td', { class: 'n', text: (Math.abs(d) <= 1 ? '✔ ' : '✖ ') + (d >= 0 ? '+' : '') + d.toFixed(2) + ' %' })])); });
    tb.appendChild(bd); host.appendChild(h('div', { class: 'tscroll' }, [tb]));
    host.appendChild(h('h3', { text: t('errata') }));
    var ul = h('ul', { class: 'refs' }); ['e1', 'e2', 'e3', 'e4'].forEach(function (k) { ul.appendChild(h('li', { text: t(k) })); }); host.appendChild(ul);
  }

  /* ------------------------------------------------------------------ tabs */
  var TABS = [['charts', 'tabCharts', chartsTab, drawCharts], ['length', 'tabLength', lengthTab, function () { drawLength(); drawSweep(); }], ['diag', 'tabDiag', diagTab, drawDiag],
    ['service', 'tabService', svcTab, drawService], ['py', 'tabPY', pyTab, drawPY], ['report', 'tabReport', reportTab, drawReport], ['verify', 'tabVerify', function () { }, drawVerify]];
  var built = {};
  function buildTabs() {
    window.__tabsBuilt = true;
    var bar = $('tabbar'); bar.textContent = '';
    TABS.forEach(function (tb) {
      var btn = h('button', { type: 'button', role: 'tab', id: 'tabbtn-' + tb[0], 'aria-controls': 'tab-' + tb[0], text: t(tb[1]), class: 'tab' });
      btn.addEventListener('click', function () { ui.tab = tb[0]; showTab(); renderTab(); });
      bar.appendChild(btn);
    });
    showTab();
  }
  function showTab() {
    if (!pyOn() && (ui.tab === 'service' || ui.tab === 'py')) ui.tab = 'charts';
    TABS.forEach(function (tb) {
      var on = tb[0] === ui.tab; $('tab-' + tb[0]).hidden = !on && !document.body.classList.contains('print-all');
      var b = $('tabbtn-' + tb[0]); b.setAttribute('aria-selected', on); b.classList.toggle('on', on); b.hidden = !pyOn() && (tb[0] === 'service' || tb[0] === 'py');
    });
  }
  var lastSoil = null;
  function renderTab(all, skip) {
    TABS.forEach(function (tb) {
      if (!all && tb[0] !== ui.tab) return;
      if (skip && skip.indexOf(tb[0]) >= 0) return;
      if (!pyOn() && (tb[0] === 'service' || tb[0] === 'py')) return;
      var needBuild = !built[tb[0]] || (tb[0] === 'charts' && lastSoil !== state.soil.type) || (tb[0] === 'diag' && res && !!res.diagrams.truncated !== !!built.truncated);
      if (needBuild) { if (tb[0] === 'charts') { instances = pruneInstances(['ch_a3', 'ch_a4', 'ch_s', 'ch_a8']); lastSoil = state.soil.type; } if (tb[0] === 'diag') { built.truncated = res ? res.diagrams.truncated : false; instances = pruneInstances(['ch_schem', 'ch_dp', 'ch_dv', 'ch_dm']); } tb[2](); built[tb[0]] = true; }
      tb[3]();
    });
  }
  function pruneInstances(ids) { ids.forEach(function (i) { if (instances[i] && instances[i].ro) instances[i].ro.disconnect(); delete instances[i]; }); return instances; }
  function rebuildAll() { built = {}; instances = {}; cfgs = {}; TABS.forEach(function (tb) { $('tab-' + tb[0]).textContent = ''; }); buildTabs(); renderTab(); }

  /* ------------------------------------------------------------------ persistence, sharing, export */
  /* ------------------------------------------------------------------ boot */
  function boot() {
    I.set(ui.lang);
    buildSidebar();
    // header controls
    var pre = $('preset');
    [['pipeSand', 'US'], ['rcClay', 'US'], ['article', 'SI']].forEach(function (p) { pre.appendChild(h('option', { value: p[0], text: PRESETS[p[0]]().meta.name })); });
    pre.addEventListener('change', function () { state = PRESETS[pre.value](); ui.sys = pre.value === 'article' ? 'SI' : 'US'; $('sys').value = ui.sys; syncInputs(); recompute(); });
    $('sys').value = ui.sys; $('sys').addEventListener('change', function () { ui.sys = $('sys').value; syncInputs(); recompute(); rerenderLabels(); });
    $('lang').addEventListener('change', function () { ui.lang = $('lang').value; I.set(ui.lang); applyLabels(); rebuildAll(); recompute(); });
    ['name', 'by', 'date'].forEach(function (k) { $('meta_' + k).addEventListener('input', function () { state.meta[k] = $('meta_' + k).value; if (ui.tab === 'report') drawReport(); }); });
    var prevTab = null;
    $('btnPrint').addEventListener('click', function () {            // the printed document is the calculation report
      prevTab = ui.tab; ui.tab = 'report'; showTab(); renderTab();
      setTimeout(function () { window.print(); }, 700);
    });
    window.addEventListener('afterprint', function () { if (prevTab) { ui.tab = prevTab; prevTab = null; showTab(); renderTab(); } });
    applyLabels(); syncInputs(); buildTabs(); recompute();
    window.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') document.activeElement && document.activeElement.blur(); });
  }
  function rerenderLabels() { renderKPIs(); }
  window.ILPApp = { state: function () { return state; }, ui: ui, result: function () { return res; }, setState: function (fn) { fn(state); syncInputs(); recompute(); }, PRESETS: PRESETS };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
