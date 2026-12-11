/* AstroDesk: одна сторінка. Форма «Швидка карта» → натальна карта зліва, пояснення всіх аспектів справа. Залежить від astro.js, data.js, interp.js, cities.js. */
(function () {
'use strict';
const A = window.Astro, D = window.AstroData, I = window.Interp;
const $ = (s, el) => (el || document).querySelector(s), $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const V = D.V, pad = (n, l) => String(n).padStart(l || 2, '0');
const SG = i => D.SIGN_GLYPH[i];
function fmtLon(l, sign) {
  l = A.norm360(l); const s = Math.floor(l / 30), d = l - s * 30; let dd = Math.floor(d), mm = Math.round((d - dd) * 60); if (mm === 60) { dd++; mm = 0; }
  return `${dd}°${pad(mm)}′` + (sign === false ? '' : ` <span class="g">${SG(s % 12)}</span>`);
}
function fmtLonText(l) { l = A.norm360(l); const s = Math.floor(l / 30), d = l - s * 30; let dd = Math.floor(d), mm = Math.round((d - dd) * 60); if (mm === 60) { dd++; mm = 0; } return `${dd}°${pad(mm)}′ ${D.SIGN_NAMES[s % 12]}`; }
const MAJ = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'];
const gl = id => `<span class="g">${(D.PLANETS[id] || [0, '?'])[1]}${MAJ.includes(id) ? V : ''}</span>`;
const pname = id => (D.PLANETS[id] || [id])[0];
const fmtOrb = o => { let d = Math.floor(o), m = Math.round((o - d) * 60); if (m === 60) { d++; m = 0; } return `${d}°${pad(m)}′`; };

/* ---------------- колесо (з AstroDesk) ---------------- */
function spread(lons, gap) {
  const n = lons.length; if (!n) return [];
  const idx = lons.map((l, i) => i).sort((a, b) => lons[a] - lons[b]); const d = idx.map(i => lons[i]);
  for (let it = 0; it < 80; it++) {
    let moved = false;
    for (let k = 0; k < n; k++) {
      const a = d[k], b = d[(k + 1) % n] + (k === n - 1 ? 360 : 0), diff = b - a;
      if (n > 1 && diff < gap) { const m = (gap - diff) / 2 + 0.001; d[k] -= m; d[(k + 1) % n] += m; moved = true; }
    }
    if (!moved) break;
  }
  const out = new Array(n); idx.forEach((i, k) => out[i] = A.norm360(d[k])); return out;
}
function arcPath(r1, r2, a1, a2, P) { // від долготи a1 до a2 (проти годинникової)
  const p1 = P(a1, r2), p2 = P(a2, r2), p3 = P(a2, r1), p4 = P(a1, r1);
  return `M${p1} A${r2} ${r2} 0 0 0 ${p2} L${p3} A${r1} ${r1} 0 0 1 ${p4}Z`;
}
function wheel(ch, o) {
  o = o || {}; const outer = o.outer, C = 300, noH = !!ch.unk && !o.keepHouses;
  const rot = noH ? 0 : ch.asc;
  const P = (lon, r) => { const t = (180 + (lon - rot)) * Math.PI / 180; return (C + r * Math.cos(t)).toFixed(1) + ' ' + (C - r * Math.sin(t)).toFixed(1); };
  const PX = (lon, r) => { const t = (180 + (lon - rot)) * Math.PI / 180; return [C + r * Math.cos(t), C - r * Math.sin(t)]; };
  const R0 = 292, R1 = outer ? 264 : 258, Rb = 214, rAsp = outer ? 128 : 150, rPo = outer ? 240 : 224, rPi = outer ? 190 : 224, rDeg = 190;
  const els = ['var(--fire)', 'var(--earth)', 'var(--air)', 'var(--water)'];
  let s = `<svg class="wheel" viewBox="0 0 600 600" role="img" aria-label="Колесо карти"><g font-family="var(--sans)">`;
  s += `<circle cx="${C}" cy="${C}" r="${R0}" fill="var(--surface)" stroke="var(--line)"/>`;
  for (let i = 0; i < 12; i++) {
    s += `<path d="${arcPath(R1, R0, i * 30, (i + 1) * 30, P)}" fill="${els[i % 4]}" fill-opacity=".15" stroke="var(--line)" stroke-width="1"/>`;
    const [x, y] = PX(i * 30 + 15, (R0 + R1) / 2);
    s += `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-size="${outer ? 22 : 25}" fill="${els[i % 4]}" class="g">${SG(i)}</text>`;
  }
  for (let d = 0; d < 360; d += 5) { const L = d % 30 === 0 ? 0 : d % 10 === 0 ? 8 : 4; s += `<line x1="${P(d, R1).split(' ')[0]}" y1="${P(d, R1).split(' ')[1]}" x2="${P(d, R1 - L).split(' ')[0]}" y2="${P(d, R1 - L).split(' ')[1]}" stroke="var(--muted)" stroke-width="${d % 30 === 0 ? 1.4 : .8}" opacity=".7"/>`; }
  s += `<circle cx="${C}" cy="${C}" r="${R1}" fill="none" stroke="var(--line)"/>`;
  const rIn = outer ? Rb : rAsp + 38;
  if (outer) s += `<circle cx="${C}" cy="${C}" r="${Rb}" fill="var(--surface2)" fill-opacity=".5" stroke="var(--line)"/>`;
  s += `<circle cx="${C}" cy="${C}" r="${rAsp}" fill="var(--surface)" stroke="var(--line)"/>`;
  // будинки
  if (!noH) {
    for (let i = 1; i <= 12; i++) {
      const c = ch.cusps[i], ax = i === 1 || i === 7 || i === 4 || i === 10; const [x1, y1] = PX(c, rAsp), [x2, y2] = PX(c, R1);
      s += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${ax ? 'var(--brass)' : 'var(--muted)'}" stroke-width="${ax ? 2.2 : .9}" ${ax ? '' : 'stroke-dasharray="3 3"'} opacity="${ax ? 1 : .65}"/>`;
      const nx = ch.cusps[i % 12 + 1]; const mid = c + A.norm360(nx - c) / 2; const [tx, ty] = PX(mid, rAsp + (outer ? 11 : 13));
      s += `<text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-size="12" fill="var(--muted)">${i}</text>`;
    }
    const labs = [['ASC', ch.asc], ['MC', ch.mc]];
    labs.forEach(([t, l]) => { const [x, y] = PX(l, R0 + 0); });
  }
  // аспекти
  const asps = o.aspects || [];
  for (const a of asps) {
    const A1 = o.aLookup ? o.aLookup(a, 0) : A.getBody(ch, a.a), B1 = o.aLookup ? o.aLookup(a, 1) : A.getBody(ch, a.b); if (!A1 || !B1) continue;
    const [x1, y1] = PX(A1.lon, rAsp), [x2, y2] = PX(B1.lon, rAsp); const info = A.ASPECTS.find(x => x.id === a.asp);
    const col = info.kind === 'hard' ? 'var(--bad)' : info.kind === 'soft' ? 'var(--water)' : info.kind === 'neutral' ? 'var(--brass)' : 'var(--muted)';
    const w = (info.major ? 1.8 : 1) * (1 - Math.min(a.orb / (info.orb || 6), 1) * .6);
    s += `<line data-k="${a.a}|${a.b}|${a.asp}" x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${col}" stroke-width="${w.toFixed(2)}" opacity=".85" ${info.major ? '' : 'stroke-dasharray="4 3"'}/>`;
  }
  // планети
  const ring = (list, rP, rD, withDeg, tag) => {
    const dl = spread(list.map(b => b.lon), outer ? 9 : 8.2);
    list.forEach((b, i) => {
      const [tx, ty] = PX(b.lon, tag === 'o' ? R1 : Rb), [tx2, ty2] = PX(b.lon, tag === 'o' ? R1 - 6 : Rb - 6);
      const [x, y] = PX(dl[i], rP);
      const col = b.id === 'sun' ? 'var(--brass)' : b.id === 'moon' ? 'var(--muted)' : 'var(--fg)';
      s += `<g data-pl="${tag}:${b.id}" style="cursor:pointer"><line x1="${tx.toFixed(1)}" y1="${ty.toFixed(1)}" x2="${PX(dl[i], rP + (tag === 'o' ? 14 : 15))[0].toFixed(1)}" y2="${PX(dl[i], rP + (tag === 'o' ? 14 : 15))[1].toFixed(1)}" stroke="var(--muted)" stroke-width=".7" opacity=".6"/>`;
      s += `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-size="${outer ? 22 : 24}" fill="${tag === 'o' ? 'var(--accent)' : col}" class="g">${(D.PLANETS[b.id] || [0, '?'])[1]}${V}</text>`;
      if (b.retro) { const [rx, ry] = PX(dl[i], rP - 17); s += `<text x="${rx.toFixed(1)}" y="${ry.toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-size="10" fill="var(--bad)" font-weight="700">R</text>`; }
      if (withDeg) { const [dx, dy] = PX(dl[i], rD); const dd = Math.floor(A.norm360(b.lon) % 30); s += `<text x="${dx.toFixed(1)}" y="${dy.toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-size="11.5" fill="var(--muted)">${dd}°</text>`; }
      s += `<rect x="${(x - 14).toFixed(1)}" y="${(y - 14).toFixed(1)}" width="28" height="28" fill="transparent"/></g>`;
    });
  };
  const nat = ch.bodies.filter(b => b.id !== 'snode' && !(o.hide || []).includes(b.id));
  const extras = (o.points || []).map(id => A.getBody(ch, id)).filter(Boolean);
  ring(nat.concat(extras), outer ? rPi : rPo, rDeg, !outer, 'n');
  if (outer) ring(outer.bodies.filter(b => b.id !== 'snode' && !(o.hideOuter || []).includes(b.id)), rPo, 0, false, 'o');
  if (!noH) {
    [['As', ch.asc], ['Mc', ch.mc]].forEach(([t, l]) => { const [x, y] = PX(l, R0 + 0); });
    const [ax, ay] = PX(ch.asc, R0 - 3); const [mx, my] = PX(ch.mc, R0 - 3);
  }
  s += `</g></svg>`;
  return s;
}
const SWE_REF = [['sun', 8, 18, 2, 39, 30, 'Сонце'], ['moon', 8, 29, 49, 17, 45, 'Місяць'], ['mercury', 8, 5, 43, 10, 30, 'Меркурій'], ['venus', 7, 4, 0, 22, 30, 'Венера'], ['mars', 5, 5, 3, 21, 30, 'Марс'], ['jupiter', 4, 27, 0, 38, 30, 'Юпітер'], ['saturn', 0, 7, 55, 54, 30, 'Сатурн'], ['uranus', 2, 3, 5, 19, 45, 'Уран'], ['neptune', 0, 1, 36, 55, 60, 'Нептун'], ['pluto', 10, 3, 45, 41, 60, 'Плутон'], ['node', 10, 22, 35, 32, 60, 'Вузол (істинний)']];
const EIN_REF = [['sun', 11, 23, 30, 'Сонце'], ['moon', 8, 14, 32, 'Місяць'], ['mercury', 0, 3, 9, 'Меркурій'], ['venus', 0, 16, 59, 'Венера'], ['mars', 9, 26, 55, 'Марс'], ['jupiter', 10, 27, 29, 'Юпітер'], ['saturn', 0, 4, 11, 'Сатурн'], ['uranus', 5, 1, 17, 'Уран'], ['neptune', 1, 7, 52, 'Нептун'], ['pluto', 1, 24, 44, 'Плутон'], ['node', 10, 2, 44, 'Вузол'], ['asc', 3, 11, 38, 'ASC (Плацідус)'], ['mc', 11, 12, 50, 'MC'], ['fortune', 0, 2, 40, 'Частина Фортуни']];
function runSelfTest() {
  const rows = [];
  const add = (grp, name, refS, mineS, diffS, ok) => rows.push({ grp, name, refS, mineS, diffS, ok });
  const jd = A.julday(2026, 12, 10, 2 + 47 / 60);
  for (const r of SWE_REF) { const ref = r[1] * 30 + r[2] + r[3] / 60 + r[4] / 3600, mine = A.bodyPos(r[0], jd).lon, d = A.norm180(mine - ref) * 3600; add('Swiss Ephemeris, 10.12.2026 02:47 UT (astro.com, секунди дуги)', r[6], `${r[2]}°${pad(r[3])}′${pad(r[4])}″`, fmtLonText(mine).replace(/ .*/, '') + '″'.replace('″', ''), `${d >= 0 ? '+' : ''}${d.toFixed(0)}″`, Math.abs(d) <= r[5]); }
  const lat = 48 + 24 / 60, lon = 9 + 59.8 / 60, t = A.localToJD('1879-03-14', '11:30', 'UTC', lon / 15), ch = A.castChart({ jd: t.jd, lat, lon, hsys: 'P' });
  for (const r of EIN_REF) { const ref = r[1] * 30 + r[2] + r[3] / 60 + 0.5 / 60, mine = A.getBody(ch, r[0]).lon, d = A.norm180(mine - ref) * 60; add('Карта Ейнштейна, 14.03.1879 11:30 LMT Ульм (Astrotheme, Плацідус)', r[4], `${r[2]}°${pad(r[3])}′`, fmtLonText(mine).split(' ')[0], `${d >= 0 ? '+' : ''}${d.toFixed(1)}′`, Math.abs(d) <= 1.5); }
  const gm = A.gmst(A.julday(1987, 4, 10, 0)) / 15 * 3600, gm2 = A.gmst(A.julday(1987, 4, 10, 19 + 21 / 60)) / 15 * 3600;
  add('Meeus «Astronomical Algorithms»', 'Зоряний час 10.04.1987 0h UT (пр. 12.a)', '13h10m46.3668s', `${Math.floor(gm / 3600)}h${pad(Math.floor(gm % 3600 / 60))}m${(gm % 60).toFixed(4)}s`, `${(gm - (13 * 3600 + 10 * 60 + 46.3668)).toFixed(4)} с`, Math.abs(gm - (13 * 3600 + 10 * 60 + 46.3668)) < 0.01);
  add('Meeus «Astronomical Algorithms»', 'Зоряний час 10.04.1987 19:21 UT (пр. 12.b)', '8h34m57.0896s', `${Math.floor(gm2 / 3600)}h${pad(Math.floor(gm2 % 3600 / 60))}m${(gm2 % 60).toFixed(4)}s`, `${(gm2 - (8 * 3600 + 34 * 60 + 57.0896)).toFixed(4)} с`, Math.abs(gm2 - (8 * 3600 + 34 * 60 + 57.0896)) < 0.01);
  const mT = (A.julday(1992, 4, 12, 0) - 2451545) / 36525, mo = A.moonTrue(mT);
  add('Meeus «Astronomical Algorithms»', 'Місяць 12.04.1992 0h TD: довгота (пр. 47.a)', '133.162655°', mo.lon.toFixed(6) + '°', `${((mo.lon - 133.162655) * 3600).toFixed(2)}″`, Math.abs(mo.lon - 133.162655) < 2e-5);
  add('Meeus «Astronomical Algorithms»', 'Місяць: відстань, км', '368409.7', mo.dist.toFixed(1), `${(mo.dist - 368409.7).toFixed(1)}`, Math.abs(mo.dist - 368409.7) < 0.5);
  return rows;
}
function renderSelfTest() {
  const rows = runSelfTest(); let grp = '', h = '', pass = 0;
  for (const r of rows) { if (r.grp !== grp) { grp = r.grp; h += `<tr><td colspan="4" style="background:var(--surface2);font-weight:600;white-space:normal;font-size:12px">${esc(grp)}</td></tr>`; } if (r.ok) pass++; h += `<tr><td style="white-space:normal;min-width:120px">${esc(r.name)}</td><td>${esc(r.refS)}</td><td>${esc(r.diffS)}</td><td class="${r.ok ? '' : 'hard'}">${r.ok ? '✓' : '✗'}</td></tr>`; }
  return { html: `<div class="chips" style="margin-bottom:8px"><span class="chip ${pass === rows.length ? 'good' : 'bad'}">${pass} з ${rows.length} пройдено</span></div><div class="scrollx"><table class="t"><thead><tr><th>Величина</th><th>Еталон</th><th>Різниця</th><th></th></tr></thead><tbody>${h}</tbody></table></div>`, pass, total: rows.length };
}
const SIGN_ALIAS = [['овен', 'aries', 'ari', 'ar', '♈'], ['телець', 'телец', 'taurus', 'tau', 'ta', '♉'], ['близнюки', 'близнецы', 'gemini', 'gem', 'ge', '♊'], ['рак', 'cancer', 'can', 'cn', '♋'], ['лев', 'leo', 'le', '♌'], ['діва', 'дева', 'virgo', 'vir', 'vi', '♍'], ['терези', 'весы', 'libra', 'lib', 'li', '♎'], ['скорпіон', 'скорпион', 'scorpio', 'sco', 'sc', '♏'], ['стрілець', 'стрелец', 'sagittarius', 'sag', 'sg', '♐'], ['козоріг', 'козерог', 'capricorn', 'cap', 'cp', '♑'], ['водолій', 'водолей', 'aquarius', 'aqu', 'aq', '♒'], ['риби', 'рыбы', 'pisces', 'pis', 'pi', '♓']];
const BODY_ALIAS = { sun: ['сонце', 'солнце', 'sun', '☉'], moon: ['місяць', 'луна', 'moon', '☽'], mercury: ['меркурій', 'меркурий', 'mercury', 'merc'], venus: ['венера', 'venus'], mars: ['марс', 'mars'], jupiter: ['юпітер', 'юпитер', 'jupiter'], saturn: ['сатурн', 'saturn'], uranus: ['уран', 'uranus'], neptune: ['нептун', 'neptune'], pluto: ['плутон', 'pluto'], node: ['вузол', 'узел', 'node', 'rahu', 'раху'], lilith: ['лілит', 'лилит', 'lilith'], asc: ['асцендент', 'ascendant', 'asc'], mc: ['середина неба', 'midheaven', 'mc', 'мс'] };
const wordRe = a => new RegExp('(?<![\\p{L}])' + a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}])', 'iu');
function parseZet(text) {
  const out = [];
  for (let line of text.split(/\n/)) {
    const raw = line.trim(); if (!raw) continue; let l = raw.toLowerCase(); let key = null;
    if (/(півден|южн|south|кету|ketu)/.test(l)) continue;
    const hm = l.match(/(?:будинок|дім|дом|house|cusp|куспід)\s*(\d{1,2})/); if (hm) { key = 'h' + hm[1]; l = l.replace(hm[0], ' '); }
    if (!key) for (const [id, al] of Object.entries(BODY_ALIAS)) { const a = al.find(x => (x.length === 1 ? l.includes(x) : wordRe(x).test(l))); if (a) { key = id; l = a.length === 1 ? l.replace(a, ' ') : l.replace(wordRe(a), ' '); break; } }
    if (!key) continue; let sg = -1;
    for (let i = 0; i < 12 && sg < 0; i++) for (const a of SIGN_ALIAS[i]) { if (a.length === 1 ? l.includes(a) : wordRe(a).test(l)) { sg = i; l = a.length === 1 ? l.replace(a, ' ') : l.replace(wordRe(a), ' '); break; } }
    const nums = (l.match(/\d+(?:[.,]\d+)?/g) || []).map(x => parseFloat(x.replace(',', '.'))); if (!nums.length) continue;
    const deg = nums[0] + (nums[1] || 0) / 60 + (nums[2] || 0) / 3600; let lon;
    if (sg >= 0) lon = sg * 30 + deg; else if (nums[0] >= 30 || /\d{3}/.test(raw)) lon = deg; else continue;
    out.push({ key, lon: A.norm360(lon), raw });
  }
  return out;
}

