/* iLateralPile - small dependency-free SVG chart library.
 *
 * Linear and log axes, reversed (depth) axes, lines, steps, areas, markers,
 * direct labels, annotations (shapes), legend, crosshair + tooltip listing every
 * series, keyboard focus and an accessible "table" view. Text always wears text
 * tokens (never the series colour); marks are thin; grid is recessive.
 */
(function (root) {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';

  function el(tag, attrs, parent, text) {
    var n = document.createElementNS(NS, tag);
    for (var k in attrs) if (attrs[k] != null) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = text;
    if (parent) parent.appendChild(n);
    return n;
  }
  function html(tag, cls, parent, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    if (parent) parent.appendChild(n);
    return n;
  }

  function niceStep(range, count) {
    var raw = range / Math.max(count, 1), mag = Math.pow(10, Math.floor(Math.log10(raw))), r = raw / mag;
    return (r < 1.5 ? 1 : r < 3 ? 2 : r < 7 ? 5 : 10) * mag;
  }
  function linTicks(a, b, count) {
    if (a === b) return [a];
    var lo = Math.min(a, b), hi = Math.max(a, b), st = niceStep(hi - lo, count), out = [];
    for (var v = Math.ceil(lo / st - 1e-9) * st; v <= hi + st * 1e-9; v += st) out.push(Math.round(v / st) * st);
    return { ticks: out, step: st };
  }
  function decimals(step) { return Math.max(0, Math.min(6, -Math.floor(Math.log10(step) + 1e-9))); }
  function fmtNum(v, step) {
    if (v === 0) return '0';
    if (Math.abs(v) >= 1e5 || (Math.abs(v) < 1e-3)) return v.toExponential(1).replace('e+', 'e');
    return v.toFixed(step != null ? decimals(step) : (Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2));
  }

  function Chart(container, cfg) {
    this.box = container;
    this.cfg = cfg || {};
    this.hoverIdx = null;
    var self = this;
    if (typeof ResizeObserver !== 'undefined') {
      this.ro = new ResizeObserver(function () {
        var w = Math.round(self.box.clientWidth);
        if (w && w !== self._w) self.render();
      });
      this.ro.observe(container);
    }
    this.render();
  }

  Chart.prototype.setConfig = function (cfg) { this.cfg = cfg; this.render(); };

  Chart.prototype.render = function () {
    var cfg = this.cfg, box = this.box, self = this;
    box.textContent = '';
    box.classList.add('ilp-chart');
    var W = Math.max(Math.round(box.clientWidth) || 360, 220);
    this._w = W;
    var H = cfg.height || Math.round(W * (cfg.aspect || 0.72));
    var m = Object.assign({ t: 14, r: 16, b: cfg.xAxis === false ? 14 : 46, l: cfg.yAxis === false ? 14 : 58 }, cfg.margin || {});
    var hasLabels = (cfg.series || []).some(function (s) { return s.label; });
    if (hasLabels && !(cfg.margin && cfg.margin.r != null)) { var mx = 0; (cfg.series || []).forEach(function (q) { if (q.label && q.label.length > mx) mx = q.label.length; }); m.r = Math.min(110, 14 + mx * 6.4); }
    var pw = W - m.l - m.r, ph = H - m.t - m.b;
    var X = cfg.x || {}, Y = cfg.y || {};
    var xt = X.type === 'log', yt = Y.type === 'log';
    var xd = X.domain || [0, 1], yd = Y.domain || [0, 1];
    function sx(v) { var a = xt ? Math.log10(xd[0]) : xd[0], b = xt ? Math.log10(xd[1]) : xd[1], q = xt ? Math.log10(Math.max(v, 1e-300)) : v; return m.l + (q - a) / (b - a) * pw; }
    function sy(v) {
      var a = yt ? Math.log10(yd[0]) : yd[0], b = yt ? Math.log10(yd[1]) : yd[1], q = yt ? Math.log10(Math.max(v, 1e-300)) : v;
      var f = (q - a) / (b - a);
      return Y.reverse ? m.t + f * ph : m.t + (1 - f) * ph;
    }
    function ix(px) { var a = xt ? Math.log10(xd[0]) : xd[0], b = xt ? Math.log10(xd[1]) : xd[1], q = a + (px - m.l) / pw * (b - a); return xt ? Math.pow(10, q) : q; }
    function iy(py) {
      var a = yt ? Math.log10(yd[0]) : yd[0], b = yt ? Math.log10(yd[1]) : yd[1];
      var f = Y.reverse ? (py - m.t) / ph : 1 - (py - m.t) / ph, q = a + f * (b - a);
      return yt ? Math.pow(10, q) : q;
    }
    this.sx = sx; this.sy = sy;

    // legend (HTML, above)
    var series = (cfg.series || []).filter(function (s) { return !s.hidden && s.pts && s.pts.length; });
    var legendItems = series.filter(function (s) { return s.legend !== false && s.name; });
    (cfg.points || []).forEach(function (p) { if (p.legend) legendItems.push({ name: p.legend, color: p.color, marker: true }); });
    if (legendItems.length > 1 && cfg.legend !== false) {
      var lg = html('div', 'ilp-legend', box);
      legendItems.forEach(function (s) {
        var it = html('span', 'ilp-legend-item', lg), key = html('i', s.marker ? 'ilp-key ilp-key-dot' : 'ilp-key', it);
        key.style.background = s.color;
        if (s.dash && !s.marker) { key.style.background = 'transparent'; key.style.borderTop = '2px dashed ' + s.color; key.style.height = '0'; }
        html('span', '', it, s.name);
      });
    }

    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, role: 'img', 'aria-label': cfg.title || 'chart', class: 'ilp-svg' }, box);
    if (cfg.title) el('title', {}, svg, cfg.title);
    var uid = 'c' + Math.random().toString(36).slice(2, 8);
    var clip = el('clipPath', { id: uid }, el('defs', {}, svg));
    el('rect', { x: m.l, y: m.t, width: pw, height: ph }, clip);

    // grid + axes
    var gGrid = el('g', { class: 'ilp-grid' }, svg), gAx = el('g', { class: 'ilp-axis' }, svg);
    function xTicks() {
      if (xt) { var t = [], k0 = Math.floor(Math.log10(xd[0])), k1 = Math.ceil(Math.log10(xd[1])); for (var k = k0; k <= k1; k++) { t.push({ v: Math.pow(10, k), major: true }); for (var j = 2; j < 10; j++) t.push({ v: Math.pow(10, k) * j, major: false }); } return { list: t, step: null }; }
      var r = X.ticks ? { ticks: X.ticks, step: X.ticks[1] - X.ticks[0] } : linTicks(xd[0], xd[1], Math.max(3, Math.round(pw / 70)));
      return { list: r.ticks.map(function (v) { return { v: v, major: true }; }), step: r.step };
    }
    function yTicks() {
      if (yt) { var t = [], k0 = Math.floor(Math.log10(yd[0])), k1 = Math.ceil(Math.log10(yd[1])); for (var k = k0; k <= k1; k++) { t.push({ v: Math.pow(10, k), major: true }); for (var j = 2; j < 10; j++) t.push({ v: Math.pow(10, k) * j, major: false }); } return { list: t, step: null }; }
      var r = Y.ticks ? { ticks: Y.ticks, step: Y.ticks[1] - Y.ticks[0] } : linTicks(yd[0], yd[1], Math.max(3, Math.round(ph / 48)));
      return { list: r.ticks.map(function (v) { return { v: v, major: true }; }), step: r.step };
    }
    var xtk = xTicks(), ytk = yTicks();
    if (cfg.xAxis !== false) xtk.list.forEach(function (t) {
      if (t.v < xd[0] * (1 - 1e-9) || t.v > xd[1] * (1 + 1e-9)) return;
      var px = sx(t.v);
      el('line', { x1: px, x2: px, y1: m.t, y2: m.t + ph, class: t.major ? 'g-major' : 'g-minor' }, gGrid);
      if (t.major) el('text', { x: px, y: m.t + ph + 16, 'text-anchor': 'middle' }, gAx, fmtNum(t.v, xtk.step));
    });
    if (cfg.yAxis !== false) ytk.list.forEach(function (t) {
      if (t.v < Math.min(yd[0], yd[1]) * (1 - 1e-9) || t.v > Math.max(yd[0], yd[1]) * (1 + 1e-9)) return;
      var py = sy(t.v);
      el('line', { x1: m.l, x2: m.l + pw, y1: py, y2: py, class: t.major ? 'g-major' : 'g-minor' }, gGrid);
      if (t.major) el('text', { x: m.l - 7, y: py + 4, 'text-anchor': 'end' }, gAx, fmtNum(t.v, ytk.step));
    });
    el('rect', { x: m.l, y: m.t, width: pw, height: ph, class: 'ilp-frame', fill: 'none' }, svg);
    if (X.label && cfg.xAxis !== false) el('text', { x: m.l + pw / 2, y: H - 6, 'text-anchor': 'middle', class: 'ilp-axlabel' }, svg, X.label);
    if (Y.label && cfg.yAxis !== false) el('text', { transform: 'translate(13,' + (m.t + ph / 2) + ') rotate(-90)', 'text-anchor': 'middle', class: 'ilp-axlabel' }, svg, Y.label);

    var gPlot = el('g', { 'clip-path': 'url(#' + uid + ')' }, svg);
    // shapes under
    function drawShape(s, parent) {
      var c = s.color || 'var(--ink-3)';
      if (s.type === 'rect') el('rect', { x: Math.min(sx(s.x0), sx(s.x1)), y: Math.min(sy(s.y0), sy(s.y1)), width: Math.abs(sx(s.x1) - sx(s.x0)), height: Math.abs(sy(s.y1) - sy(s.y0)), fill: s.fill || 'none', 'fill-opacity': s.opacity == null ? 1 : s.opacity, stroke: s.stroke || 'none', 'stroke-width': s.sw || 1 }, parent);
      else if (s.type === 'line') {
        el('line', { x1: sx(s.x0), y1: sy(s.y0), x2: sx(s.x1), y2: sy(s.y1), stroke: c, 'stroke-width': s.sw || 1.25, 'stroke-dasharray': s.dash || null, 'marker-end': s.arrow ? 'url(#arr-' + uid + ')' : null }, parent);
      } else if (s.type === 'poly') {
        el('polygon', { points: s.pts.map(function (p) { return sx(p[0]) + ',' + sy(p[1]); }).join(' '), fill: s.fill || 'none', 'fill-opacity': s.opacity == null ? 1 : s.opacity, stroke: s.stroke || 'none', 'stroke-width': s.sw || 1 }, parent);
      } else if (s.type === 'text') {
        el('text', { x: sx(s.x) + (s.dx || 0), y: sy(s.y) + (s.dy || 0), 'text-anchor': s.anchor || 'start', class: 'ilp-note' + (s.bold ? ' b' : '') }, parent, s.text);
      }
    }
    var defs = svg.querySelector('defs');
    var mk = el('marker', { id: 'arr-' + uid, viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' }, defs);
    el('path', { d: 'M0,0 L10,5 L0,10 z', fill: 'var(--ink)' }, mk);
    (cfg.shapes || []).filter(function (s) { return s.layer !== 'over'; }).forEach(function (s) { drawShape(s, gPlot); });

    // reference lines
    (cfg.vlines || []).forEach(function (v) {
      if (v.x < xd[0] || v.x > xd[1]) return;
      var px = sx(v.x);
      el('line', { x1: px, x2: px, y1: m.t, y2: m.t + ph, stroke: v.color || 'var(--ink-3)', 'stroke-width': 1.25, 'stroke-dasharray': v.dash || '5 4' }, gPlot);
      if (v.label) { var va = v.anchor || (px > m.l + pw * 0.62 ? 'end' : 'start'); el('text', { x: px + (va === 'end' ? -4 : 4), y: m.t + (v.ly || 12), 'text-anchor': va, class: 'ilp-note' }, svg, v.label); }
    });
    (cfg.hlines || []).forEach(function (h) {
      var py = sy(h.y);
      if (py < m.t - 1 || py > m.t + ph + 1) return;
      el('line', { x1: m.l, x2: m.l + pw, y1: py, y2: py, stroke: h.color || 'var(--ink-3)', 'stroke-width': 1.25, 'stroke-dasharray': h.dash || '5 4' }, gPlot);
      if (h.label) el('text', { x: h.anchor === 'start' ? m.l + 5 : m.l + pw - 5, y: py + (h.dy == null ? -5 : h.dy), 'text-anchor': h.anchor === 'start' ? 'start' : 'end', class: 'ilp-note' }, svg, h.label);
    });

    // series
    series.forEach(function (s) {
      var pts = s.pts, d = '', i;
      if (s.area) {
        var base = s.area.base || 0, poly = [];
        for (i = 0; i < pts.length; i++) poly.push(sx(pts[i][0]) + ',' + sy(pts[i][1]));
        if (s.area.axis === 'x') { poly.push(sx(base) + ',' + sy(pts[pts.length - 1][1])); poly.push(sx(base) + ',' + sy(pts[0][1])); }
        else { poly.push(sx(pts[pts.length - 1][0]) + ',' + sy(base)); poly.push(sx(pts[0][0]) + ',' + sy(base)); }
        el('polygon', { points: poly.join(' '), fill: s.color, 'fill-opacity': s.area.opacity == null ? 0.16 : s.area.opacity, stroke: 'none' }, gPlot);
      }
      for (i = 0; i < pts.length; i++) {
        if (s.step && i > 0) d += 'L' + sx(pts[i][0]).toFixed(2) + ',' + sy(pts[i - 1][1]).toFixed(2);
        d += (i ? 'L' : 'M') + sx(pts[i][0]).toFixed(2) + ',' + sy(pts[i][1]).toFixed(2);
      }
      el('path', { d: d, fill: 'none', stroke: s.color, 'stroke-width': s.width || 2, 'stroke-dasharray': s.dash || null, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', opacity: s.opacity == null ? 1 : s.opacity }, gPlot);
    });

    // direct labels in the right margin (collision-nudged)
    var labs = [];
    series.forEach(function (s) {
      if (!s.label) return;
      var last = s.pts[s.pts.length - 1], endX = Math.min(last[0], xd[1]), yv = last[1];
      if (last[0] > xd[1]) { var v = interp(s.pts, xd[1], 0, 1); if (v != null) yv = v; }
      labs.push({ s: s, px: sx(endX), py: sy(yv) });
    });
    labs.sort(function (a, b) { return a.py - b.py; });
    for (var li = 1; li < labs.length; li++) if (labs[li].py - labs[li - 1].py < 12) labs[li].py = labs[li - 1].py + 12;
    labs.forEach(function (l) {
      var inside = l.px < m.l + pw - 2;
      el('text', { x: Math.min(l.px + 5, W - 2), y: l.py + 4, 'text-anchor': 'start', class: 'ilp-dlabel' }, svg, l.s.label);
    });

    // shapes over + points
    (cfg.shapes || []).filter(function (s) { return s.layer === 'over'; }).forEach(function (s) { drawShape(s, gPlot); });
    (cfg.points || []).forEach(function (p) {
      var px = sx(p.x), py = sy(p.y);
      if (isNaN(px) || isNaN(py)) return;
      el('circle', { cx: px, cy: py, r: p.r || 5.5, fill: p.color, stroke: 'var(--surface)', 'stroke-width': 2 }, svg);
      if (p.label) {
        var right = px < m.l + pw * 0.62;
        el('text', { x: px + (right ? 10 : -10), y: py + (p.dy == null ? -9 : p.dy), 'text-anchor': right ? 'start' : 'end', class: 'ilp-dlabel b' }, svg, p.label);
      }
    });

    // hover layer
    var hov = cfg.hover === undefined ? 'x' : cfg.hover;
    this.tip = null;
    if (hov && series.length) {
      var gH = el('g', { class: 'ilp-hover', style: 'display:none' }, svg);
      var cross = el('line', { stroke: 'var(--ink-3)', 'stroke-width': 1 }, gH);
      var dots = series.map(function (s) { return el('circle', { r: 4.5, fill: s.color, stroke: 'var(--surface)', 'stroke-width': 2 }, gH); });
      var tip = html('div', 'ilp-tip', box);
      tip.style.display = 'none';
      var hit = el('rect', { x: m.l, y: m.t, width: pw, height: ph, fill: 'transparent', tabindex: 0, 'aria-label': (cfg.title || 'chart') + ' - use arrow keys to read values', style: 'cursor:crosshair; outline:none' }, svg);
      var tipSeries = series.filter(function (s) { return s.tip !== false; });
      function show(pxm, pym) {
        var a = hov === 'x' ? ix(pxm) : iy(pym), rows = [], i;
        gH.style.display = '';
        if (hov === 'x') { cross.setAttribute('x1', pxm); cross.setAttribute('x2', pxm); cross.setAttribute('y1', m.t); cross.setAttribute('y2', m.t + ph); }
        else { cross.setAttribute('y1', pym); cross.setAttribute('y2', pym); cross.setAttribute('x1', m.l); cross.setAttribute('x2', m.l + pw); }
        series.forEach(function (s, k) {
          var v = hov === 'x' ? interp(s.pts, a, 0, 1) : interp(s.pts, a, 1, 0);
          if (v == null || !isFinite(v)) { dots[k].setAttribute('display', 'none'); return; }
          dots[k].removeAttribute('display');
          dots[k].setAttribute('cx', hov === 'x' ? sx(a) : sx(v)); dots[k].setAttribute('cy', hov === 'x' ? sy(v) : sy(a));
          if (s.tip !== false) rows.push({ s: s, v: v });
        });
        tip.textContent = '';
        var fa = (hov === 'x' ? X : Y), head = html('div', 'ilp-tip-h', tip, (hov === 'x' ? (X.tipLabel || X.label || 'x') : (Y.tipLabel || Y.label || 'y')) + ': ' + (fa.fmt ? fa.fmt(a) : fmtNum(a)));
        rows.forEach(function (r) {
          var row = html('div', 'ilp-tip-r', tip), key = html('i', 'ilp-key', row); key.style.background = r.s.color;
          html('b', '', row, (hov === 'x' ? (Y.fmt || fmtNum)(r.v) : (X.fmt || fmtNum)(r.v)) + (r.s.unit ? ' ' + r.s.unit : ''));
          html('span', '', row, r.s.name || '');
        });
        tip.style.display = '';
        var tw = tip.offsetWidth, th = tip.offsetHeight, left = (hov === 'x' ? pxm : pxm) + 14, top = (hov === 'x' ? m.t + 8 : pym - th / 2);
        if (left + tw > W - 2) left = (pxm) - tw - 14;
        top = Math.max(2, Math.min(top, H - th - 2));
        tip.style.left = left + 'px'; tip.style.top = top + (box.querySelector('.ilp-legend') ? box.querySelector('.ilp-legend').offsetHeight : 0) + 'px';
      }
      var kb = null;
      hit.addEventListener('pointermove', function (ev) { var r = svg.getBoundingClientRect(), k = W / r.width; show((ev.clientX - r.left) * k, (ev.clientY - r.top) * k); });
      hit.addEventListener('pointerleave', function () { gH.style.display = 'none'; tip.style.display = 'none'; });
      hit.addEventListener('focus', function () { kb = hov === 'x' ? m.l + pw / 2 : m.t + ph / 2; show(hov === 'x' ? kb : m.l + pw / 2, hov === 'x' ? m.t : kb); });
      hit.addEventListener('blur', function () { gH.style.display = 'none'; tip.style.display = 'none'; });
      hit.addEventListener('keydown', function (ev) {
        if (kb == null) return;
        var step = (hov === 'x' ? pw : ph) / 50, dir = ev.key === 'ArrowRight' || ev.key === 'ArrowDown' ? 1 : (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp' ? -1 : 0);
        if (!dir) return; ev.preventDefault();
        kb = Math.max(hov === 'x' ? m.l : m.t, Math.min(hov === 'x' ? m.l + pw : m.t + ph, kb + dir * step));
        show(hov === 'x' ? kb : m.l + pw / 2, hov === 'x' ? m.t : kb);
      });
    }
  };

  /* linear interpolation of series pts: given value a on component ia, return component ib */
  function interp(pts, a, ia, ib) {
    var n = pts.length, i;
    if (!n) return null;
    var lo = pts[0][ia], hi = pts[n - 1][ia];
    if (lo > hi) { // descending
      if (a > lo || a < hi) return null;
    } else if (a < lo - 1e-12 || a > hi + 1e-12) return null;
    var res = null;
    for (i = 0; i < n - 1; i++) {
      var a0 = pts[i][ia], a1 = pts[i + 1][ia];
      if ((a >= a0 && a <= a1) || (a <= a0 && a >= a1)) {
        res = a1 === a0 ? pts[i + 1][ib] : pts[i][ib] + (pts[i + 1][ib] - pts[i][ib]) * (a - a0) / (a1 - a0);
        if (a1 > a && a0 <= a) return res;     // first matching segment (left-continuous)
      }
    }
    return res;
  }

  /* table view: rows of (x, y_series...) when series share x, else blocks. cfg.swap shows (y, x) */
  Chart.table = function (cfg, maxRows) {
    var ss = (cfg.series || []).filter(function (s) { return s.pts && s.pts.length && s.name && s.table !== false; });
    var tbl = document.createElement('table'); tbl.className = 'ilp-table';
    if (!ss.length) return tbl;
    var xi = cfg.swap ? 1 : 0, yi = 1 - xi;
    var same = ss.every(function (s) { return s.pts.length === ss[0].pts.length && s.pts.every(function (p, i) { return Math.abs(p[xi] - ss[0].pts[i][xi]) < 1e-9 * (1 + Math.abs(p[xi])); }); });
    var thead = html('thead', '', tbl), hr = html('tr', '', thead);
    var xl = cfg.swap ? ((cfg.y && cfg.y.label) || 'y') : ((cfg.x && cfg.x.label) || 'x');
    var yl = cfg.swap ? ((cfg.x && cfg.x.label) || 'x') : ((cfg.y && cfg.y.label) || 'y');
    if (same) {
      html('th', '', hr, xl); ss.forEach(function (s) { html('th', '', hr, s.name + (s.unit ? ' (' + s.unit + ')' : '')); });
      var body = html('tbody', '', tbl), n = ss[0].pts.length, stp = Math.max(1, Math.ceil(n / (maxRows || 30)));
      for (var i = 0; i < n; i += stp) { var tr = html('tr', '', body); html('td', '', tr, fmtNum(ss[0].pts[i][xi])); ss.forEach(function (s) { html('td', '', tr, fmtNum(s.pts[i][yi])); }); }
    } else {
      html('th', '', hr, '#'); html('th', '', hr, xl); html('th', '', hr, yl);
      var b2 = html('tbody', '', tbl);
      ss.forEach(function (s) { var stp2 = Math.max(1, Math.ceil(s.pts.length / 12)); for (var j = 0; j < s.pts.length; j += stp2) { var r = html('tr', '', b2); html('td', '', r, s.name); html('td', '', r, fmtNum(s.pts[j][xi])); html('td', '', r, fmtNum(s.pts[j][yi])); } });
    }
    return tbl;
  };

  Chart.fmtNum = fmtNum;
  root.ILPChart = Chart;
})(typeof self !== 'undefined' ? self : this);
