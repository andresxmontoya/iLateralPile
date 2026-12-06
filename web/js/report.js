/* iLateralPile - detailed calculation report (equations rendered with KaTeX, bundled in vendor/katex).
   ILPReport.render(wrap, ctx) writes a complete calculation memo for the current input into `wrap`.
   Every number comes from the same ILP engine that drives the charts; nothing is typed in by hand. */
(function (root) {
  'use strict';
  var U = root.ILPU, ILP = root.ILP, T = String.raw;
  var X, wrap, nEq, nSec, figs = [];

  /* ------------------------------------------------------------------ small helpers */
  function L(en, es) { return X.lang === 'es' ? es : en; }
  function tn(v, d) {                       // number -> TeX
    var s = U.fmt(v, d || 4);
    if (s === '–') return T`\text{n/a}`;
    var m = s.match(/^(-?[\d.]+)e([+-]\d+)$/);
    return m ? m[1] + T`\times 10^{` + parseInt(m[2], 10) + '}' : s;
  }
  function Q(q, v, d) { return tn(U.fromSI(q, v, X.sys), d); }                 // number in display units
  function ul(l) {
    return l.replace(/²/g, '^{2}').replace(/³/g, '^{3}').replace(/·/g, T`\cdot `).replace(/-/g, T`\text{-}`).replace(/°/g, '^{\\circ}');
  }
  function ut(q) {                                                              // unit -> TeX
    var l = U.label(q, X.sys);
    return l ? T`\,\mathrm{` + ul(l) + '}' : '';
  }
  function pn(q, v, d) { return U.fmt(U.fromSI(q, v, X.sys), d || 4) + ' ' + U.label(q, X.sys); }   // plain text
  function tx(s) { return T`\text{` + s + '}'; }
  function QU(q, v, d) { return Q(q, v, d) + ut(q); }
  // soil strengths used inside force equations: ksf / kcf (US) or kPa / kN/m3 (SI) so that units close
  function sfv(v) { return X.sys === 'US' ? v / 0.0478802589 / 1000 : v; }
  function sfu() { return X.sys === 'US' ? T`\,\mathrm{ksf}` : T`\,\mathrm{kPa}`; }
  function gfv(v) { return X.sys === 'US' ? v / 0.1570874638 / 1000 : v; }
  function gfu() { return X.sys === 'US' ? T`\,\mathrm{kcf}` : T`\,\mathrm{kN/m^{3}}`; }
  function sfs(v, d) { return tn(sfv(v), d) + sfu(); }
  function ld(v) { return U.fromSI('len', v, X.sys); }       // length in display units (for dimensionless ratios)
  function ok(b) { return b ? T`\ \checkmark` : T`\ \times`; }

  function kx(tex, el, display) {
    try { root.katex.render(tex, el, { displayMode: !!display, throwOnError: false, strict: 'ignore', output: 'html' }); }
    catch (e) { el.textContent = tex; }
  }
  function rich(el, s) {
    String(s).split('$').forEach(function (part, i) {
      if (i % 2 === 0) { if (part) el.appendChild(document.createTextNode(part)); }
      else { var sp = document.createElement('span'); kx(part, sp, false); el.appendChild(sp); }
    });
    return el;
  }
  function P(s, cls) { var p = X.h('p', { class: cls || '' }); rich(p, s); wrap.appendChild(p); return p; }
  function eq(tex, o) {
    o = o || {};
    var w = X.h('div', { class: 'eq' + (o.sub ? ' sub' : '') }), b = X.h('div', { class: 'eq-b' });
    kx(tex, b, true); w.appendChild(b);
    if (!o.nonum) { nEq++; w.appendChild(X.h('span', { class: 'eq-n', text: '(' + nEq + ')' })); }
    wrap.appendChild(w);
    return nEq;
  }
  function S(title) { nSec++; wrap.appendChild(X.h('h3', { class: 'rep-s', text: nSec + '. ' + title })); }
  function S2(title) { var e = X.h('h4', { class: 'rep-s2' }); rich(e, title); wrap.appendChild(e); }
  function bullets(items) { var ul = X.h('ul', { class: 'refs' }); items.forEach(function (s) { var li = X.h('li'); rich(li, s); ul.appendChild(li); }); wrap.appendChild(ul); }
  function table(head, rows, o) {
    o = o || {};
    var tb = X.h('table', { class: 'tbl rep-t' }), th = X.h('tr');
    head.forEach(function (c, i) { var e = X.h('th'); rich(e, c); if (o.left) e.style.textAlign = 'left'; th.appendChild(e); });
    tb.appendChild(X.h('thead', null, [th]));
    var bd = X.h('tbody');
    rows.forEach(function (r) {
      var tr = X.h('tr', { class: r.cls || '' });
      (r.cells || r).forEach(function (c, i) { var td = X.h('td', { class: i > 0 && !o.left ? 'n' : '' }); rich(td, c); if (o.left) td.style.textAlign = 'left'; tr.appendChild(td); });
      bd.appendChild(tr);
    });
    tb.appendChild(bd);
    wrap.appendChild(X.h('div', { class: 'tscroll' }, [tb]));
  }
  function figure(ids, caption) {
    var cfgs = ids.filter(function (id) { return X.cfgs[id]; });
    if (!cfgs.length) return;
    var row = X.h('div', { class: 'fig-row n' + cfgs.length });
    cfgs.forEach(function (id) {
      var box = X.h('div', { class: 'chart-box fig-box' });
      var cell = X.h('div', { class: 'fig-cell' }, [X.h('div', { class: 'fig-t', text: X.cfgs[id].title || '' }), box]);
      row.appendChild(cell);
      figs.push({ box: box, cfg: X.cfgs[id] });
    });
    wrap.appendChild(X.h('figure', { class: 'fig' }, [row, X.h('figcaption', { text: caption })]));
  }
  function mount() {
    figs.forEach(function (f) { try { f.inst = new X.Chart(f.box, f.cfg); } catch (e) { f.box.textContent = ''; } });
  }

  /* ------------------------------------------------------------------ shared quantities */
  function soilCore() {
    var s = X.state.soil;
    return s.type === 'cohesive' ? { type: 'cohesive', cu: s.cu } : { type: 'cohesionless', gamma: s.gamma, phi: s.phi };
  }
  function quadLines(A, B, C, x, sym) {            // A x^2 + B x + C = 0  (positive root)
    return T`\begin{aligned}A&=${tn(A)},\quad B=${tn(B)},\quad C=${tn(C)}\\ ${sym}&=\frac{-B+\sqrt{B^{2}-4AC}}{2A}=\frac{-(${tn(B)})+\sqrt{(${tn(B)})^{2}-4(${tn(A)})(${tn(C)})}}{2(${tn(A)})}=${tn(x)}\end{aligned}`;
  }

  /* ------------------------------------------------------------------ 5. section strength */
  function sectionBlock() {
    var st = X.state, sec = X.res.section, kind = sec.kind, sys = X.sys, E = ILP.E_STEEL;
    if (kind === 'custom') {
      P(L('The section is user-defined: the plastic (yield) moment and the flexural rigidity are entered directly.',
        'La sección es definida por el usuario: el momento plástico (de fluencia) y la rigidez a flexión se ingresan directamente.'));
      eq(T`M_y=${QU('m', sec.MyEff)},\qquad EI=${QU('ei', sec.EI || 0)}`, { nonum: true });
      return;
    }
    if (kind === 'pipe') {
      var sp = sec.section, Fy = sp.Fy, t = sp.t, D = sp.D;
      P(L('Steel pipe pile: compactness and nominal flexural strength per AISC 360-22, Section F8 (round HSS and pipe).',
        'Pilote de tubería de acero: compacidad y resistencia nominal a flexión según AISC 360-22, Sección F8 (HSS redondo y tubería).'));
      eq(T`\begin{aligned}d_i&=D-2t=${QU('sl', D)}-2(${QU('sl', t)})=${QU('sl', D - 2 * t)}\\
A&=\tfrac{\pi}{4}\left(D^{2}-d_i^{2}\right)=${tn(sp.A * U.fromSI('sl', 1, sys) ** 2)}\,\mathrm{${sys === 'US' ? 'in' : 'mm'}^{2}}\\
I&=\tfrac{\pi}{64}\left(D^{4}-d_i^{4}\right)=${tn(sp.I * U.fromSI('sl', 1, sys) ** 4)}\,\mathrm{${sys === 'US' ? 'in' : 'mm'}^{4}}\\
S&=\frac{I}{D/2}=${tn(sp.S * U.fromSI('sl', 1, sys) ** 3)}\,\mathrm{${sys === 'US' ? 'in' : 'mm'}^{3}},\qquad
Z=\frac{D^{3}-d_i^{3}}{6}=${tn(sp.Z * U.fromSI('sl', 1, sys) ** 3)}\,\mathrm{${sys === 'US' ? 'in' : 'mm'}^{3}}\end{aligned}`);
      eq(T`\lambda=\frac{D}{t}=${tn(sp.lambda)},\qquad \lambda_p=\frac{0.07E}{F_y}=\frac{0.07(${QU('str', E)})}{${QU('str', Fy)}}=${tn(sp.lambdaP)},\qquad \lambda_r=\frac{0.31E}{F_y}=${tn(sp.lambdaR)}`);
      var cls = { compact: L('compact', 'compacta'), noncompact: L('noncompact', 'no compacta'), slender: L('slender', 'esbelta') }[sp.cls];
      P(L('Classification: $\\lambda ' + (sp.cls === 'compact' ? '\\le \\lambda_p' : sp.cls === 'noncompact' ? '\\le \\lambda_r' : '> \\lambda_r') + '$, therefore the section is ' + cls + '.',
        'Clasificación: $\\lambda ' + (sp.cls === 'compact' ? '\\le \\lambda_p' : sp.cls === 'noncompact' ? '\\le \\lambda_r' : '> \\lambda_r') + '$, por lo tanto la sección es ' + cls + '.'));
      if (sp.cls === 'compact') eq(T`M_n=M_p=F_yZ=${QU('str', Fy)}\times ${tn(sp.Z * U.fromSI('sl', 1, sys) ** 3)}\,\mathrm{${sys === 'US' ? 'in' : 'mm'}^{3}}=${QU('m', sp.Mn)}\qquad\text{(AISC F8-1)}`);
      else if (sp.cls === 'noncompact') eq(T`M_n=\left(\frac{0.021E}{D/t}+F_y\right)S\le M_p=${QU('m', sp.Mp)}\;\Rightarrow\; M_n=${QU('m', sp.Mn)}\qquad\text{(F8-2)}`);
      else eq(T`M_n=F_{cr}S,\quad F_{cr}=\frac{0.33E}{D/t}\le F_y\;\Rightarrow\; M_n=${QU('m', sp.Mn)}\qquad\text{(F8-3)}`);
      var Pr = st.sec.Paxial || 0;
      if (Pr) {
        var r = Math.min(Math.abs(Pr) / sp.Py, 1);
        P(L('Axial force $P_r$ reduces the flexural capacity. $P_c$ is taken as the yield strength $P_y=F_yA$ (the embedded pile is assumed laterally supported by the soil; verify AISC H1 with the actual unbraced length if a free length exists above grade). The H1-1 interaction is solved for $M_r$:',
          'La fuerza axial $P_r$ reduce la capacidad a flexión. Se toma $P_c$ igual a la resistencia de fluencia $P_y=F_yA$ (el pilote embebido se supone soportado lateralmente por el suelo; verificar AISC H1 con la longitud no arriostrada real si existe tramo libre sobre el terreno). Se despeja $M_r$ de la interacción H1-1:'));
        eq(T`r=\frac{P_r}{P_y}=\frac{${QU('f', Pr)}}{${QU('f', sp.Py)}}=${tn(r)},\qquad M_r=\begin{cases}\tfrac{9}{8}M_n(1-r) & r\ge 0.2\\[2pt] M_n\left(1-\tfrac{r}{2}\right) & r<0.2\end{cases}=${QU('m', sec.MyEff)}`);
      }
      eq(T`EI=E\,I=${QU('ei', sp.EI)},\qquad \phi_b=0.90,\quad \Omega_b=1.67`, { nonum: true });
      return;
    }
    if (kind === 'rcsq') {
      var q = sec.section, sq = st.sec, B = sec.D, fcq = sq.fc, fyq = sq.fy, nbq = q.nBars, mq = q.perFace, Abq = Math.PI * sq.dBar * sq.dBar / 4;
      var inQ = X.sys === 'US' ? 'in' : 'mm', fq = U.fromSI('sl', 1, X.sys), x0 = sq.cover + sq.dSpiral + sq.dBar / 2;
      P(L('Square tied reinforced-concrete pile: nominal flexural strength from strain compatibility at the axial force $P_r$ (ACI 318-19, Sections 22.2 and 22.4), bending about an axis parallel to a face. The $n_b$ bars are equally spaced round the perimeter, $m=n_b/4+1$ bars per face.',
        'Pilote cuadrado de concreto reforzado con estribos: resistencia nominal a flexión por compatibilidad de deformaciones para la fuerza axial $P_r$ (ACI 318-19, Secciones 22.2 y 22.4), flexión respecto a un eje paralelo a una cara. Las $n_b$ barras se distribuyen uniformemente en el perímetro, $m=n_b/4+1$ barras por cara.'));
      eq(T`\begin{aligned}A_g&=B^{2}=${tn(q.Ag * fq * fq)}\,\mathrm{${inQ}^{2}},\qquad A_{st}=n_b\tfrac{\pi}{4}d_b^{2}=${nbq}\times ${tn(Abq * fq * fq)}=${tn(q.Ast * fq * fq)}\,\mathrm{${inQ}^{2}}\\
\rho&=\frac{A_{st}}{A_g}=${tn(q.Ast / q.Ag * 100, 3)}\,\%,\qquad m=${mq}\\
d_1&=c_c+d_{t}+\frac{d_b}{2}=${QU('sl', x0)},\qquad d_i=d_1+(i-1)\,\frac{B-2d_1}{m-1},\quad i=1\ldots m\end{aligned}`);
      P(L('Layer $i$ (measured from the compression face) holds $m$ bars if it is an outer layer ($i=1$ or $i=m$) and 2 bars otherwise.', 'La capa $i$ (medida desde la cara en compresión) tiene $m$ barras si es una capa exterior ($i=1$ o $i=m$) y 2 barras en caso contrario.'));
      eq(T`\beta_1=${tn(q.beta1, 3)}\quad (f'_c=${QU('str', fcq)}),\qquad \varepsilon_{si}=0.003\,\frac{c-d_i}{c},\qquad f_{si}=\max\!\left[-f_y,\ \min\!\left(f_y,\ E_s\,\varepsilon_{si}\right)\right]`);
      eq(T`\begin{aligned}P_n(c)&=0.85f'_c\,B\,a+\sum_i n_i A_b\left(f_{si}-0.85f'_c\,[d_i<a]\right)=P_r\\ M_n(c)&=0.85f'_c\,B\,a\left(\tfrac{B}{2}-\tfrac{a}{2}\right)+\sum_i n_i A_b\left(f_{si}-0.85f'_c\,[d_i<a]\right)\left(\tfrac{B}{2}-d_i\right)\end{aligned}\qquad a=\beta_1 c`);
      if (q.ok) {
        var eyq = fyq / E, regq = q.epsT <= eyq ? L('compression-controlled', 'controlada por compresión') : q.epsT >= eyq + 0.003 ? L('tension-controlled', 'controlada por tracción') : L('transition', 'transición');
        eq(T`P_r=${QU('f', sq.Paxial || 0)}\;\Rightarrow\; c=${QU('sl', q.c)},\ a=${QU('sl', q.beta1 * q.c)},\qquad M_n=${QU('m', q.Mn)}`, { nonum: true });
        eq(T`\varepsilon_t=0.003\,\frac{d_m-c}{c}=${tn(q.epsT, 4)},\qquad \varepsilon_y=\frac{f_y}{E_s}=${tn(eyq, 4)}\ \Rightarrow\ \text{${regq}}`, { nonum: true });
        eq(T`\phi=\begin{cases}0.65 & \varepsilon_t\le\varepsilon_y\\ 0.65+0.25\,\dfrac{\varepsilon_t-\varepsilon_y}{0.003} & \varepsilon_y<\varepsilon_t<\varepsilon_y+0.003\\ 0.90 & \varepsilon_t\ge\varepsilon_y+0.003\end{cases}=${tn(q.phi, 3)},\qquad \phi M_n=${QU('m', q.phiMn)}`);
        eq(T`P_0=0.85f'_c(A_g-A_{st})+f_yA_{st}=${QU('f', q.P0)}`, { nonum: true });
      } else {
        P(L('The axial force is outside the range of the interaction diagram: flexural capacity is taken as zero.', 'La fuerza axial está fuera del rango del diagrama de interacción: la capacidad a flexión se toma igual a cero.'), 'note warn');
      }
      eq(T`E_c=4700\sqrt{f'_c\,[\mathrm{MPa}]}\ \mathrm{MPa}=${QU('str', q.Ec)},\quad I_g=\frac{B^{4}}{12},\quad EI_{eff}=${tn(sec.EI / (q.Ec * q.Ig), 3)}\,E_cI_g=${QU('ei', sec.EI)}`);
      return;
    }
    // reinforced concrete circular shaft
    var rc = sec.section, ss = st.sec, D2 = sec.D, fc = ss.fc, fy = ss.fy, Es = E;
    var nb = Math.round(ss.nBars), Ab = Math.PI * ss.dBar * ss.dBar / 4, rs = D2 / 2 - ss.cover - ss.dSpiral - ss.dBar / 2;
    var inU = X.sys === 'US' ? 'in' : 'mm', f2 = U.fromSI('sl', 1, X.sys);
    P(L('Circular reinforced-concrete shaft: nominal flexural strength from strain compatibility at the axial force $P_r$ (ACI 318-19, Sections 22.2 and 22.4), spiral transverse reinforcement.',
      'Pila circular de concreto reforzado: resistencia nominal a flexión por compatibilidad de deformaciones para la fuerza axial $P_r$ (ACI 318-19, Secciones 22.2 y 22.4), refuerzo transversal en espiral.'));
    eq(T`\begin{aligned}A_g&=\tfrac{\pi}{4}D^{2}=${tn(rc.Ag * f2 * f2)}\,\mathrm{${inU}^{2}},\qquad A_{st}=n_b\tfrac{\pi}{4}d_b^{2}=${nb}\times ${tn(Ab * f2 * f2)}=${tn(rc.Ast * f2 * f2)}\,\mathrm{${inU}^{2}}\\
\rho&=\frac{A_{st}}{A_g}=${tn(rc.Ast / rc.Ag * 100, 3)}\,\%\\
r_s&=\frac{D}{2}-c_c-d_{sp}-\frac{d_b}{2}=${QU('sl', rs)},\qquad d_i=\frac{D}{2}-r_s\cos\frac{2\pi i}{n_b}\end{aligned}`);
    eq(T`\beta_1=\begin{cases}0.85 & f'_c\le 4\ \mathrm{ksi}\\ 0.85-0.05\,(f'_c-4)\ \ge 0.65 & f'_c>4\ \mathrm{ksi}\end{cases}=${tn(rc.beta1, 3)}\quad (f'_c=${QU('str', fc)})`);
    eq(T`\varepsilon_{si}=0.003\,\frac{c-d_i}{c},\qquad f_{si}=\max\!\left[-f_y,\ \min\!\left(f_y,\ E_s\,\varepsilon_{si}\right)\right]`);
    eq(T`\begin{aligned}P_n(c)&=0.85f'_cA_c+\sum_i A_b\left(f_{si}-0.85f'_c\,[d_i<a]\right)=P_r\\ M_n(c)&=0.85f'_cA_c\,\bar y+\sum_i A_b\left(f_{si}-0.85f'_c\,[d_i<a]\right)\left(\tfrac{D}{2}-d_i\right)\end{aligned}\qquad a=\beta_1 c`);
    if (rc.ok) {
      var ey = fy / Es, regime = rc.epsT <= ey ? L('compression-controlled', 'controlada por compresión') : rc.epsT >= ey + 0.003 ? L('tension-controlled', 'controlada por tracción') : L('transition', 'transición');
      eq(T`P_r=${QU('f', ss.Paxial || 0)}\;\Rightarrow\; c=${QU('sl', rc.c)},\ a=${QU('sl', rc.beta1 * rc.c)},\qquad M_n=${QU('m', rc.Mn)}`, { nonum: true });
      eq(T`\varepsilon_t=0.003\,\frac{d_t-c}{c}=${tn(rc.epsT, 4)},\qquad \varepsilon_y=\frac{f_y}{E_s}=${tn(ey, 4)}\ \Rightarrow\ \text{${regime}}`, { nonum: true });
      eq(T`\phi=\begin{cases}0.75 & \varepsilon_t\le\varepsilon_y\\ 0.75+0.15\,\dfrac{\varepsilon_t-\varepsilon_y}{0.003} & \varepsilon_y<\varepsilon_t<\varepsilon_y+0.003\\ 0.90 & \varepsilon_t\ge\varepsilon_y+0.003\end{cases}=${tn(rc.phi, 3)},\qquad \phi M_n=${QU('m', rc.phiMn)}`);
      eq(T`P_0=0.85f'_c(A_g-A_{st})+f_yA_{st}=${QU('f', rc.P0)}`, { nonum: true });
    } else {
      P(L('The axial force is outside the range of the interaction diagram: flexural capacity is taken as zero.', 'La fuerza axial está fuera del rango del diagrama de interacción: la capacidad a flexión se toma igual a cero.'), 'note warn');
    }
    eq(T`E_c=4700\sqrt{f'_c\,[\mathrm{MPa}]}\ \mathrm{MPa}=${QU('str', rc.Ec)},\quad I_g=\tfrac{\pi}{64}D^{4},\quad EI_{eff}=${tn(sec.EI / (rc.Ec * rc.Ig), 3)}\,E_cI_g=${QU('ei', sec.EI)}`);
  }

  /* ------------------------------------------------------------------ 6. Broms ultimate capacity */
  function modeTable(u, head) {
    var rows = [];
    ['short', 'intermediate', 'long'].forEach(function (k) {
      var c = u.candidates[k]; if (!c) return;
      var gov = k === u.mode;
      rows.push({ cls: gov ? 'gov' : '', cells: [X.t(k) + (gov ? ' ◆' : ''), pn('f', c.P), c.f ? pn('len', c.f) : '–', c.Mmax ? pn('m', c.Mmax) : '–', c.valid ? '✔' : '✖ (n/a)'] });
    });
    table([L('Mode', 'Modo'), '$P_i$', '$f$', '$M_{max}$', L('Valid', 'Válido')], rows, {});
  }

  function bromsCase(c) {
    var r = c.r, u = r.ultimate, p = r.pile, sd = X.state.soil, b = p.b, Lp = p.L, e = p.e, My = r.section.MyEff, MyN = r.section.MyNegEff;
    var clay = sd.type === 'cohesive', fx = p.head === 'fixed', cd = u.candidates, cu = sd.cu;
        var mA = T`M_y^{+}`, mB = T`M_y^{-}`;
    if (clay) {
      var lam = Lp / b - 1.5, eps = e / b + 1.5, my = My / (cu * b * b * b), mn = MyN / (cu * b * b * b), cuT = sfs(cu);
      var lines = [];
      if (!fx) lines.push(T`\varepsilon&=\frac{e_{eq}}{b}+1.5=\frac{${QU('len', e)}}{${QU('len', b)}}+1.5=${tn(eps)}`);
      lines.push(T`\Lambda&=\frac{L}{b}-1.5=\frac{${QU('len', Lp)}}{${QU('len', b)}}-1.5=${tn(lam)}`);
      lines.push(T`m_y&=\frac{${fx ? mA : 'M_y'}}{c_u\,b^{3}}=\frac{${QU('m', My)}}{(${cuT})(${QU('len', b)})^{3}}=${tn(my)}`);
      if (fx) lines.push(T`m_y^{-}&=\frac{${mB}}{c_u\,b^{3}}=\frac{${QU('m', MyN)}}{(${cuT})(${QU('len', b)})^{3}}=${tn(mn)}`);
      eq(T`\begin{aligned}` + lines.join(T`\\`) + T`\end{aligned}`, { nonum: true });
      P(L('Dimensionless load $x=P/(c_u b^{2})$. Resistance $p_u=9c_ub$ acts below depth $1.5b$ (zero above).', 'Carga adimensional $x=P/(c_u b^{2})$. La reacción $p_u=9c_ub$ actúa bajo la profundidad $1.5b$ (nula por encima).'));
      if (!fx) {
        S2(L('Short pile (soil failure, rigid rotation)', 'Pilote corto (falla del suelo, rotación rígida)'));
        if (lam <= 0) P(L('$L\\le 1.5b$: no mobilised resistance, $P_s=0$.', '$L\\le 1.5b$: no hay resistencia movilizada, $P_s=0$.'));
        else {
          eq(T`\frac{x^{2}}{36}+\left(\varepsilon+\frac{\Lambda}{2}\right)x-\frac{9}{4}\Lambda^{2}=0`);
          var Bs = eps + 0.5 * lam, Cs = -2.25 * lam * lam, xs = cd.short.P / (cu * b * b);
          eq(quadLines(1 / 36, Bs, Cs, xs, 'x'), { nonum: true, sub: true });
          eq(T`\begin{aligned}P_s&=x\,c_ub^{2}=${tn(xs)}(${cuT})(${QU('len', b)})^{2}=${QU('f', cd.short.P)}\\
f&=\frac{P_s}{9c_ub}=${QU('len', cd.short.f)},\qquad g=L-1.5b-f=${QU('len', cd.short.g)}\ ${ok(cd.short.valid)}\ (g\ge0)\\
M_{max}&=\tfrac{9}{4}c_u\,b\,g^{2}=${QU('m', cd.short.Mmax)}\ \ \ (${tx(L('at','a'))}\ z=1.5b+f=${QU('len', 1.5 * b + cd.short.f)})\end{aligned}`, { nonum: true, sub: true });
        }
        S2(L('Long pile (plastic hinge in the shaft)', 'Pilote largo (rótula plástica en el fuste)'));
        eq(T`\frac{x^{2}}{18}+\varepsilon x-m_y=0`);
        var xl = cd.long.P / (cu * b * b);
        eq(quadLines(1 / 18, eps, -my, xl, 'x'), { nonum: true, sub: true });
        eq(T`\begin{aligned}P_l&=${QU('f', cd.long.P)},\quad f=\frac{P_l}{9c_ub}=${QU('len', cd.long.f)},\quad g=\sqrt{\frac{M_y}{2.25\,c_u\,b}}=${QU('len', cd.long.g)}\\
M_{max}&=M_y=${QU('m', My)},\qquad L_{crit}=1.5b+f+g=${QU('len', cd.long.Lcrit)}\end{aligned}`, { nonum: true, sub: true });
      } else {
        S2(L('Short pile (translation, fixed head)', 'Pilote corto (traslación, cabeza fija)'));
        eq(T`P_s=9\,c_u\,b\,(L-1.5b)=9(${cuT})(${QU('len', b)})(${QU('len', Lp - 1.5 * b)})=${QU('f', cd.short.P)}`);
        S2(L('Intermediate pile (hinge at the head, soil failure below)', 'Pilote intermedio (rótula en la cabeza, falla del suelo abajo)'));
        if (lam <= 0 || !cd.intermediate.P) P(L('Not applicable ($L\\le1.5b$).', 'No aplica ($L\\le1.5b$).'));
        else {
          eq(T`\frac{x^{2}}{36}+\left(1.5+\frac{\Lambda}{2}\right)x-\left(m_y^{-}+\frac{9}{4}\Lambda^{2}\right)=0`);
          var xi = cd.intermediate.P / (cu * b * b);
          eq(quadLines(1 / 36, 1.5 + 0.5 * lam, -(mn + 2.25 * lam * lam), xi, 'x'), { nonum: true, sub: true });
          eq(T`\begin{aligned}P_i&=${QU('f', cd.intermediate.P)},\quad f=\frac{P_i}{9c_ub}=${QU('len', cd.intermediate.f)},\quad g=L-1.5b-f=${QU('len', cd.intermediate.g)}\ ${ok(cd.intermediate.valid)}\\
M_{head}&=M_y^{-}=${QU('m', MyN)},\qquad M_{max}=\tfrac{9}{4}c_ub\,g^{2}=${QU('m', cd.intermediate.Mmax)}\end{aligned}`, { nonum: true, sub: true });
        }
        S2(L('Long pile (hinges at head and in the shaft)', 'Pilote largo (rótulas en la cabeza y en el fuste)'));
        eq(T`\frac{x^{2}}{18}+1.5\,x-\left(m_y^{+}+m_y^{-}\right)=0`);
        var xf = cd.long.P / (cu * b * b);
        eq(quadLines(1 / 18, 1.5, -(my + mn), xf, 'x'), { nonum: true, sub: true });
        eq(T`P_l=${QU('f', cd.long.P)},\quad f=${QU('len', cd.long.f)},\quad g=\sqrt{\frac{M_y^{+}}{2.25\,c_ub}}=${QU('len', cd.long.g)},\quad L_{crit}=1.5b+f+g=${QU('len', cd.long.Lcrit)}`, { nonum: true, sub: true });
      }
    } else {
      var phi = sd.phi, Kp = r.Kp, K = sd.gamma * b * Kp;
      eq(T`K_p=\tan^{2}\!\left(45^{\circ}+\frac{\phi'}{2}\right)=\tan^{2}(${tn(45 + phi / 2)}^{\circ})=${tn(Kp)},\qquad K=\gamma' b\,K_p=(${tn(gfv(sd.gamma))}${gfu()})(${QU('len', b)})(${tn(Kp)})=${sfs(K)}`, { nonum: true });
      P(L('Ultimate soil reaction $p_u=3K_p\\gamma' + "'" + ' b\\,z$ (linear with depth). With $K=\\gamma\' bK_p$: $p_u=3Kz$.', 'Reacción última del suelo $p_u=3K_p\\gamma\' b\\,z$ (lineal con la profundidad). Con $K=\\gamma\' bK_p$: $p_u=3Kz$.'));
      var Cl = ILP.C_LONG, sq = ILP.SQ23;
      if (!fx) {
        S2(L('Short pile (soil failure, rotation about a point near the tip)', 'Pilote corto (falla del suelo, rotación alrededor de un punto cerca de la punta)'));
        eq(T`P_s=\frac{\tfrac12\,K\,L^{3}}{e_{eq}+L}`);
        eq(T`\begin{aligned}P_s&=\frac{0.5\,(${sfs(K)})(${QU('len', Lp)})^{3}}{${QU('len', e)}+${QU('len', Lp)}}=${QU('f', cd.short.P)}\\
f&=\sqrt{\tfrac23}\sqrt{\frac{P_s}{K}}=${QU('len', cd.short.f)}\ ${ok(cd.short.valid)}\ (f\le L),\qquad M_{max}=P_s\left(e+\tfrac23 f\right)=${QU('m', cd.short.Mmax)}\end{aligned}`, { nonum: true, sub: true });
        S2(L('Long pile (plastic hinge in the shaft)', 'Pilote largo (rótula plástica en el fuste)'));
        eq(T`P_l\,e_{eq}+C\,P_l\sqrt{\frac{P_l}{K}}=M_y,\qquad C=\tfrac23\sqrt{\tfrac23}=${tn(Cl)}`);
        var lhs = cd.long.P * e + Cl * cd.long.P * Math.sqrt(cd.long.P / K);
        eq(T`P_l=${QU('f', cd.long.P)}\ (${tx(L('bisection','bisección'))}):\quad ${QU('f', cd.long.P)}(${QU('len', e)})+${tn(Cl)}\,(${QU('f', cd.long.P)})\sqrt{\frac{${QU('f', cd.long.P)}}{${sfs(K)}}}=${QU('m', lhs)}\approx M_y=${QU('m', My)}`, { nonum: true, sub: true });
        eq(T`f=\sqrt{\tfrac23}\sqrt{\frac{P_l}{K}}=${QU('len', cd.long.f)}\ ${ok(cd.long.valid)}\ (f\le L),\qquad M_{max}=M_y=${QU('m', My)}`, { nonum: true, sub: true });
      } else {
        S2(L('Short pile (translation, fixed head)', 'Pilote corto (traslación, cabeza fija)'));
        eq(T`P_s=1.5\,K\,L^{2}=1.5(${sfs(K)})(${QU('len', Lp)})^{2}=${QU('f', cd.short.P)}`);
        S2(L('Intermediate pile (hinge at the head)', 'Pilote intermedio (rótula en la cabeza)'));
        eq(T`P_i=\frac{M_y^{-}}{L}+\tfrac12KL^{2}=\frac{${QU('m', MyN)}}{${QU('len', Lp)}}+0.5(${sfs(K)})(${QU('len', Lp)})^{2}=${QU('f', cd.intermediate.P)}`);
        eq(T`Q=K\,L^{2}-\frac{M_y^{-}}{L}=${QU('f', cd.intermediate.Q)}\ ${ok(cd.intermediate.valid)}\ (Q\ge0),\qquad f=\sqrt{\tfrac23}\sqrt{\frac{P_i}{K}}=${QU('len', cd.intermediate.f)},\quad M_{max}=\tfrac23P_if-M_y^{-}=${QU('m', cd.intermediate.Mmax)}`, { nonum: true, sub: true });
        S2(L('Long pile (hinges at head and in the shaft)', 'Pilote largo (rótulas en la cabeza y en el fuste)'));
        eq(T`P_l\,e+C\,P_l\sqrt{\frac{P_l}{K}}=M_y^{+}+M_y^{-}`);
        eq(T`P_l=${QU('f', cd.long.P)},\quad f=\sqrt{\tfrac23}\sqrt{\frac{P_l}{K}}=${QU('len', cd.long.f)}\ ${ok(cd.long.valid)}\ (f\le L),\quad M_{max}=M_y^{+}=${QU('m', My)}`, { nonum: true, sub: true });
      }
    }
    S2(L('Governing mechanism', 'Mecanismo gobernante'));
    modeTable(u, p.head);
    eq(T`P_{ult}=\min\left\{P_i\ \middle|\ ${tx(L('mode i valid','modo i válido'))}\right\}=${QU('f', u.Pult)}\qquad\left(\text{${X.t(u.mode)}}\right)`);
  }

  /* ------------------------------------------------------------------ 7. design checks */
  function checksBlock() {
    var d = X.state.design || X.state.des, res = X.res, st = X.state, sd = st.soil, fx = st.pile.head === 'fixed';
    var byId = {}; res.checks.forEach(function (c) { byId[c.id] = c; });
    function verdict(c) { var q = { force: 'f', moment: 'm', length: 'sl' }[c.unit]; return T`\mathrm{DCR}=\frac{${Q(q, c.demand)}}{${Q(q, c.capacity)}}=${tn(c.ratio, 3)}\ \ ${ok(c.ok)}`; }
    function momentDemand(r, Pv) {
      var pile = { b: r.pile.b, e: r.pile.e, Mt: 0 };
      if (fx) return { txt: L('Fixed head: $M_{max}$ is the largest bending moment of the elastic (Winkler) solution under $P$ (Section 8).', 'Cabeza fija: $M_{max}$ es el mayor momento de la solución elástica (Winkler) bajo $P$ (Sección 8).') };
      var core = soilCore(), mm = ILP.freeHeadMomentAtLoad(core, pile, Pv), e = r.pile.e;
      if (core.type === 'cohesive')
        return { tex: T`f=\frac{P}{9c_ub}=${QU('len', mm.f)},\qquad M_{max}=P\left(e_{eq}+1.5b+\tfrac{f}{2}\right)=${QU('f', Pv)}\left(${QU('len', e)}+1.5(${QU('len', pile.b)})+\tfrac{${Q('len', mm.f)}}{2}\right)=${QU('m', mm.M)}` };
      return { tex: T`f=\sqrt{\tfrac23}\sqrt{\frac{P}{K}}=${QU('len', mm.f)},\qquad M_{max}=P\left(e_{eq}+\tfrac23f\right)=${QU('f', Pv)}\left(${QU('len', e)}+\tfrac23(${QU('len', mm.f)})\right)=${QU('m', mm.M)}` };
    }
    var any = false;
    if (byId.asd_cap) {
      any = true; S2(L('Allowable-strength (ASD) design', 'Diseño por resistencia admisible (ASD)'));
      var cA = byId.asd_cap, cm = byId.asd_mom, uA = X.resA.ultimate;
      eq(T`P_a\ \le\ \frac{P_{ult}}{FS}\quad\Rightarrow\quad ${QU('f', cA.demand)}\ \le\ \frac{${QU('f', uA.Pult)}}{${tn(cA.basis.FS)}}=${QU('f', cA.capacity)}`);
      eq(verdict(cA), { nonum: true, sub: true });
      if (cm) {
        var mdA = momentDemand(X.resA, cA.demand);
        if (mdA.txt) P(mdA.txt); else eq(mdA.tex, { nonum: true, sub: true });
        eq(T`M_{max}(P_a)\ \le\ \frac{M_n}{\Omega_b}\quad\Rightarrow\quad ${QU('m', cm.demand)}\ \le\ \frac{${QU('m', X.resA.section.MyEff)}}{${tn(cm.basis.Omega)}}=${QU('m', cm.capacity)}`);
        eq(verdict(cm), { nonum: true, sub: true });
      }
    }
    if (byId.defl) {
      any = true; S2(L('Service deflection', 'Deflexión de servicio'));
      var cd2 = byId.defl;
      eq(T`\left|y_{head}\right|\ \le\ y_{allow}\quad\Rightarrow\quad ${QU('sl', cd2.demand)}\ \le\ ${QU('sl', cd2.capacity)}`);
      eq(verdict(cd2), { nonum: true, sub: true });
    }
    if (byId.lrfd_cap) {
      any = true; S2(L('Load and resistance factor (LRFD) design', 'Diseño por factores de carga y resistencia (LRFD)'));
      var cL = byId.lrfd_cap, cmL = byId.lrfd_mom, uU = X.resU.ultimate;
      eq(T`P_u\ \le\ \phi_R\,P_{ult}\quad\Rightarrow\quad ${QU('f', cL.demand)}\ \le\ ${tn(cL.basis.phiR)}\,(${QU('f', uU.Pult)})=${QU('f', cL.capacity)}`);
      eq(verdict(cL), { nonum: true, sub: true });
      if (cmL) {
        var mdU = momentDemand(X.resU, cL.demand);
        if (mdU.txt) P(mdU.txt); else eq(mdU.tex, { nonum: true, sub: true });
        eq(T`M_{max}(P_u)\ \le\ \phi_b\,M_n\quad\Rightarrow\quad ${QU('m', cmL.demand)}\ \le\ ${tn(cmL.basis.phiB)}\,(${QU('m', X.resU.section.MyEff)})=${QU('m', cmL.capacity)}`);
        eq(verdict(cmL), { nonum: true, sub: true });
      }
    }
    if (!any) P(L('No design loads were entered; only the ultimate capacity is reported.', 'No se ingresaron cargas de diseño; solo se reporta la capacidad última.'), 'note');
  }

  /* ------------------------------------------------------------------ 8. service response */
  function serviceBlock() {
    var res = X.res, sv = res.service, st = X.state;
    if (!sv) { P(L('The service response requires the soil modulus ($k_h$ or $n_h$), the flexural rigidity $EI$ and an allowable load $P_a$. It was not computed for the current input.', 'La respuesta en servicio requiere el módulo del suelo ($k_h$ o $n_h$), la rigidez $EI$ y una carga admisible $P_a$. No se calculó para los datos actuales.'), 'note warn'); return; }
    var kind = res.kind, EI = res.section.EI, k = res.kEff, b = res.pile.b, Lp = res.pile.L, rel = ILP.relativeStiffness(EI, kind, k, b), r = sv.r, kRaw = kind === 'constant' ? st.stiff.kh : st.stiff.nh;
    P(L('The pile is modelled as an Euler–Bernoulli beam on a Winkler foundation (linear-elastic soil springs). The governing equation is solved with Hermite-cubic finite elements and the unit-load and unit-moment solutions are superposed, so any ($P$, $M_t$) pair is obtained exactly from two analyses.',
      'El pilote se modela como una viga de Euler–Bernoulli sobre cimentación de Winkler (resortes elásticos lineales). La ecuación gobernante se resuelve con elementos finitos de Hermite cúbicos y se superponen las soluciones de carga unitaria y momento unitario, de modo que cualquier par ($P$, $M_t$) se obtiene exactamente con dos análisis.'));
    if (kind === 'constant') eq(T`EI\,\frac{d^{4}y}{dz^{4}}+k_h\,b\,y=0,\qquad k_h=${tx(L('constant (cohesive soil)','constante (suelo cohesivo)'))}`);
    else eq(T`EI\,\frac{d^{4}y}{dz^{4}}+n_h\,z\,y=0,\qquad k_h(z)=n_h\,z\ ${tx(L('(cohesionless soil)','(suelo no cohesivo)'))}`);
    eq(T`${tx(L('Head:','Cabeza:'))}\ V=P,\ M=M_a\ (${tx(L('free','libre'))})\ ${tx(L('or','o'))}\ \theta=0\ (${tx(L('fixed','fija'))});\qquad ${tx(L('Tip:','Punta:'))}\ M=V=0`, { nonum: true });
    var red = st.stiff.red || 1;
    var cl = kind === 'constant'
      ? T`\beta=\left(\frac{k_h\,b}{4\,EI}\right)^{1/4}=${tn(rel / U.fromSI('len', 1, X.sys), 4)}\ \mathrm{${X.sys === 'US' ? 'ft' : 'm'}^{-1}},\qquad \beta L=${tn(rel * Lp, 3)}`
      : T`T=\left(\frac{EI}{n_h}\right)^{1/5}=${QU('len', 1 / rel)},\qquad \frac{L}{T}=${tn(rel * Lp, 3)}`;
    eq(T`k_{eff}=\eta\,k=${tn(red, 3)}\,(${QU('k', kRaw)})=${QU('k', k)},\qquad EI=${QU('ei', EI)}`, { nonum: true });
    eq(cl, { nonum: true });
    var beh = kind === 'constant'
      ? (rel * Lp > Math.PI ? L('long (flexible) pile, $\\beta L>\\pi$', 'pilote largo (flexible), $\\beta L>\\pi$') : rel * Lp < Math.PI / 4 ? L('rigid pile, $\\beta L<\\pi/4$', 'pilote rígido, $\\beta L<\\pi/4$') : L('intermediate stiffness, $\\pi/4\\le\\beta L\\le\\pi$', 'rigidez intermedia, $\\pi/4\\le\\beta L\\le\\pi$'))
      : (rel * Lp >= 4 ? L('long (flexible) pile, $L/T\\ge4$', 'pilote largo (flexible), $L/T\\ge4$') : rel * Lp <= 2 ? L('rigid pile, $L/T\\le2$', 'pilote rígido, $L/T\\le2$') : L('intermediate stiffness, $2<L/T<4$', 'rigidez intermedia, $2<L/T<4$'));
    P(L('Relative stiffness criterion: ', 'Criterio de rigidez relativa: ') + beh + '.');
    var u1 = r.unit.y[0], u2 = r.unitM ? -r.unitM.y[0] : 0, Mt = st.pile.head === 'free' ? (st.des.Ma || 0) : 0, Pa = sv.P;   // u2: head deflection per unit moment acting in the sense of P·e
    var slU = U.label('sl', X.sys), fU = U.label('f', X.sys), mU = U.label('m', X.sys);
    var dP = U.fromSI('sl', u1, X.sys) * U.factor('f', X.sys), dM = U.fromSI('sl', u2, X.sys) * U.factor('m', X.sys);
    eq(T`y_{head}=P\,\delta_{P}+M_a\,\delta_{M}=${QU('f', Pa)}\,(${tn(dP, 4)}\ \mathrm{${ul(slU)}/${ul(fU)}})+${QU('m', Mt)}\,(${tn(dM, 4)}\ \mathrm{${ul(slU)}/${ul(mU)}})=${QU('sl', r.yHead, 4)}`);
    var imax = 0, mm = 0, jv = 0, vm = 0;
    for (var i = r.iGround; i < r.M.length; i++) { if (Math.abs(r.M[i]) > mm) { mm = Math.abs(r.M[i]); imax = i; } if (Math.abs(r.V[i]) > vm) { vm = Math.abs(r.V[i]); jv = i; } }
    table([L('Quantity', 'Magnitud'), L('Value', 'Valor'), L('Location', 'Ubicación')], [
      [L('Head deflection $y_{head}$', 'Deflexión en cabeza $y_{head}$'), '$' + QU('sl', Math.abs(r.yHead), 3) + '$', L('head', 'cabeza')],
      [L('Ground-line deflection $y_g$', 'Deflexión a nivel del terreno $y_g$'), '$' + QU('sl', Math.abs(r.yGround), 3) + '$', '$z=0$'],
      [L('Ground-line rotation $\\theta_g$', 'Rotación a nivel del terreno $\\theta_g$'), '$' + tn(Math.abs(r.thetaGround) * 1000, 3) + T`\ \mathrm{mrad}` + '$', '$z=0$'],
      [L('Maximum moment $M_{max}$', 'Momento máximo $M_{max}$'), '$' + QU('m', mm, 4) + '$', '$z=' + QU('len', r.z[imax], 3) + '$'],
      [L('Maximum shear $V_{max}$', 'Cortante máximo $V_{max}$'), '$' + QU('f', vm, 4) + '$', '$z=' + QU('len', r.z[jv], 3) + '$']
    ], { left: false });
    var ratio = Pa / res.ultimate.Pult;
    P(L('Load level: $P_a/P_{ult}=' + tn(ratio, 3) + '$ ' + (ratio <= 0.5 ? '(≤ 0.5: the linear-elastic assumption is reasonable).' : '(> 0.5: soil non-linearity is likely significant and the Winkler deflection is unconservative; use p–y analysis).'),
      'Nivel de carga: $P_a/P_{ult}=' + tn(ratio, 3) + '$ ' + (ratio <= 0.5 ? '(≤ 0.5: la hipótesis lineal-elástica es razonable).' : '(> 0.5: la no linealidad del suelo probablemente es significativa y la deflexión de Winkler no es conservadora; usar análisis p–y).')));
  }


  function pyBlock() {
    var res = X.res, st = X.state, sd = st.soil, clay = sd.type === 'cohesive', a = X.py ? X.py() : null, d = st.des;
    if (!a || a.error) { P(L('The nonlinear p–y analysis requires the flexural rigidity $EI$ of the section; it was not computed for the current input.', 'El análisis p–y no lineal requiere la rigidez a flexión $EI$ de la sección; no se calculó para la entrada actual.'), 'note'); return; }
    P(L('The linear Winkler analysis above assumes that the soil reaction is proportional to the deflection. Real soil is not: the reaction saturates at the ultimate resistance $p_u$. The beam is therefore re-analysed with the same Hermite-cubic finite elements but with a nonlinear soil spring at every node, defined by a p–y curve. At each node the spring is the secant of the curve at the current deflection, $k_s=p(y)/y$, and the beam is solved repeatedly (with geometric-mean damping of $k_s$ between iterations) until the deflections stop changing:',
      'El análisis lineal de Winkler anterior supone que la reacción del suelo es proporcional a la deflexión. El suelo real no lo es: la reacción se satura en la resistencia última $p_u$. Por ello el pilote se reanaliza con los mismos elementos finitos de Hermite cúbicos pero con un resorte de suelo no lineal en cada nodo, definido por una curva p–y. En cada nodo el resorte es la secante de la curva a la deflexión actual, $k_s=p(y)/y$, y la viga se resuelve repetidamente (con amortiguamiento de media geométrica de $k_s$ entre iteraciones) hasta que las deflexiones dejan de cambiar:'));
    eq(T`EI\,\frac{d^{4}y}{dz^{4}}+p(y)=0,\qquad p(y)=k_s(y)\,y,\qquad k_s^{(i+1)}=\sqrt{k_s^{(i)}\,\frac{p\!\left(y^{(i)}\right)}{y^{(i)}}}`);
    var cyc = sd.cyc === 'cyclic', b = res.pile.b;
    if (clay) {
      S2(L('Soft clay — Matlock (1970)', 'Arcilla blanda — Matlock (1970)'));
      eq(T`p_u=\min\!\left[\left(3+\frac{\gamma' z}{c_u}+\frac{J\,z}{b}\right)c_u\,b,\ 9\,c_u\,b\right],\qquad y_{50}=2.5\,\varepsilon_{50}\,b`);
      eq(T`\frac{p}{p_u}=0.5\left(\frac{y}{y_{50}}\right)^{1/3}\le 1\qquad(${tx(L('static; ','estática; '))}\,p=p_u\ ${tx(L('for','para'))}\ y\ge 8\,y_{50})`);
      if (cyc) eq(T`\frac{p}{p_u}=0.72\ ${tx(L('at','en'))}\ y=3\,y_{50};\quad p=0.72\,p_u\,\frac{z}{z_r}\ (z<z_r)\ ${tx(L('or','o'))}\ 0.72\,p_u\ (z\ge z_r)\ ${tx(L('for','para'))}\ y\ge 15\,y_{50},\qquad z_r=\frac{6\,b}{\gamma' b/c_u+J}`);
      var pu1 = 0, zz = b; pu1 = Math.min((3 + sd.gamma * zz / sd.cu + sd.J * zz / b) * sd.cu * b, 9 * sd.cu * b);
      P(L('Parameters used: $c_u=' + QU('cu', sd.cu) + '$, $\\gamma\'=' + QU('gam', sd.gamma) + '$, $\\varepsilon_{50}=' + tn(sd.eps50, 3) + '$, $J=' + tn(sd.J, 3) + '$, ' + (cyc ? 'cyclic' : 'static') + ' loading; at $z=b$: $p_u=' + QU('lin', pu1) + '$, $y_{50}=' + QU('sl', 2.5 * sd.eps50 * b, 3) + '$.',
        'Parámetros usados: $c_u=' + QU('cu', sd.cu) + '$, $\\gamma\'=' + QU('gam', sd.gamma) + '$, $\\varepsilon_{50}=' + tn(sd.eps50, 3) + '$, $J=' + tn(sd.J, 3) + '$, carga ' + (cyc ? 'cíclica' : 'estática') + '; en $z=b$: $p_u=' + QU('lin', pu1) + '$, $y_{50}=' + QU('sl', 2.5 * sd.eps50 * b, 3) + '$.'));
    } else {
      S2(L('Sand — Reese, Cox and Koop (1974) / API RP 2A', 'Arena — Reese, Cox y Koop (1974) / API RP 2A'));
      eq(T`p_{us}=\gamma' z\left[\frac{K_0\,z\tan\phi\sin\beta}{\tan(\beta-\phi)\cos\alpha}+\frac{\tan\beta}{\tan(\beta-\phi)}\left(b+z\tan\beta\tan\alpha\right)+K_0\,z\tan\beta\left(\tan\phi\sin\beta-\tan\alpha\right)-K_a\,b\right]`);
      eq(T`p_{ud}=K_a\,b\,\gamma' z\left(\tan^{8}\beta-1\right)+K_0\,b\,\gamma' z\tan\phi\tan^{4}\beta,\qquad p_u=\min(p_{us},p_{ud})`);
      eq(T`\alpha=\frac{\phi'}{2},\quad \beta=45^{\circ}+\frac{\phi'}{2},\quad K_0=0.4,\quad K_a=\tan^{2}\!\left(45^{\circ}-\frac{\phi'}{2}\right)`, { nonum: true });
      eq(T`p=A\,p_u\tanh\!\left(\frac{k\,z\,y}{A\,p_u}\right),\qquad A=\max\!\left(3-0.8\,\frac{z}{b},\,0.9\right)\ ${tx(L('(static)','(estática)'))},\quad A=0.9\ ${tx(L('(cyclic)','(cíclica)'))}`);
      P(L('Parameters used: $\\gamma\'=' + QU('gam', sd.gamma) + '$, $\\phi\'=' + tn(sd.phi) + '^{\\circ}$, $k=' + QU('k', sd.kpy) + '$ (API initial modulus of subgrade reaction, $k z$ is the initial slope), ' + (cyc ? 'cyclic' : 'static') + ' loading.',
        'Parámetros usados: $\\gamma\'=' + QU('gam', sd.gamma) + '$, $\\phi\'=' + tn(sd.phi) + '^{\\circ}$, $k=' + QU('k', sd.kpy) + '$ (módulo inicial de reacción de API; $k z$ es la pendiente inicial), carga ' + (cyc ? 'cíclica' : 'estática') + '.'));
    }
    figure(['ch_pycv', 'ch_pyld'], L('Figure 5. p–y curves at selected depths and head load–deflection response: nonlinear p–y analysis against the linear springs entered as kh / nh.', 'Figura 5. Curvas p–y a profundidades seleccionadas y respuesta carga–deflexión en cabeza: análisis p–y no lineal frente a los resortes lineales ingresados como kh / nh.'));
    S2(L('Results and comparison with the linear model', 'Resultados y comparación con el modelo lineal'));
    table([L('Item', 'Concepto'), L('Linear springs', 'Resortes lineales'), L('p–y nonlinear', 'p–y no lineal'), L('p–y / linear', 'p–y / lineal')], X.pyRows(a).map(function (r) { return r; }), { left: false });
    figure(['ch_pyy', 'ch_pym', 'ch_pyp'], L('Figure 6. Nonlinear versus linear response at the service load: deflection, bending moment and soil reaction p against its limit.', 'Figura 6. Respuesta no lineal frente a la lineal bajo la carga de servicio: deflexión, momento flector y reacción del suelo p frente a su límite.'));
    var cu = a.cases.filter(function (c) { return c.id === 'U'; })[0] || a.cases[0];
    if (cu && cu.lin) {
      var lm = 0, i; for (i = 0; i < cu.lin.M.length; i++) lm = Math.max(lm, Math.abs(cu.lin.M[i]));
      var rM = cu.py.Mmax / lm, rY = Math.abs(cu.py.yHead) / Math.abs(cu.lin.yHead);
      P(L('Interpretation. At the governing load the nonlinear analysis gives a head deflection ' + tn(rY, 3) + ' times and a maximum moment ' + tn(rM, 3) + ' times the linear-spring values. ' + (rM > 1.05 ? 'The linear model understates the flexural demand: designing the shaft with the moments read from the linear springs would be unconservative.' : rM < 0.95 ? 'The linear model overstates the moment; the springs entered are softer than the soil response at this load level.' : 'The moment is practically insensitive to the nonlinearity at this load level.'),
        'Interpretación. Bajo la carga gobernante el análisis no lineal da una deflexión en cabeza ' + tn(rY, 3) + ' veces y un momento máximo ' + tn(rM, 3) + ' veces los valores con resortes lineales. ' + (rM > 1.05 ? 'El modelo lineal subestima la demanda a flexión: dimensionar el fuste con los momentos leídos de los resortes lineales sería no conservador.' : rM < 0.95 ? 'El modelo lineal sobreestima el momento; los resortes ingresados son más blandos que la respuesta del suelo a este nivel de carga.' : 'El momento es prácticamente insensible a la no linealidad a este nivel de carga.')));
    }
    P(L('The secant stiffness table shows the equivalent $k_h$ (clay) or $n_h$ (sand) that the p–y curve actually delivers at the service load, against the value entered. A ratio far from 1 means that the spring constants handed to the structural model do not represent the soil at the load level of the analysis, and must be re-derived by the geotechnical engineer for that load (and re-derived for seismic or cyclic cases).',
      'La tabla de rigidez secante muestra el $k_h$ (arcilla) o $n_h$ (arena) equivalente que realmente entrega la curva p–y a la carga de servicio, frente al valor ingresado. Una relación lejos de 1 indica que las constantes de resorte entregadas al modelo estructural no representan el suelo al nivel de carga del análisis y deben ser rederivadas por el geotecnista para esa carga (y rederivadas para casos sísmicos o cíclicos).'));
  }

  /* ------------------------------------------------------------------ main */
  function render(w, ctx) {
    X = ctx; wrap = w; nEq = 0; nSec = 0;
    figs.forEach(function (f) { if (f.inst && f.inst.ro) f.inst.ro.disconnect(); }); figs = [];
    var st = X.state, res = X.res, d = st.des, t = X.t, head = st.pile.head, sd = st.soil, clay = sd.type === 'cohesive';
    X.ensure();

    wrap.appendChild(X.h('div', { class: 'rep-head' }, [
      X.h('div', { class: 'rep-kicker', text: L('CALCULATION REPORT · LATERALLY LOADED SINGLE PILE', 'MEMORIA DE CÁLCULO · PILOTE INDIVIDUAL BAJO CARGA LATERAL') }),
      X.h('h2', { text: st.meta.name || t('project') }),
      X.h('p', { text: [st.meta.by ? t('by') + ': ' + st.meta.by : '', st.meta.date ? t('date') + ': ' + st.meta.date : '', L('Method: Broms (1964a, 1964b, 1965) + Winkler', 'Método: Broms (1964a, 1964b, 1965) + Winkler'), L('Units: ', 'Unidades: ') + (X.sys === 'US' ? 'US customary' : 'SI')].filter(Boolean).join('   ·   ') })
    ]));

    /* summary */
    S(L('Summary of results', 'Resumen de resultados'));
    var rowsC = res.checks.map(function (c) {
      var uq = { force: 'f', moment: 'm', length: 'sl' }[c.unit];
      return { cls: c.ok ? 'ok' : 'ng', cells: [t('c_' + c.id), '$' + QU(uq, c.demand) + '$', '$' + QU(uq, c.capacity) + '$', '$' + tn(c.ratio, 3) + '$', (c.ok ? '✔ ' + t('ok') : '✖ ' + t('ng'))] };
    });
    if (rowsC.length) table([t('check'), t('demand'), t('capacity'), t('ratio'), t('status')], rowsC);
    else P(t('noChecks'), 'note');
    var bad = res.checks.filter(function (c) { return !c.ok; });
    if (res.checks.length) P(bad.length ? L('Result: ' + bad.length + ' check(s) not satisfied.', 'Resultado: ' + bad.length + ' verificación(es) no cumplen.') : L('Result: all design checks are satisfied.', 'Resultado: todas las verificaciones de diseño cumplen.'), bad.length ? 'note warn' : 'note');
    var ws = res.warnings.slice(); if (res.diagrams.truncated) ws.push('trunc');
    if (ws.length) bullets(ws.map(function (k) { return '⚠ ' + t('w_' + k); }));

    /* 1. scope */
    S(L('Scope and method', 'Alcance y método'));
    P(L('This memo documents the preliminary evaluation of the ultimate lateral capacity and the service lateral response of a single vertical pile or drilled shaft. The ultimate capacity follows the limit-equilibrium method of Broms (1964a, 1964b, 1965) with the soil reaction idealised as rectangular (cohesive) or triangular (cohesionless); the service deflection uses a Winkler beam-on-elastic-foundation model. Structural capacity of the shaft is evaluated with the applicable U.S. standard (AISC 360-22 or ACI 318-19), and the design checks are written for both ASD and LRFD format.',
      'Esta memoria documenta la evaluación preliminar de la capacidad lateral última y de la respuesta lateral en servicio de un pilote vertical individual o pila excavada. La capacidad última sigue el método de equilibrio límite de Broms (1964a, 1964b, 1965), idealizando la reacción del suelo como rectangular (cohesivo) o triangular (no cohesivo); la deflexión en servicio usa un modelo de viga sobre cimentación elástica de Winkler. La capacidad estructural del fuste se evalúa con la norma de EE. UU. aplicable (AISC 360-22 o ACI 318-19) y las verificaciones se presentan en formato ASD y LRFD.'));
    P(L('Principal assumptions of the Broms method:', 'Hipótesis principales del método de Broms:'));
    bullets([
      L('Single pile in homogeneous soil; the soil is either purely cohesive ($\\phi=0$, undrained shear strength $c_u$) or purely cohesionless ($c=0$, effective unit weight $\\gamma\'$, friction angle $\\phi\'$).', 'Pilote individual en suelo homogéneo; el suelo es puramente cohesivo ($\\phi=0$, resistencia al corte no drenada $c_u$) o puramente no cohesivo ($c=0$, peso unitario efectivo $\\gamma\'$, ángulo de fricción $\\phi\'$).'),
      L('Rigid-plastic soil: the full ultimate reaction is mobilised along the failing length; deformations are not computed by the method.', 'Suelo rígido-plástico: la reacción última se moviliza completa en la longitud que falla; el método no calcula deformaciones.'),
      L('Rectangular pile cross-section of width $b$ (the diameter is used for circular piles); the shaft yields at the plastic moment $M_y$.', 'Sección de ancho $b$ (se usa el diámetro en pilotes circulares); el fuste fluye con el momento plástico $M_y$.'),
      L('Failure mechanism is the minimum over the geometrically valid modes: short (soil governs), intermediate (head hinge) and long (shaft hinge).', 'El mecanismo de falla es el mínimo entre los modos geométricamente válidos: corto (gobierna el suelo), intermedio (rótula en cabeza) y largo (rótula en el fuste).')
    ]);

    /* 2. notation */
    S(L('Notation', 'Notación'));
    table([L('Symbol', 'Símbolo'), L('Definition', 'Definición')], [
      ['$b$', L('pile width or diameter', 'ancho o diámetro del pilote')], ['$L$', L('embedded length', 'longitud embebida')],
      ['$e,\\ e_{eq}$', L('load height above ground; equivalent eccentricity $e+M/V$', 'altura de la carga sobre el terreno; excentricidad equivalente $e+M/V$')],
      ['$c_u$', L('undrained shear strength', 'resistencia al corte no drenada')], ["$\\gamma',\\ \\phi'$", L('effective unit weight and friction angle', 'peso unitario efectivo y ángulo de fricción')],
      ['$K_p,\\ K$', L("Rankine passive coefficient; $K=\\gamma' bK_p$", "coeficiente pasivo de Rankine; $K=\\gamma' bK_p$")],
      ['$M_y,\\ M_n$', L('plastic (yield) and nominal flexural strength of the shaft', 'momento plástico (de fluencia) y resistencia nominal a flexión del fuste')],
      ['$f,\\ g$', L('depth to zero shear (below $1.5b$ in clay); depth of the hinge below $f$', 'profundidad al cortante nulo (bajo $1.5b$ en arcilla); profundidad de la rótula bajo $f$')],
      ['$P_{ult}$', L('ultimate lateral load (minimum valid mode)', 'carga lateral última (mínimo de los modos válidos)')],
      ['$P_a,\\ M_a$', L('governing service shear and concomitant moment (ASD)', 'cortante de servicio gobernante y momento concomitante (ASD)')],
      ['$P_u,\\ M_u$', L('governing factored shear and concomitant moment (LRFD)', 'cortante mayorado gobernante y momento concomitante (LRFD)')],
      ['$FS,\\ \\phi_R$', L('global factor of safety (ASD); resistance factor (LRFD)', 'factor de seguridad global (ASD); factor de resistencia (LRFD)')],
      ['$\\Omega_b,\\ \\phi_b$', L('flexural safety factor (ASD) and resistance factor (LRFD)', 'factor de seguridad a flexión (ASD) y factor de resistencia (LRFD)')],
      ['$k_h,\\ n_h$', L('coefficient of horizontal subgrade reaction (clay); its rate of increase with depth (sand)', 'coeficiente de reacción horizontal del suelo (arcilla); su tasa de incremento con la profundidad (arena)')],
      ['$\\beta,\\ T$', L('relative stiffness factors of the pile–soil system', 'factores de rigidez relativa del sistema pilote–suelo')]
    ], { left: true });

    /* 3. input */
    S(L('Input data', 'Datos de entrada'));
    var inRows = [];
    inRows.push([L('Soil type', 'Tipo de suelo'), '', tx(clay ? L('Cohesive (clay)', 'Cohesivo (arcilla)') : L('Cohesionless (sand)', 'No cohesivo (arena)'))]);
    if (clay) inRows.push([L('Undrained shear strength', 'Resistencia al corte no drenada'), '$c_u$', QU('cu', sd.cu)]);
    else { inRows.push([L('Effective unit weight', 'Peso unitario efectivo'), "$\\gamma'$", QU('gam', sd.gamma)]); inRows.push([L('Friction angle', 'Ángulo de fricción'), "$\\phi'$", tn(sd.phi) + '^{\\circ}']); }
    if (!st.opt || st.opt.py !== 'off') inRows.push([clay ? L('Horizontal subgrade modulus (constant)', 'Módulo de reacción horizontal (constante)') : L('Rate of increase of subgrade modulus', 'Tasa de aumento del módulo de reacción'), clay ? '$k_h$' : '$n_h$', QU('k', clay ? st.stiff.kh : st.stiff.nh)]);
    if (!st.opt || st.opt.py !== 'off') inRows.push([L('Stiffness reduction factor (cyclic/sustained)', 'Factor de reducción de rigidez (cíclico/sostenido)'), '$\\eta$', tn(st.stiff.red || 1)]);
    inRows.push([L('Head condition', 'Condición de cabeza'), '', tx(head === 'free' ? L('Free head', 'Cabeza libre') : L('Fixed head', 'Cabeza fija'))]);
    inRows.push([L('Embedded length', 'Longitud embebida'), '$L$', QU('len', res.pile.L)]);
    inRows.push([L('Load height above ground', 'Altura de la carga sobre el terreno'), '$e$', QU('len', st.pile.e)]);
    inRows.push([L('Pile width / diameter', 'Ancho / diámetro del pilote'), '$b$', QU('len', res.pile.b)]);
    inRows.push([L('Section', 'Sección'), '', tx({ pipe: L('Steel pipe (AISC 360-22)', 'Tubería de acero (AISC 360-22)'), rc: L('Circular reinforced-concrete pile (ACI 318-19)', 'Pilote circular de concreto reforzado (ACI 318-19)'), rcsq: L('Square reinforced-concrete pile (ACI 318-19)', 'Pilote cuadrado de concreto reforzado (ACI 318-19)'), custom: L('User-defined', 'Definida por el usuario') }[res.section.kind])]);
    if (st.sec.kind === 'pipe') { inRows.push(['$D,\\ t$', '', QU('sl', st.sec.D) + ',\\ ' + QU('sl', st.sec.t)]); inRows.push(['$F_y$', '', QU('str', st.sec.Fy)]); }
    if (st.sec.kind === 'rcsq') { inRows.push(['$B$', '', QU('sl', st.sec.Bsq)]); inRows.push([L('Cover, ties', 'Recubrimiento, estribos'), '', QU('sl', st.sec.cover) + ',\\ ' + QU('sl', st.sec.dSpiral)]); inRows.push([L('Longitudinal bars', 'Barras longitudinales'), '', Math.max(4, Math.round(st.sec.nBars / 4) * 4) + T`\times\ d_b=` + QU('sl', st.sec.dBar)]); inRows.push(["$f'_c,\\ f_y$", '', QU('str', st.sec.fc) + ',\\ ' + QU('str', st.sec.fy)]); }
    if (st.sec.kind === 'rc') { inRows.push(['$D$', '', QU('sl', st.sec.Drc)]); inRows.push([L('Cover, spiral', 'Recubrimiento, espiral'), '', QU('sl', st.sec.cover) + ',\\ ' + QU('sl', st.sec.dSpiral)]); inRows.push([L('Longitudinal bars', 'Barras longitudinales'), '', Math.round(st.sec.nBars) + T`\times\ d_b=` + QU('sl', st.sec.dBar)]); inRows.push(["$f'_c,\\ f_y$", '', QU('str', st.sec.fc) + ',\\ ' + QU('str', st.sec.fy)]); }
    if (st.sec.kind !== 'custom') inRows.push([L('Axial load in shaft', 'Carga axial en el fuste'), '$P_r$', QU('f', st.sec.Paxial || 0)]);
    if (st.sec.kind === 'custom') { inRows.push([L('Yield moment', 'Momento de fluencia'), '$M_y$', QU('m', st.sec.My)]); inRows.push([L('Flexural rigidity', 'Rigidez a flexión'), '$EI$', QU('ei', st.sec.EI)]); }
    if (d.Pa > 0) inRows.push([L('Service (ASD) shear and moment', 'Cortante y momento de servicio (ASD)'), '$P_a,\\ M_a$', QU('f', d.Pa) + ',\\ ' + (head === 'free' ? QU('m', d.Ma || 0) : '–')]);
    if (d.Pu > 0) inRows.push([L('Factored (LRFD) shear and moment', 'Cortante y momento mayorados (LRFD)'), '$P_u,\\ M_u$', QU('f', d.Pu) + ',\\ ' + (head === 'free' ? QU('m', d.Mu || 0) : '–')]);
    inRows.push([L('Factors', 'Factores'), '', '\\mathrm{FS} = ' + tn(d.FS) + ',\\ \\phi_R = ' + tn(d.phiR) + ',\\ \\Omega_b = ' + tn(d.Omega) + ',\\ \\phi_b = ' + tn(d.phiB)]);
    if (d.yAllow && (!st.opt || st.opt.py !== 'off')) inRows.push([L('Allowable head deflection', 'Deflexión admisible en cabeza'), '$y_{allow}$', QU('sl', d.yAllow)]);
    table([L('Parameter', 'Parámetro'), L('Symbol', 'Símbolo'), L('Value', 'Valor')], inRows.map(function (r) { return [r[0], r[1], r[2] ? '$' + r[2] + '$' : '']; }), { left: true });

    /* 4. load model */
    S(L('Load model: shear with concomitant moment', 'Modelo de carga: cortante con momento concomitante'));
    P(L('The structural analysis provides the governing lateral shear $V$ at the pile head together with its concomitant moment $M$. Broms treats a head moment as an additional load eccentricity: for proportional loading the pair $(V, M)$ is statically equivalent to the shear $V$ acting at the height',
      'El análisis estructural entrega el cortante lateral gobernante $V$ en la cabeza del pilote junto con su momento concomitante $M$. Broms trata un momento en la cabeza como una excentricidad adicional de la carga: para carga proporcional el par $(V, M)$ es estáticamente equivalente al cortante $V$ aplicado a la altura'));
    eq(T`e_{eq}=e+\frac{M}{V}`);
    P(L('This is conservative with respect to a constant applied moment, because $e_{eq}$ grows with $V$ as the load is increased to failure. For a fixed head the Broms capacity formulas do not depend on the eccentricity or on a head moment (the head is restrained), so $e_{eq}=e$; the moment enters only through the elastic analysis.',
      'Esto es conservador respecto de un momento aplicado constante, porque $e_{eq}$ crece con $V$ al aumentar la carga hasta la falla. En cabeza fija las fórmulas de capacidad de Broms no dependen de la excentricidad ni del momento en la cabeza (la cabeza está restringida), por lo que $e_{eq}=e$; el momento solo interviene en el análisis elástico.'));
    var cases = [];
    if (d.Pa > 0) cases.push({ key: 'A', r: X.resA, P: d.Pa, M: d.Ma || 0, label: 'ASD' });
    if (d.Pu > 0) cases.push({ key: 'U', r: X.resU, P: d.Pu, M: d.Mu || 0, label: 'LRFD' });
    if (!cases.length) cases.push({ key: 'A', r: X.resA, P: 0, M: 0, label: L('Reference (no design load)', 'Referencia (sin carga de diseño)') });
    var lr = cases.map(function (c) {
      var e2 = c.r.pile.e;
      return [c.label, QU('f', c.P), head === 'free' ? QU('m', c.M) : '–', head === 'free' && c.P > 0 ? T`${QU('len', st.pile.e)}+\dfrac{${QU('m', c.M)}}{${QU('f', c.P)}}=${QU('len', e2)}` : QU('len', e2)];
    });
    table([L('Case', 'Caso'), '$V$', '$M$', '$e_{eq}$'], lr.map(function (r) { return [r[0], '$' + r[1] + '$', '$' + r[2] + '$', '$' + r[3] + '$']; }));

    /* 5. section */
    S(L('Pile section strength', 'Resistencia de la sección del pilote'));
    sectionBlock();
    P(L('The moment used as the Broms yield moment is $M_y=' + QU('m', res.section.MyEff) + '$.', 'El momento usado como momento de fluencia de Broms es $M_y=' + QU('m', res.section.MyEff) + '$.'));

    /* 6. ultimate capacity */
    S(L('Ultimate lateral capacity (Broms)', 'Capacidad lateral última (Broms)'));
    if (cases.length === 2 && Math.abs(cases[0].r.pile.e - cases[1].r.pile.e) < 1e-9) { cases = [{ key: 'A', r: X.resA, P: d.Pa, M: d.Ma || 0, label: 'ASD / LRFD' }]; P(L('Both load cases share the same equivalent eccentricity; the ultimate capacity is identical and is derived once.', 'Ambos casos de carga comparten la misma excentricidad equivalente; la capacidad última es idéntica y se deriva una sola vez.')); }
    cases.forEach(function (c) {
      S2(L('Case ', 'Caso ') + c.label + (cases.length > 1 || c.P > 0 ? ' — $e_{eq}=' + QU('len', c.r.pile.e) + '$' : ''));
      bromsCase(c);
    });
    figure(['ch_schem', 'ch_dp', 'ch_dv', 'ch_dm'], L('Figure 1. Failure mechanism and diagrams of soil reaction p, shear V and moment M at P = Pult (governing load case).', 'Figura 1. Mecanismo de falla y diagramas de reacción del suelo p, cortante V y momento M para P = Pult (caso de carga gobernante).'));
    figure(['ch_len'], L('Figure 2. Ultimate load versus embedded length for free and fixed head; the marker is the current design.', 'Figura 2. Carga última versus longitud embebida para cabeza libre y fija; el marcador es el diseño actual.'));

    /* 7. checks */
    S(L('Design checks', 'Verificaciones de diseño'));
    checksBlock();

    var svcOn = !st.opt || st.opt.py !== 'off';
    if (svcOn) {
    /* 8. service */
    S(L('Service response (elastic analysis)', 'Respuesta en servicio (análisis elástico)'));
    serviceBlock();
    figure(['ch_sy', 'ch_sm', 'ch_sv'], L('Figure 3. Service response under the allowable load: deflection y, bending moment M and shear V versus depth.', 'Figura 3. Respuesta en servicio bajo la carga admisible: deflexión y, momento M y cortante V versus profundidad.'));
    figure(['ch_ld'], L('Figure 4. Head load–deflection relation (linear elastic).', 'Figura 4. Relación carga–deflexión en la cabeza (lineal elástica).'));

    /* 9. nonlinear p-y */
    S(L('Nonlinear p–y analysis (Matlock / Reese–API)', 'Análisis p–y no lineal (Matlock / Reese–API)'));
    pyBlock();

    }

    /* 10. verification */
    S(L('Verification of the calculation engine', 'Verificación del motor de cálculo'));
    P(L('The implementation is checked against the worked example of Broms (1965) (SI units: $b=0.305$ m, $e=0.61$ m, $M_y=430$ kN·m, $c_u=47.9$ kPa; $\\gamma\'=8.64$ kN/m³, $\\phi\'=34^{\\circ}$) and against 216 parity cases between the Python reference and the JavaScript engine.',
      'La implementación se verifica con el ejemplo resuelto de Broms (1965) (unidades SI: $b=0.305$ m, $e=0.61$ m, $M_y=430$ kN·m, $c_u=47.9$ kPa; $\\gamma\'=8.64$ kN/m³, $\\phi\'=34^{\\circ}$) y con 216 casos de paridad entre la referencia en Python y el motor en JavaScript.'));
    table([L('Item', 'Ítem'), L('Article', 'Artículo'), L('Program', 'Programa'), L('Diff.', 'Dif.')],
      X.verifyRows().map(function (r) { var dd = (r[2] - r[1]) / r[1] * 100; return { cls: Math.abs(dd) <= 1 ? 'ok' : 'ng', cells: [r[0], tn(r[1], 4), tn(r[2], 4), (dd >= 0 ? '+' : '') + dd.toFixed(2) + '\\ \\%'] }; }).map(function (r) { return { cls: r.cls, cells: [r.cells[0], '$' + r.cells[1] + '$', '$' + r.cells[2] + '$', '$' + r.cells[3] + '$'] }; }), { left: false });

    /* 11. limitations */
    S(L('Limitations and engineering judgment', 'Limitaciones y criterio de ingeniería'));
    bullets([
      L('Broms is a preliminary-design method. Final designs of laterally loaded foundations must be verified with p–y analysis (e.g. LPILE) as required by FHWA GEC-10 and AASHTO LRFD 10.7.', 'Broms es un método de diseño preliminar. El diseño final de cimentaciones cargadas lateralmente debe verificarse con análisis p–y (p. ej., LPILE) según FHWA GEC-10 y AASHTO LRFD 10.7.'),
      L('Homogeneous, single-layer soil. Layered profiles, groundwater changes, scour, slopes and soil–structure interaction of pile groups (p-multipliers) are not covered.', 'Suelo homogéneo de una sola capa. No cubre estratos, variación del nivel freático, socavación, taludes ni la interacción en grupos de pilotes (multiplicadores p).'),
      L('The factors FS, $\\phi_R$, $\\Omega_b$ and $\\phi_b$ are editable defaults for illustration; the engineer of record must select them according to the governing code, the quality of the subsurface data and the consequence of failure.', 'Los factores FS, $\\phi_R$, $\\Omega_b$ y $\\phi_b$ son valores editables ilustrativos; el ingeniero responsable debe seleccionarlos según la norma aplicable, la calidad de la información geotécnica y la consecuencia de la falla.'),
      L('The p–y section assumes constant $EI$ (no cracking or plastic hinge), homogeneous soil and the Matlock soft-clay and Reese/API sand curves only; stiff-clay curves, layering and group effects require dedicated software (e.g. LPILE).', 'La sección p–y supone $EI$ constante (sin fisuración ni rótula plástica), suelo homogéneo y solo las curvas de Matlock (arcilla blanda) y Reese/API (arena); las curvas de arcilla rígida, los estratos y el efecto de grupo requieren software dedicado (p. ej. LPILE).'),
      L('Service deflections assume linear soil response and the stiffness entered ($k_h$, $n_h$) reduced by the factor $\\eta$; sustained and cyclic loading typically require $\\eta<1$.', 'Las deflexiones en servicio suponen respuesta lineal del suelo con la rigidez ingresada ($k_h$, $n_h$) reducida por el factor $\\eta$; las cargas sostenidas y cíclicas normalmente exigen $\\eta<1$.'),
      L('The shaft is assumed laterally braced by the soil; second-order ($P$–$\\Delta$) effects and axial buckling of the free length above grade are not evaluated.', 'Se supone el fuste soportado lateralmente por el suelo; no se evalúan efectos de segundo orden ($P$–$\\Delta$) ni el pandeo axial del tramo libre sobre el terreno.')
    ]);
    P(t('disclaimer'), 'disclaimer');

    /* 12. references */
    S(L('References', 'Referencias'));
    var ul = X.h('ul', { class: 'refs' });
    ['ref1', 'ref2', 'ref3', 'ref4', 'ref5'].forEach(function (k) { ul.appendChild(X.h('li', { text: t(k) })); });
    [
      'Broms, B. B. (1964a). Lateral resistance of piles in cohesive soils. J. Soil Mech. Found. Div., ASCE, 90(SM2), 27–63.',
      'Broms, B. B. (1964b). Lateral resistance of piles in cohesionless soils. J. Soil Mech. Found. Div., ASCE, 90(SM3), 123–156.',
      'Broms, B. B. (1965). Design of laterally loaded piles. J. Soil Mech. Found. Div., ASCE, 91(SM3), 77–99.',
      'Matlock, H. (1970). Correlations for design of laterally loaded piles in soft clay. Proc. 2nd Offshore Technology Conf., Houston, OTC 1204.',
      'Reese, L. C., Cox, W. R., and Koop, F. D. (1974). Analysis of laterally loaded piles in sand. Proc. 6th Offshore Technology Conf., Houston, OTC 2080.',
      'O\'Neill, M. W., and Murchison, J. M. (1983). An evaluation of p–y relationships in sands. Univ. of Houston, Report GT-DF02-83.',
      'API RP 2GEO (2011). Geotechnical and Foundation Design Considerations. American Petroleum Institute.',
      'Matlock, H., and Reese, L. C. (1960). Generalized solutions for laterally loaded piles. J. Soil Mech. Found. Div., ASCE, 86(SM5), 63–91.',
      'Hetényi, M. (1946). Beams on Elastic Foundation. University of Michigan Press.',
      'Reese, L. C., and Van Impe, W. F. (2001). Single Piles and Pile Groups under Lateral Loading. Balkema.',
      'Terzaghi, K. (1955). Evaluation of coefficients of subgrade reaction. Géotechnique, 5(4), 297–326.',
      'Vesic, A. B. (1961). Beams on elastic subgrade and the Winkler hypothesis. Proc. 5th Int. Conf. Soil Mech. Found. Eng., Paris, 845–850.'
    ].forEach(function (s) { ul.appendChild(X.h('li', { text: s })); });
    wrap.appendChild(ul);
    mount();
  }

  root.ILPReport = { render: render };
})(typeof self !== 'undefined' ? self : this);