/* ---------------- база міст і підказки ---------------- */
const NORM = s => String(s).toLowerCase().replace(/ё/g, 'е').replace(/ґ/g, 'г').replace(/[іїы]/g, 'и').replace(/є/g, 'е').replace(/э/g, 'е').replace(/[’'ʼ`ьъ.()]/g, '').replace(/[-–—]/g, ' ').replace(/\s+/g, ' ').trim();
const CITIES = (window.CITIES_DB || []).map((r, i) => ({ i, name: r[0], alts: r[1], lat: r[2], lon: r[3], tz: r[4], reg: r[5], keys: [NORM(r[0])].concat(r[1].map(NORM)) }));
function searchCities(q, max) {
  q = NORM(q); if (q.length < 1) return [];
  const out = [];
  for (const c of CITIES) {
    let best = 99, via = null;
    c.keys.forEach((k, ki) => {
      let sc = k === q ? 0 : k.startsWith(q) ? 1 : (' ' + k).includes(' ' + q) ? 2 : k.includes(q) ? 3 : 99;
      if (ki > 0 && sc < 99) sc += .5; if (sc < best) { best = sc; via = ki > 0 ? c.alts[ki - 1] : null; }
    });
    if (best < 99) out.push({ c, sc: best, via });
  }
  out.sort((a, b) => a.sc - b.sc || a.c.i - b.c.i);
  return out.slice(0, max || 10);
}

/* ---------------- стан ---------------- */
const KEY = 'astrodesk.single.v1';
function lsGet() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
function lsSet(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} }
let city = null, current = null;

/* ---------------- побудова карти ---------------- */
function parseCoord(s) {
  if (s == null) return NaN; s = String(s).trim().replace(',', '.'); if (!s) return NaN;
  if (/^-?\d+(\.\d+)?$/.test(s)) return parseFloat(s);
  const m = s.match(/(\d+)[°\s:]+(\d+)?['′\s:]*(\d+(?:\.\d+)?)?["″]?\s*([NSEWnsewпсвз]|пн|пд|сх|зх)?/i);
  if (!m) return NaN; let v = +m[1] + (+m[2] || 0) / 60 + (+m[3] || 0) / 3600; const h = (m[4] || '').toLowerCase();
  if (/^(s|w|пд|з)/.test(h)) v = -v; if (/^-/.test(s)) v = -v; return v;
}
function readForm() {
  const f = { name: $('#f-name').value.trim(), date: $('#f-date').value, time: $('#f-time').value, unk: $('#f-unk').checked, place: $('#f-city').value.trim(),
    hsys: $('#f-hsys').value, node: $('#f-node').value, minor: $('#f-minor').checked, orb: parseFloat($('#f-orb').value) || 1,
    manual: $('#f-man').checked, mlat: $('#f-lat').value, mlon: $('#f-lon').value, mtz: $('#f-tz').value.trim(), moff: $('#f-off').value.trim() };
  return f;
}
function showErr(m) { const e = $('#err'); e.textContent = m || ''; e.hidden = !m; }
function build(f) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date)) throw new Error('Вкажіть дату народження.');
  if (!f.unk && !/^\d{1,2}:\d{2}/.test(f.time)) throw new Error('Вкажіть час народження або позначте «час невідомий».');
  let lat, lon, tz, label, off = null;
  if (f.manual) {
    lat = parseCoord(f.mlat); lon = parseCoord(f.mlon); tz = f.mtz || 'Europe/Kyiv'; label = f.place || 'Вручну';
    if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) throw new Error('Перевірте координати: широта від −90 до 90, довгота від −180 до 180.');
    if (f.moff !== '') { off = parseFloat(f.moff.replace(',', '.')); if (!isFinite(off)) throw new Error('Зсув від UTC має бути числом, наприклад 3 або −5.'); }
    try { new Intl.DateTimeFormat('en', { timeZone: tz }); } catch (e) { throw new Error('Невідомий часовий пояс «' + tz + '». Приклад: Europe/Kyiv, America/Toronto.'); }
  } else {
    if (!city || NORM(city.name) !== NORM(f.place.replace(/\s*\(.*\)\s*$/, '')) && !city.keys.includes(NORM(f.place))) {
      const hit = searchCities(f.place, 1)[0]; if (hit && hit.sc <= 1) pickCity(hit.c); else throw new Error(f.place ? 'Місто «' + f.place + '» не знайдено в списку. Оберіть із підказок або введіть координати вручну (розділ «Додатково»).' : 'Оберіть місто народження.');
    }
    lat = city.lat; lon = city.lon; tz = city.tz; label = city.name;
  }
  const t = A.localToJD(f.date, f.unk ? '12:00' : f.time, tz, off);
  const ch = A.castChart({ jd: t.jd, lat, lon, hsys: f.hsys, zodiac: 'trop', meanNode: f.node === 'mean' });
  ch.unk = f.unk; ch.tzNote = t.note; ch.offsetH = t.offsetH;
  const asp = A.chartAspects(ch, { minor: f.minor, scale: f.orb, angles: !f.unk });
  return { f, ch, asp, lat, lon, tz, label, jd: t.jd, off: t.offsetH, note: t.note };
}

/* ---------------- відображення результату ---------------- */
const ORDER = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'node', 'lilith', 'asc', 'mc'];
const KINDTAG = { hard: ['напружений', 'bad'], soft: ['гармонійний', 'good'], neutral: ['нейтральний', 'neu'], adjust: ['коригувальний', 'neu'], minor: ['слабкий', 'neu'] };
const signOf = lon => Math.floor(A.norm360(lon) / 30) % 12;
function bodyHouse(ch, id) { const b = A.getBody(ch, id); return b && !ch.unk && b.house ? b.house : null; }
const hkw = h => D.HOUSE_KW[h - 1].split(',')[0];

function leftHTML(R) {
  const { ch, f } = R; const unk = ch.unk;
  const rows = [];
  for (const id of ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'node', 'lilith']) {
    const b = A.getBody(ch, id); if (!b) continue; const dg = A.dignity(id, signOf(b.lon));
    rows.push(`<tr><td>${gl(id)} ${pname(id)}</td><td>${fmtLon(b.lon)}</td><td>${b.retro ? '<span class="bad">R</span>' : ''}</td><td>${unk ? '—' : b.house}</td><td class="muted">${dg ? ({ domicile: 'доміцилій', exaltation: 'екзальтація', detriment: 'вигнання', fall: 'падіння' })[dg] : ''}</td></tr>`);
  }
  if (!unk) for (const id of ['asc', 'mc', 'vertex', 'fortune']) { const b = A.getBody(ch, id); if (!b) continue; rows.push(`<tr><td>${(D.PLANETS[id] || [id, ''])[1].length < 3 ? gl(id) : ''} ${pname(id)}</td><td>${fmtLon(b.lon)}</td><td></td><td>${b.house || ''}</td><td></td></tr>`); }
  let hs = ''; if (!unk) { const cell = i => `<td><b>${i}</b><br>${fmtLon(ch.cusps[i])}</td>`; hs = `<div class="scrollx"><table class="t cusps"><tr>${[1, 2, 3, 4, 5, 6].map(cell).join('')}</tr><tr>${[7, 8, 9, 10, 11, 12].map(cell).join('')}</tr></table></div>`; }
  const ut = A.jdToLocal(R.jd, 'UTC', null), loc = A.jdToLocal(R.jd, R.tz, R.f.manual && R.off != null && f.moff !== '' ? R.off : null);
  const offS = (R.off >= 0 ? '+' : '−') + Math.abs(R.off);
  const chips = [`<span class="chip">${esc(A.HOUSE_SYSTEMS[f.hsys])}</span>`, `<span class="chip">${f.node === 'mean' ? 'середній' : 'істинний'} вузол</span>`];
  if (!unk) chips.push(`<span class="chip">ASC ${fmtLon(ch.asc)}</span>`, `<span class="chip">MC ${fmtLon(ch.mc)}</span>`);
  const warns = []; if (unk) warns.push('Час народження невідомий: взято 12:00 для положення планет. Будинки, Асцендент і MC не показано. Місяць може відхилятися до ±6°.'); if (R.note) warns.push(esc(R.note));
  return `<div class="wheelwrap">${wheel(ch, { aspects: R.asp.filter(a => !(['asc', 'mc'].includes(a.a) && ['asc', 'mc'].includes(a.b)) && a.a !== 'snode' && a.b !== 'snode'), keepHouses: false })}</div>
  <div class="chips">${chips.join('')}</div>
  ${warns.map(w => `<div class="warn">${w}</div>`).join('')}
  <div class="card"><h2>Положення</h2><div class="scrollx"><table class="t"><thead><tr><th>Тіло</th><th>Позиція</th><th></th><th>Буд.</th><th></th></tr></thead><tbody>${rows.join('')}</tbody></table></div></div>
  ${unk ? '' : `<div class="card"><h2>Куспіди будинків</h2>${hs}</div>`}
  <div class="card small muted"><b>Розрахунок.</b> Місцевий час ${pad(loc.d)}.${pad(loc.m)}.${loc.y} ${pad(loc.h)}:${pad(loc.mi)}, зсув UTC${offS}. Всесвітній час ${pad(ut.d)}.${pad(ut.m)}.${ut.y} ${pad(ut.h)}:${pad(ut.mi)}. Юліанська дата ${R.jd.toFixed(5)}. Місце: ${esc(R.label)}, ${Math.abs(R.lat).toFixed(3)}°${R.lat >= 0 ? 'пн.ш.' : 'пд.ш.'} ${Math.abs(R.lon).toFixed(3)}°${R.lon >= 0 ? 'сх.д.' : 'зх.д.'}, пояс ${esc(R.tz)}.</div>
  <div class="btnrow"><button class="btn" id="b-copy" type="button">Копіювати звіт</button><button class="btn sec" id="b-print" type="button">Друк / PDF</button></div>`;
}

function barRows(vals, names, cls) {
  const mx = Math.max(...vals, 1);
  return vals.map((v, i) => `<div class="bar"><span>${names[i]}</span><i><b style="width:${(v / mx * 100).toFixed(0)}%" class="${cls[i]}"></b></i><em>${(Math.round(v * 10) / 10).toString().replace('.', ',')}</em></div>`).join('');
}
function rightHTML(R) {
  const { ch } = R; const unk = ch.unk; let h = '';
  const sun = A.getBody(ch, 'sun'), moon = A.getBody(ch, 'moon');
  h += `<section class="sec" id="s-main"><h2>Загальна картина</h2>
   <div class="card"><div class="ttl">${gl('sun')} Сонце · ${fmtLonText(sun.lon)}${bodyHouse(ch, 'sun') ? ' · ' + bodyHouse(ch, 'sun') + ' буд.' : ''}</div><p>${esc(I.SUN[signOf(sun.lon)])}</p></div>
   <div class="card"><div class="ttl">${gl('moon')} Місяць · ${fmtLonText(moon.lon)}${bodyHouse(ch, 'moon') ? ' · ' + bodyHouse(ch, 'moon') + ' буд.' : ''}</div><p>${esc(I.MOON[signOf(moon.lon)])}</p></div>
   ${unk ? '<div class="card"><div class="ttl">Асцендент</div><p>Без часу народження Асцендент не визначається.</p></div>' : `<div class="card"><div class="ttl"><span class="g">ASC</span> Асцендент · ${fmtLonText(ch.asc)}</div><p>${esc(I.ASC[signOf(ch.asc)])}</p></div>`}</section>`;
  const bal = A.balance(ch);
  h += `<section class="sec" id="s-bal"><h2>Стихії, модальності, півкулі</h2><div class="card"><div class="cols">
   <div>${barRows(bal.elements, ['Вогонь', 'Земля', 'Повітря', 'Вода'], ['fire', 'earth', 'air', 'water'])}</div>
   <div>${barRows(bal.modes, ['Кардинальні', 'Фіксовані', 'Мінливі'], ['acc', 'acc', 'acc'])}</div></div>
   <p>${esc(I.balanceText(bal))}</p></div></section>`;
  h += `<section class="sec" id="s-pl"><h2>Планети в знаках і будинках</h2>`;
  for (const id of ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'node', 'lilith']) {
    const b = A.getBody(ch, id); if (!b) continue; const sg = signOf(b.lon), dg = A.dignity(id, sg);
    h += `<div class="card" id="pl-${id}" data-pl="${id}"><div class="ttl">${gl(id)} ${pname(id)} · ${fmtLonText(b.lon)}${b.retro ? ' <span class="bad">R</span>' : ''}${!unk && b.house ? ' · ' + b.house + ' буд.' : ''}</div><p>${esc(I.planetText(Object.assign({}, b, { id }), sg, b.house, dg, unk))}</p></div>`;
  }
  h += `</section>`;
  const pats = A.patterns(ch);
  if (pats.length) h += `<section class="sec" id="s-pat"><h2>Конфігурації</h2>${pats.map(p => `<div class="card"><p>${esc(I.patternText(p))}</p></div>`).join('')}</section>`;
  // аспекти
  const idx = id => ORDER.indexOf(id);
  const list = R.asp.filter(a => idx(a.a) >= 0 && idx(a.b) >= 0 && !(['asc', 'mc'].includes(a.a) && ['asc', 'mc'].includes(a.b)) && !(a.a === 'node' && a.b === 'snode')).map(a => idx(a.a) <= idx(a.b) ? a : Object.assign({}, a, { a: a.b, b: a.a }));
  list.sort((x, y) => idx(x.a) - idx(y.a) || idx(x.b) - idx(y.b) || x.orb - y.orb);
  R.list = list;
  h += `<section class="sec" id="s-asp"><h2>Усі аспекти <span class="cnt">${list.length}</span></h2><p class="hint">Наведіть вказівник або торкніться аспекту, щоб побачити його лінію на карті. Червоний колір — напружені аспекти, синій — гармонійні, золотий — з’єднання.</p>`;
  let g = '';
  for (const a of list) {
    if (a.a !== g) { g = a.a; h += `<h3 class="grp">${gl(g)} ${pname(g)}</h3>`; }
    const info = A.ASPECTS.find(x => x.id === a.asp), kt = KINDTAG[info.kind] || KINDTAG.neutral, ai = D.ASPECT_INFO[a.asp] || [info.id, ''];
    const ha = bodyHouse(ch, a.a), hb = bodyHouse(ch, a.b);
    let hs = ''; if (ha && hb) hs = `У карті: ${pname(a.a)} у ${ha}-му будинку («${hkw(ha)}»), ${pname(a.b)} у ${hb}-му («${hkw(hb)}»).`;
    h += `<article class="card asp" tabindex="0" data-k="${a.a}|${a.b}|${a.asp}"><div class="ttl"><span class="sym ${info.kind}">${gl(a.a)} ${info.sym} ${gl(a.b)}</span> ${pname(a.a)} — ${esc(ai[0].toLowerCase())} — ${pname(a.b)}</div>
     <div class="meta"><span class="chip ${kt[1]}">${kt[0]}</span><span class="chip">орбіс ${fmtOrb(a.orb)}</span>${a.orb < 1 ? '<span class="chip acc">точний</span>' : ''}<span class="chip">${a.applying ? 'наближається' : 'віддаляється'}</span></div>
     <p>${esc(I.aspectText(a, ch, { houses: hs }))}</p></article>`;
  }
  h += `</section>`;
  h += `<section class="sec" id="s-note"><div class="card small muted"><b>Як читати.</b> Тексти складені автоматично з опису планет, знаків, будинків і аспектів, це основа для роботи астролога, а не готовий висновок. Орбіси: з’єднання й опозиція 8°, тригон і квадрат 7°, секстиль 5° (змінюються в «Додатково»); для Сонця й Місяця орбіси ширші. Розрахунок виконано власним рушієм у тропічному зодіаці, дані й результати лишаються на вашому пристрої.</div></section>`;
  h += `<section class="sec" id="s-ver"><details class="card"><summary>Перевірка точності розрахунків</summary><div id="ver"><p class="small muted">Рушій порівнюється з незалежними еталонами: Swiss Ephemeris (astro.com), опублікованою картою Ейнштейна й прикладами з книги Meeus «Astronomical Algorithms».</p><button class="btn sec" id="b-self" type="button">Запустити перевірку</button><div id="self-out"></div></div>
   <h3 class="grp">Звірка з Zet 9</h3><p class="small muted">Побудуйте карту з тими самими даними, що й у Zet 9, скопіюйте з Zet текст позицій (наприклад, «Сонце 24°06′ Близнюки», «Дім 2 28°37 Рак») і вставте нижче.</p><textarea id="zt" rows="7" placeholder="Сонце 24°06′ Близнюки&#10;Місяць 17°54′ Телець&#10;Асцендент 18°26′ Лев"></textarea><button class="btn sec" id="b-zet" type="button">Порівняти з поточною картою</button><div id="zet-out"></div></details></section>`;
  return h;
}
function render(R) {
  current = R;
  $('#res').hidden = false; $('#empty').hidden = true;
  $('#left').innerHTML = leftHTML(R); $('#right').innerHTML = rightHTML(R);
  const f = R.f, dt = f.date.split('-').reverse().join('.');
  $('#title').innerHTML = `<b>${esc(f.name || 'Без імені')}</b> · ${dt}${f.unk ? ', час невідомий' : ' ' + esc(f.time)} · ${esc(R.label)}`;
  bindResult();
}
function textReport(R) {
  const { ch, f } = R; const L = [];
  L.push(`${f.name || 'Без імені'}, ${f.date.split('-').reverse().join('.')} ${f.unk ? '(час невідомий)' : f.time}, ${R.label} (${R.lat.toFixed(3)}, ${R.lon.toFixed(3)}), ${R.tz}`); L.push(`Будинки: ${A.HOUSE_SYSTEMS[f.hsys]}; вузол: ${f.node === 'mean' ? 'середній' : 'істинний'}`); L.push('');
  for (const id of ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'node', 'lilith', 'asc', 'mc']) { const b = A.getBody(ch, id); if (!b || (ch.unk && ['asc', 'mc'].includes(id))) continue; L.push(`${pname(id)}: ${fmtLonText(b.lon)}${b.retro ? ' R' : ''}${!ch.unk && b.house && !['asc', 'mc'].includes(id) ? ', буд. ' + b.house : ''}`); }
  if (!ch.unk) { L.push(''); for (let i = 1; i <= 12; i++) L.push(`Будинок ${i}: ${fmtLonText(ch.cusps[i])}`); }
  L.push(''); L.push('Аспекти:');
  for (const a of R.list) { const info = A.ASPECTS.find(x => x.id === a.asp); L.push(`${pname(a.a)} ${(D.ASPECT_INFO[a.asp] || [info.id])[0].toLowerCase()} ${pname(a.b)}, орбіс ${fmtOrb(a.orb)}, ${a.applying ? 'наближається' : 'віддаляється'}`); }
  return L.join('\n');
}

/* ---------------- події ---------------- */
function bindResult() {
  $$('.asp').forEach(el => {
    const on = () => highlight(el.dataset.k), off = () => highlight(null);
    el.addEventListener('mouseenter', on); el.addEventListener('mouseleave', off); el.addEventListener('focus', on); el.addEventListener('blur', off);
    el.addEventListener('click', () => { const k = el.dataset.k; el.classList.toggle('pin'); $$('.asp.pin').forEach(x => { if (x !== el) x.classList.remove('pin'); }); pinned = el.classList.contains('pin') ? k : null; highlight(pinned); });
  });
  $$('#left [data-pl]').forEach(g => g.addEventListener('click', () => { const id = g.getAttribute('data-pl').split(':')[1]; const t = $('#pl-' + id); if (t) { t.scrollIntoView({ behavior: 'smooth', block: 'center' }); t.classList.add('flash'); setTimeout(() => t.classList.remove('flash'), 1400); } }));
  $('#b-copy').onclick = () => copyText(textReport(current));
  $('#b-print').onclick = () => window.print();
  $('#b-self').onclick = () => { $('#self-out').innerHTML = renderSelfTest().html; };
  $('#b-zet').onclick = () => zetCompare();
}
let pinned = null;
function highlight(k) {
  const svg = $('#left .wheel'); if (!svg) return; if (k == null && pinned) k = pinned;
  $$('.on', svg).forEach(x => x.classList.remove('on'));
  if (!k) { svg.classList.remove('hl'); return; }
  svg.classList.add('hl'); const [a, b] = k.split('|');
  const ln = svg.querySelector(`line[data-k="${k}"]`); if (ln) ln.classList.add('on');
  [a, b].forEach(id => { const g = svg.querySelector(`[data-pl="n:${id}"]`); if (g) g.classList.add('on'); });
}
function copyText(txt) {
  const done = () => toast('Скопійовано'), fb = () => { const ta = document.createElement('textarea'); ta.value = txt; ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e) { toast('Не вдалося скопіювати'); } ta.remove(); };
  try { navigator.clipboard.writeText(txt).then(done, fb); } catch (e) { fb(); }
}
function toast(m) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = m; document.body.appendChild(t); setTimeout(() => t.remove(), 2000); }
function zetCompare() {
  const out = $('#zet-out'), rows = parseZet($('#zt').value); if (!rows.length) { out.innerHTML = '<div class="warn">Не вдалося розпізнати жодного рядка.</div>'; return; }
  const ch = current.ch; let ok = 0;
  const tbl = rows.map(r => { const mine = r.key.startsWith('h') ? ch.cusps[+r.key.slice(1)] : (A.getBody(ch, r.key) || {}).lon; if (mine == null) return ''; const d = A.norm180(mine - r.lon) * 60, a = Math.abs(d); if (a <= 1) ok++; const cl = a <= .5 ? 'good' : a <= 1 ? 'warn' : 'bad'; const nm = r.key.startsWith('h') ? 'Дім ' + r.key.slice(1) : pname(r.key);
    return `<tr><td>${nm}</td><td>${fmtLon(r.lon)}</td><td>${fmtLon(mine)}</td><td class="${cl}">${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(2)}′</td></tr>`; }).join('');
  out.innerHTML = `<div class="chips"><span class="chip ${ok === rows.length ? 'good' : 'bad'}">у межах 1′: ${ok} з ${rows.length}</span></div><div class="scrollx"><table class="t"><thead><tr><th>Точка</th><th>Zet</th><th>AstroDesk</th><th>Різниця</th></tr></thead><tbody>${tbl}</tbody></table></div><p class="small muted">Збіг до 0,5′ відмінний, до 1′ допустимий. Якщо більше, перевірте в Zet: час і пояс, місто, систему будинків, істинний або середній вузол.</p>`;
}

/* ---------------- форма й підказки міст ---------------- */
let sugg = [], active = -1;
function pickCity(c) {
  city = c; $('#f-city').value = c.name; closeSugg();
  $('#cityinfo').textContent = `${c.reg} · ${Math.abs(c.lat).toFixed(3)}°${c.lat >= 0 ? 'пн.ш.' : 'пд.ш.'} ${Math.abs(c.lon).toFixed(3)}°${c.lon >= 0 ? 'сх.д.' : 'зх.д.'} · ${c.tz}`;
}
function closeSugg() { const u = $('#sugg'); u.hidden = true; u.innerHTML = ''; sugg = []; active = -1; $('#f-city').setAttribute('aria-expanded', 'false'); }
function openSugg(q) {
  const res = searchCities(q, 10), u = $('#sugg'); sugg = res; active = res.length ? 0 : -1;
  if (!res.length) { u.innerHTML = q.trim().length >= 2 ? '<li class="none">Не знайдено. Введіть координати вручну в розділі «Додатково».</li>' : ''; u.hidden = !u.innerHTML; return; }
  u.innerHTML = res.map((r, i) => `<li role="option" data-i="${i}" class="${i === 0 ? 'on' : ''}"><b>${esc(r.c.name)}</b>${r.via ? ` <i>(${esc(r.via)})</i>` : ''}<span>${esc(r.c.reg)}</span></li>`).join(''); u.hidden = false; $('#f-city').setAttribute('aria-expanded', 'true');
}
function moveActive(d) { if (!sugg.length) return; active = (active + d + sugg.length) % sugg.length; $$('#sugg li').forEach((li, i) => li.classList.toggle('on', i === active)); const li = $$('#sugg li')[active]; if (li && li.scrollIntoView) li.scrollIntoView({ block: 'nearest' }); }
function persist() { const f = readForm(); const o = Object.assign({}, f, { cityIdx: city ? city.i : null }); lsSet(o); }
function submit(e) {
  if (e) e.preventDefault(); showErr('');
  try { const R = build(readForm()); render(R); persist(); if (window.innerWidth < 900) $('#res').scrollIntoView({ behavior: 'smooth' }); }
  catch (er) { showErr(er.message || String(er)); }
}
function init() {
  const f = $('#form'); f.addEventListener('submit', submit);
  const ci = $('#f-city');
  ci.addEventListener('input', () => { city = null; $('#cityinfo').textContent = ''; openSugg(ci.value); });
  ci.addEventListener('focus', () => { if (ci.value && !city) openSugg(ci.value); });
  ci.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); if ($('#sugg').hidden) openSugg(ci.value); else moveActive(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); moveActive(-1); }
    else if (e.key === 'Enter') { if (!$('#sugg').hidden && sugg[active]) { e.preventDefault(); pickCity(sugg[active].c); } }
    else if (e.key === 'Escape') closeSugg();
  });
  $('#sugg').addEventListener('mousedown', e => { const li = e.target.closest('li[data-i]'); if (li) { e.preventDefault(); pickCity(sugg[+li.dataset.i].c); } });
  $('#sugg').addEventListener('touchend', e => { const li = e.target.closest('li[data-i]'); if (li) { e.preventDefault(); pickCity(sugg[+li.dataset.i].c); } });
  document.addEventListener('click', e => { if (!e.target.closest('.cityfield')) closeSugg(); });
  $('#f-unk').addEventListener('change', () => { $('#f-time').disabled = $('#f-unk').checked; });
  $('#f-man').addEventListener('change', () => { $('#manual').hidden = !$('#f-man').checked; });
  $('#b-clear').addEventListener('click', () => { f.reset(); city = null; $('#cityinfo').textContent = ''; $('#f-time').disabled = false; $('#manual').hidden = true; showErr(''); try { localStorage.removeItem(KEY); } catch (e) {} });
  // початкові дані
  const s = lsGet();
  if (s && s.date) {
    $('#f-name').value = s.name || ''; $('#f-date').value = s.date; $('#f-time').value = s.time || ''; $('#f-unk').checked = !!s.unk; $('#f-time').disabled = !!s.unk;
    $('#f-hsys').value = s.hsys || 'P'; $('#f-node').value = s.node || 'true'; $('#f-minor').checked = !!s.minor; $('#f-orb').value = String(s.orb || 1);
    $('#f-man').checked = !!s.manual; $('#manual').hidden = !s.manual; $('#f-lat').value = s.mlat || ''; $('#f-lon').value = s.mlon || ''; $('#f-tz').value = s.mtz || ''; $('#f-off').value = s.moff || '';
    if (s.cityIdx != null && CITIES[s.cityIdx]) pickCity(CITIES[s.cityIdx]); else $('#f-city').value = s.place || '';
    submit();
  } else {
    $('#f-name').value = 'Приклад'; $('#f-date').value = '1985-06-15'; $('#f-time').value = '10:30'; pickCity(CITIES.find(c => c.name === 'Харків') || CITIES[0]);
    submit(); $('#exnote').hidden = false;
  }
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
