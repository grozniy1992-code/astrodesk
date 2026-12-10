/* AstroDesk — інтерфейс. Залежить від astro.js (Astro) та data.js (AstroData). */
(function () {
'use strict';
const A = window.Astro, D = window.AstroData;
const $ = (s, el) => (el || document).querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const V = D.V, pad = (n, l) => String(n).padStart(l || 2, '0');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---------------- сховище ---------------- */
const KEY = 'astrodesk.v1'; let mem = null;
function defaultCity() {
  let tz = 'Europe/Kyiv'; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || tz; } catch (e) {}
  return D.CITIES.find(c => c.tz === tz) || D.CITIES[0];
}
function freshDB() {
  const c = defaultCity();
  return { v: 1, clients: [], settings: { hsys: 'P', zodiac: 'trop', orbScale: 1, minor: false, meanNode: false, theme: 'auto', loc: { name: c.name, lat: c.lat, lon: c.lon, tz: c.tz }, transitMoon: false, angles: true }, ui: {} };
}
function load() {
  try { const r = localStorage.getItem(KEY); if (r) { const d = JSON.parse(r); const f = freshDB(); d.settings = Object.assign(f.settings, d.settings || {}); d.ui = d.ui || {}; return d; } } catch (e) {}
  return mem || freshDB();
}
let db = load();
function save() { mem = db; try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} }

/* ---------------- форматування ---------------- */
const SG = i => D.SIGN_GLYPH[i];
function fmtLon(l, sign) {
  l = A.norm360(l); const s = Math.floor(l / 30), d = l - s * 30; let dd = Math.floor(d), mm = Math.round((d - dd) * 60); if (mm === 60) { dd++; mm = 0; }
  return `${dd}°${pad(mm)}′` + (sign === false ? '' : ` <span class="g">${SG(s % 12)}</span>`);
}
function fmtLonText(l) { l = A.norm360(l); const s = Math.floor(l / 30), d = l - s * 30; let dd = Math.floor(d), mm = Math.round((d - dd) * 60); if (mm === 60) { dd++; mm = 0; } return `${dd}°${pad(mm)}′ ${D.SIGN_NAMES[s % 12]}`; }
const gl = id => `<span class="g">${(D.PLANETS[id] || [0, '?'])[1]}${['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'].includes(id) ? V : ''}</span>`;
const pname = id => (D.PLANETS[id] || [id])[0];
const asym = id => { const a = A.ASPECTS.find(x => x.id === id); return `<span class="g ${a.kind === 'hard' ? 'hard' : a.kind === 'soft' ? 'soft' : 'neut'}">${a.sym}</span>`; };
function fmtJD(jd, tz, off, o) {
  const t = A.jdToLocal(jd, tz, off); o = o || {};
  const dm = `${t.d} ${D.MONTHS_GEN[t.m - 1].slice(0, 3)}`;
  return (o.noDate ? '' : (o.year === false ? dm : `${dm} ${t.y}`)) + (o.noTime ? '' : `${o.noDate ? '' : ', '}${pad(t.h)}:${pad(t.mi)}`);
}
const fmtDate = s => { if (!s) return ''; const [y, m, d] = s.split('-'); return `${d}.${m}.${y}`; };
function todayStr() { const n = new Date(); return `${n.getFullYear()}-${pad(n.getMonth() + 1)}-${pad(n.getDate())}`; }
function addDays(str, n) { const [y, m, d] = str.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, d + n)); return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`; }
function ageOn(c, dateStr) { const [y, m, d] = c.date.split('-').map(Number), [y2, m2, d2] = dateStr.split('-').map(Number); let a = y2 - y; if (m2 < m || (m2 === m && d2 < d)) a--; return a; }
function fmtCoord(lat, lon) { return `${Math.abs(lat).toFixed(3)}°${lat >= 0 ? 'пн.ш.' : 'пд.ш.'} ${Math.abs(lon).toFixed(3)}°${lon >= 0 ? 'сх.д.' : 'зх.д.'}`; }
function parseCoord(s) {
  if (s == null) return NaN; s = String(s).trim().replace(',', '.'); if (!s) return NaN;
  if (/^-?\d+(\.\d+)?$/.test(s)) return parseFloat(s);
  const m = s.match(/(\d+)[°\s:]+(\d+)?['′\s:]*(\d+(?:\.\d+)?)?["″]?\s*([NSEWnsewпсвз]|пн|пд|сх|зх)?/i);
  if (!m) return NaN; let v = +m[1] + (+m[2] || 0) / 60 + (+m[3] || 0) / 3600; const h = (m[4] || '').toLowerCase();
  if (/^(s|w|пд|з)/.test(h)) v = -v; if (/^-/.test(s)) v = -v; return v;
}

/* ---------------- клієнти й карти ---------------- */
const chartCache = new Map();
function chartKey(c, extra) { const s = db.settings; return [c.id, c.date, c.time, c.unk ? 1 : 0, c.lat, c.lon, c.tz, c.off, s.hsys, s.zodiac, s.meanNode ? 1 : 0, extra || ''].join('|'); }
function clientJD(c) { const t = A.localToJD(c.date, c.unk ? '12:00' : (c.time || '12:00'), c.tz, c.off); return t; }
function natalOf(c) {
  const k = chartKey(c); if (chartCache.has(k)) return chartCache.get(k);
  const t = clientJD(c); const s = db.settings;
  const ch = A.castChart({ jd: t.jd, lat: +c.lat, lon: +c.lon, hsys: s.hsys, zodiac: s.zodiac, meanNode: s.meanNode });
  ch.unk = !!c.unk; ch.tzNote = t.note; ch.offsetH = t.offsetH;
  if (chartCache.size > 40) chartCache.clear(); chartCache.set(k, ch); return ch;
}
const aspCfg = () => ({ minor: db.settings.minor, scale: db.settings.orbScale, angles: true });
const getClient = id => db.clients.find(c => c.id === id);
function locOf(c) { return { lat: +c.lat, lon: +c.lon, tz: c.tz }; }

/* ---------------- роутинг ---------------- */
const TABS = [['clients', 'Клієнти', '☉'], ['forecast', 'Прогнози', '☌'], ['sky', 'Небо', '☽'], ['syn', 'Синастрія', '♀'], ['more', 'Ще', '⋯']];
const R = { tab: 'clients', stack: { clients: [{ s: 'list' }], forecast: [{ s: 'main' }], sky: [{ s: 'main' }], syn: [{ s: 'main' }], more: [{ s: 'menu' }] } };
const cur = () => R.stack[R.tab][R.stack[R.tab].length - 1];
function push(s, p) { R.stack[R.tab].push(Object.assign({ s }, p || {})); render(true); }
function pop() { if (R.stack[R.tab].length > 1) R.stack[R.tab].pop(); render(true); }
function setTab(t) { if (R.tab === t) { R.stack[t].length = 1; } R.tab = t; render(true); }
const V_STATE = { clientTab: 'chart', fcTab: 'transits', skyTab: 'now', calMonth: null, calSel: null, search: '' };
let scrollTop = 0;

function toast(m) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = m; document.body.appendChild(t); setTimeout(() => t.remove(), 2200); }
function sheet(html, onclose) {
  const bg = document.createElement('div'); bg.className = 'sheet-bg';
  bg.innerHTML = `<div class="sheet"><div class="grab"></div>${html}</div>`;
  bg.addEventListener('click', e => { if (e.target === bg) { bg.remove(); onclose && onclose(); } });
  document.body.appendChild(bg); bg.close = () => { bg.remove(); onclose && onclose(); }; return bg;
}
function copyText(txt, msg) {
  const done = () => toast(msg || 'Скопійовано');
  const fb = () => { const ta = document.createElement('textarea'); ta.value = txt; ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e) { toast('Не вдалося скопіювати'); } ta.remove(); };
  try { navigator.clipboard.writeText(txt).then(done, fb); } catch (e) { fb(); }
}
function showText(title, txt, fname) {
  const sh = sheet(`<h3 style="margin:0 0 8px;font:600 18px var(--serif)">${esc(title)}</h3>
  <label class="f"><textarea id="shtx" style="min-height:260px;font:13px/1.4 ui-monospace,Menlo,monospace" readonly>${esc(txt)}</textarea></label>
  <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" id="shcopy">Копіювати</button>${fname ? '<button class="btn sec" id="shdl">Зберегти файл</button>' : ''}${navigator.share ? '<button class="btn sec" id="shshare">Поділитися</button>' : ''}<button class="btn sec" id="shx">Закрити</button></div>`);
  $('#shcopy', sh).onclick = () => copyText(txt); $('#shx', sh).onclick = () => sh.close();
  if (fname) $('#shdl', sh).onclick = () => download(fname, txt);
  if (navigator.share) $('#shshare', sh).onclick = () => navigator.share({ title, text: txt }).catch(() => {});
}
function download(name, txt, type) {
  try {
    const b = new Blob([txt], { type: type || 'text/plain;charset=utf-8' }), u = URL.createObjectURL(b), a = document.createElement('a');
    a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
  } catch (e) { toast('Збереження недоступне тут — скопіюйте текст'); }
}

/* ---------------- колесо ---------------- */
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
    s += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${col}" stroke-width="${w.toFixed(2)}" opacity=".85" ${info.major ? '' : 'stroke-dasharray="4 3"'}/>`;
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
function bindWheel(root, chart, outer) {
  root.querySelectorAll('[data-pl]').forEach(g => g.addEventListener('click', () => {
    const [tag, id] = g.getAttribute('data-pl').split(':'); const ch = tag === 'o' ? outer : chart; const b = A.getBody(ch, id); if (!b) return;
    const sg = Math.floor(b.lon / 30) % 12; const dg = A.dignity(id, sg);
    sheet(`<h3 style="font:600 20px var(--serif)"><span class="g">${(D.PLANETS[id] || [0, ''])[1]}</span> ${pname(id)}${tag === 'o' ? ' (транзит)' : ''}</h3>
      <p>${fmtLon(b.lon)} ${D.SIGN_NAMES[sg]}${b.retro ? ' · <b class="bad">ретроградний</b>' : ''}${b.house && !ch.unk ? ` · ${b.house} буд.` : ''}</p>
      ${dg ? `<p class="chip acc" style="display:inline-block">${D.DIGNITY_NAME[dg]}</p>` : ''}
      <p class="muted">${(D.PLANETS[id] || [0, 0, ''])[2]}</p>
      ${b.speed != null ? `<p class="small muted">Швидкість: ${b.speed.toFixed(3)}°/доба</p>` : ''}`);
  }));
}

/* ---------------- розрахункові блоки HTML ---------------- */
function planetsTable(ch, o) {
  o = o || {}; const rows = []; const ids = D.PLANET_ORDER;
  for (const id of ids) {
    const b = A.getBody(ch, id); if (!b) continue; const sg = Math.floor(b.lon / 30) % 12, dg = A.dignity(id, sg);
    rows.push(`<tr><td>${gl(id)} ${pname(id)}</td><td>${fmtLon(b.lon)}</td><td>${b.retro ? '<span class="bad hard">R</span>' : ''}</td><td>${ch.unk ? '—' : b.house}</td><td class="small muted">${dg ? ({ domicile: 'доміцилій', exaltation: 'екзальт.', detriment: 'вигнання', fall: 'падіння' })[dg] : ''}</td></tr>`);
  }
  if (!ch.unk) {
    for (const id of ['asc', 'mc', 'dsc', 'ic', 'vertex', 'fortune']) { const b = A.getBody(ch, id); if (!b) continue; rows.push(`<tr><td>${(D.PLANETS[id] || [id])[1].length < 3 ? `<span class="g">${(D.PLANETS[id] || [id])[1]}</span>` : ''} ${pname(id)}</td><td>${fmtLon(b.lon)}</td><td></td><td>${b.house}</td><td></td></tr>`); }
  }
  return `<div class="scrollx"><table class="t"><thead><tr><th>Тіло</th><th>Позиція</th><th></th><th>Буд.</th><th></th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
}
function housesTable(ch) {
  let r = ''; for (let i = 1; i <= 12; i++) { const c = ch.cusps[i]; const ruler = D.SIGN_NAMES[Math.floor(c / 30) % 12]; const rl = A.MODERN_RULERS[Math.floor(c / 30) % 12];
    r += `<tr><td>${i}</td><td>${fmtLon(c)}</td><td>${pname(rl)}</td><td class="small muted">${D.HOUSE_KW[i - 1].split(',')[0]}</td></tr>`; }
  return `<div class="scrollx"><table class="t"><thead><tr><th>№</th><th>Куспід</th><th>Управитель</th><th>Сфера</th></tr></thead><tbody>${r}</tbody></table></div>`;
}
function aspectsTable(list, nameA, nameB, o) {
  o = o || {};
  if (!list.length) return `<div class="empty">Аспектів у заданих орбісах немає</div>`;
  return `<div class="scrollx"><table class="t"><thead><tr><th>${nameA || ''}</th><th></th><th>${nameB || ''}</th><th>Орбіс</th><th></th></tr></thead><tbody>` + list.map(a => `<tr data-asp='${esc(JSON.stringify({ a: a.a, b: a.b, asp: a.asp }))}' style="cursor:pointer"><td>${gl(a.a)} ${pname(a.a)}</td><td>${asym(a.asp)}</td><td>${gl(a.b)} ${pname(a.b)}</td><td>${Math.floor(a.orb)}°${pad(Math.round((a.orb % 1) * 60))}′</td><td class="small muted">${a.applying ? 'зближ.' : 'розх.'}</td></tr>`).join('') + `</tbody></table></div>`;
}
function aspectSheet(a, extra) {
  const info = D.ASPECT_INFO[a.asp];
  sheet(`<h3 style="font:600 19px var(--serif)">${gl(a.a)} ${pname(a.a)} ${asym(a.asp)} ${gl(a.b)} ${pname(a.b)}</h3>
  <p><b>${info[0]}</b> — ${info[1]}</p><p class="muted">${pname(a.a)}: ${(D.PLANETS[a.a] || [0, 0, ''])[2]}.<br>${pname(a.b)}: ${(D.PLANETS[a.b] || [0, 0, ''])[2]}.</p>${extra || ''}`);
}
function bindAspRows(root, extraFn) {
  root.querySelectorAll('tr[data-asp]').forEach(tr => tr.addEventListener('click', () => { const a = JSON.parse(tr.getAttribute('data-asp')); aspectSheet(a, extraFn ? extraFn(a) : ''); }));
}
function balanceHTML(ch) {
  const b = A.balance(ch); const sum = x => x.reduce((a, c) => a + c, 0), tot = sum(b.elements);
  const bar = (label, v, col) => `<div style="display:flex;align-items:center;gap:8px;margin:6px 0"><span style="width:92px;font-size:13px">${label}</span><div class="bar-h" style="flex:1"><i style="width:${(v / tot * 100).toFixed(0)}%;background:${col}"></i></div><span class="small muted" style="width:26px;text-align:right">${(v % 1 ? v.toFixed(1) : v)}</span></div>`;
  const cols = ['var(--fire)', 'var(--earth)', 'var(--air)', 'var(--water)'];
  let h = D.ELEMENTS.map((e, i) => bar(e, b.elements[i], cols[i])).join('') + '<div style="height:6px"></div>' + D.MODES.map((e, i) => bar(e, b.modes[i], 'var(--accent)')).join('');
  if (!ch.unk) { const hs = b.hemispheres; h += `<p class="small muted" style="margin-top:8px">Півкулі: північна (під горизонтом) ${hs.n} · південна ${hs.s} · східна ${hs.e} · західна ${hs.w}</p>`; }
  return h;
}
const PAT = { grandtrine: 'Великий тригон', tsquare: 'Т-квадрат', yod: 'Йод («перст долі»)', grandcross: 'Великий хрест', stellium: 'Стеліум' };
function patternsHTML(ch) {
  const ps = A.patterns(ch, { orbs: null }); if (!ps.length) return '<p class="muted small">Фігур не знайдено</p>';
  return ps.map(p => `<div class="pl-line"><span style="flex:1"><b>${PAT[p.type]}</b>${p.sign != null ? ' ' + D.SIGN_LOC[p.sign] : ''}<br><span class="muted small">${p.ids.map(i => gl(i) + ' ' + pname(i)).join(', ')}${p.apex ? ` · апекс ${pname(p.apex)}` : ''}</span></span></div>`).join('');
}
function interpHTML(ch) {
  let h = '';
  for (const id of ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'node']) {
    const b = A.getBody(ch, id), sg = Math.floor(b.lon / 30) % 12, dg = A.dignity(id, sg);
    h += `<div class="pl-line"><span class="gl">${gl(id)}</span><span style="flex:1"><b>${pname(id)} ${D.SIGN_LOC[sg]}</b>${ch.unk ? '' : `, ${b.house} буд.`}${b.retro ? ' <span class="chip bad">R</span>' : ''}<br><span class="muted small">${pname(id)} (${D.PLANETS[id][2]}) проявляється ${D.SIGN_KW[sg]}.${ch.unk ? '' : ` Сфера життя — ${D.HOUSE_KW[b.house - 1]}.`}${dg ? ` Планета ${D.DIGNITY_NAME[dg]}.` : ''}${b.retro ? ' Ретроградність: енергія спрямована всередину, потребує переосмислення.' : ''}</span></span></div>`;
  }
  return h;
}
function natalText(c, ch) {
  const L = [`${c.name}`, `${fmtDate(c.date)}${c.unk ? ', час невідомий' : ' ' + c.time}, ${c.place || ''} (${fmtCoord(c.lat, c.lon)}, ${c.tz || ''})`, `Будинки: ${A.HOUSE_SYSTEMS[db.settings.hsys]}, зодіак: ${db.settings.zodiac === 'trop' ? 'тропічний' : db.settings.zodiac === 'lahiri' ? 'сидеричний (Лахірі)' : 'сидеричний (Фаган-Бредлі)'}`, ''];
  for (const id of D.PLANET_ORDER) { const b = A.getBody(ch, id); if (b) L.push(`${pname(id).padEnd(16)} ${fmtLonText(b.lon)}${b.retro ? ' R' : ''}${ch.unk ? '' : ', ' + b.house + ' буд.'}`); }
  if (!ch.unk) { L.push('', `ASC ${fmtLonText(ch.asc)}`, `MC  ${fmtLonText(ch.mc)}`); for (let i = 1; i <= 12; i++) L.push(`Дім ${i}: ${fmtLonText(ch.cusps[i])}`); }
  L.push('', 'Аспекти:'); A.chartAspects(ch, aspCfg()).forEach(a => L.push(`${pname(a.a)} ${D.ASPECT_INFO[a.asp][0].toLowerCase()} ${pname(a.b)}  орб ${a.orb.toFixed(1)}°`));
  return L.join('\n');
}

/* ---------------- екрани ---------------- */
function viewClients() {
  const q = V_STATE.search.trim().toLowerCase();
  let list = db.clients.slice().sort((a, b) => a.name.localeCompare(b.name, 'uk'));
  if (q) list = list.filter(c => (c.name + ' ' + (c.place || '') + ' ' + (c.tags || '')).toLowerCase().includes(q));
  const body = list.length ? `<div class="list">${list.map(c => {
    let sun = '', asc = ''; try { const ch = natalOf(c); const s = A.getBody(ch, 'sun'), m = A.getBody(ch, 'moon'); sun = `<span class="g">${gl('sun').replace(/<[^>]+>/g, '')}</span>`; sun = `☉ ${SG(Math.floor(s.lon / 30) % 12)} ☽ ${SG(Math.floor(m.lon / 30) % 12)}` + (c.unk ? '' : ` As ${SG(Math.floor(ch.asc / 30) % 12)}`); } catch (e) { }
    return `<div class="row tap chev" data-act="open" data-id="${c.id}"><div class="grow"><div class="t">${esc(c.name)}</div><div class="s">${fmtDate(c.date)}${c.unk ? '' : ' ' + c.time} · ${esc(c.place || '')}</div></div><div class="r g">${sun}</div></div>`;
  }).join('')}</div>` : `<div class="empty">${db.clients.length ? 'Нічого не знайдено' : 'Клієнтів ще немає.<br>Натисніть <b>+</b>, щоб додати першого, або імпортуйте список із Zet 9 у розділі «Ще».'}</div>`;
  return { title: 'Клієнти', sub: `${db.clients.length} у базі`, html: `<label class="f" style="margin-bottom:10px"><input id="q" type="search" placeholder="Пошук за іменем, містом, міткою" value="${esc(V_STATE.search)}"></label>${body}<button class="fab" data-act="new" aria-label="Додати">+</button>` };
}
function clientForm(c) {
  c = c || { name: '', date: '', time: '12:00', unk: false, place: db.settings.loc.name, lat: db.settings.loc.lat, lon: db.settings.loc.lon, tz: db.settings.loc.tz, off: '', rodden: 'A', notes: '', tags: '' };
  const cities = D.CITIES.map((x, i) => `<option value="${i}">${esc(x.name)} (${x.cc})</option>`).join('');
  return `<div class="card">
  <label class="f">Ім’я<input id="f-name" value="${esc(c.name)}" autocomplete="off" autocapitalize="words"></label>
  <div class="two"><label class="f">Дата народження<input id="f-date" type="date" value="${esc(c.date)}"></label>
  <label class="f">Час<input id="f-time" type="time" step="60" value="${esc(c.time)}" ${c.unk ? 'disabled' : ''}></label></div>
  <label class="chk"><input id="f-unk" type="checkbox" ${c.unk ? 'checked' : ''}> Час невідомий (карта на полудень, без будинків)</label>
  <label class="f">Місце: швидкий вибір<select id="f-city"><option value="">— обрати місто —</option>${cities}</select></label>
  <label class="f">Назва місця<input id="f-place" value="${esc(c.place)}"></label>
  <div class="two"><label class="f">Широта (° або 50°27′N)<input id="f-lat" inputmode="text" value="${c.lat}"></label><label class="f">Довгота (° або 30°31′E)<input id="f-lon" inputmode="text" value="${c.lon}"></label></div>
  <div class="two"><label class="f">Часовий пояс (IANA)<input id="f-tz" value="${esc(c.tz)}" autocapitalize="off" autocorrect="off"></label><label class="f">Зсув UTC, год (якщо відомий)<input id="f-off" inputmode="decimal" placeholder="напр. 3" value="${esc(c.off === '' || c.off == null ? '' : c.off)}"></label></div>
  <p class="small muted" id="f-tzinfo"></p>
  <label class="f">Надійність часу (Роддена)<select id="f-rod">${Object.entries(D.RODDEN).map(([k, v]) => `<option value="${k}" ${c.rodden === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>
  <label class="f">Мітки (через кому)<input id="f-tags" value="${esc(c.tags || '')}"></label>
  <label class="f">Нотатки<textarea id="f-notes">${esc(c.notes || '')}</textarea></label></div>`;
}
function tzInfo() {
  const el = $('#f-tzinfo'); if (!el) return; const d = $('#f-date').value; if (!d) { el.textContent = ''; return; }
  const off = $('#f-off').value; const t = A.localToJD(d, $('#f-unk').checked ? '12:00' : ($('#f-time').value || '12:00'), $('#f-tz').value, off === '' ? null : parseFloat(off));
  el.innerHTML = `Для цієї дати зсув: <b>UTC${t.offsetH >= 0 ? '+' : ''}${t.offsetH}</b> (враховано історичні зміни поясів і літній час).${t.note ? ' <span class="hard">' + esc(t.note) + '</span>' : ''} Для старих дат і спірних регіонів перевірте зсув за документом.`;
}
function readForm(old) {
  const lat = parseCoord($('#f-lat').value), lon = parseCoord($('#f-lon').value);
  const name = $('#f-name').value.trim(), date = $('#f-date').value, unk = $('#f-unk').checked, time = $('#f-time').value || '12:00';
  if (!name) { toast('Вкажіть ім’я'); return null; } if (!date) { toast('Вкажіть дату'); return null; }
  if (isNaN(lat) || isNaN(lon) || Math.abs(lat) > 89 || Math.abs(lon) > 180) { toast('Перевірте координати'); return null; }
  const off = $('#f-off').value.trim();
  return Object.assign(old || { id: uid(), consults: [], created: Date.now() }, { name, date, time, unk, place: $('#f-place').value.trim(), lat, lon, tz: $('#f-tz').value.trim() || 'UTC', off: off === '' ? '' : parseFloat(off.replace(',', '.')), rodden: $('#f-rod').value, tags: $('#f-tags').value.trim(), notes: $('#f-notes').value });
}
function viewClientEdit(p) {
  const c = p.id ? getClient(p.id) : null;
  return { title: c ? 'Редагувати' : 'Новий клієнт', back: true, right: `<button class="icon-btn" data-act="saveclient" data-id="${p.id || ''}">Зберегти</button>`, html: clientForm(c) + (c ? `<button class="btn bad" data-act="delclient" data-id="${c.id}" style="width:100%">Видалити клієнта</button>` : ''), after() {
    $('#f-city').onchange = e => { const x = D.CITIES[+e.target.value]; if (!x) return; $('#f-place').value = x.name; $('#f-lat').value = x.lat; $('#f-lon').value = x.lon; $('#f-tz').value = x.tz; $('#f-off').value = ''; tzInfo(); };
    $('#f-unk').onchange = e => { $('#f-time').disabled = e.target.checked; tzInfo(); };
    ['f-date', 'f-time', 'f-tz', 'f-off'].forEach(i => $('#' + i).addEventListener('input', tzInfo)); tzInfo();
  } };
}
function viewClient(p) {
  const c = getClient(p.id); if (!c) return { title: '—', back: true, html: '<div class="empty">Клієнта не знайдено</div>' };
  const ch = natalOf(c), t = V_STATE.clientTab;
  const tabs = [['chart', 'Карта'], ['data', 'Дані'], ['asp', 'Аспекти'], ['tech', 'Техніки'], ['reloc', 'Релокація'], ['text', 'Тлумачення'], ['time', 'Час'], ['notes', 'Консультації']];
  let body = '';
  if (t === 'chart') {
    const asps = A.chartAspects(ch, aspCfg()).filter(a => a.a !== 'asc' && a.a !== 'mc');
    body = `${ch.tzNote ? `<div class="warn">${esc(ch.tzNote)}</div>` : ''}${c.unk ? '<div class="warn">Час народження невідомий: карта на полудень. Будинки й ASC не показано, позиція Місяця наближена (±6°).</div>' : ''}<div class="card" id="wh">${wheel(ch, { aspects: asps })}
      <div class="chips"><span class="chip">${A.HOUSE_SYSTEMS[ch.hsys] || ''}</span><span class="chip">${db.settings.zodiac === 'trop' ? 'тропічний' : 'сидеричний'}</span>${c.unk ? '' : `<span class="chip acc">ASC ${fmtLon(ch.asc)}</span><span class="chip acc">MC ${fmtLon(ch.mc)}</span>`}<span class="chip">${ch.day ? 'денна' : 'нічна'} карта</span></div></div>
      <div class="card"><h2>Позиції</h2>${planetsTable(ch)}</div>
      <div class="card"><h2>Баланс</h2>${balanceHTML(ch)}</div>
      <div class="card"><h2>Конфігурації</h2>${patternsHTML(ch)}</div>`;
  } else if (t === 'data') {
    const age = ageOn(c, todayStr());
    body = `<div class="card"><div class="kv"><div>Дата</div><div>${fmtDate(c.date)}${c.unk ? ', час невідомий' : ', ' + c.time}</div><div>Місце</div><div>${esc(c.place || '—')}</div><div>Координати</div><div>${fmtCoord(c.lat, c.lon)}</div><div>Часовий пояс</div><div>${esc(c.tz)}, UTC${ch.offsetH >= 0 ? '+' : ''}${ch.offsetH}</div><div>UT / JD</div><div>${(() => { const x = A.jd2cal(ch.jd); return `${pad(x.d)}.${pad(x.m)}.${x.y} ${pad(Math.floor(x.h))}:${pad(Math.floor((x.h % 1) * 60))}`; })()} · ${ch.jd.toFixed(4)}</div><div>Зоряний час</div><div>${(() => { const h = ch.ramc / 15; return `${pad(Math.floor(h))}:${pad(Math.floor((h % 1) * 60))}`; })()}</div><div>Нахил екліптики</div><div>${ch.eps.toFixed(4)}°</div><div>Аянамша</div><div>${ch.ayanamsa ? ch.ayanamsa.toFixed(4) + '°' : '—'}</div><div>Вік</div><div>${age} р.</div><div>Роддена</div><div>${esc(D.RODDEN[c.rodden] || c.rodden)}</div></div></div>
      ${c.unk ? '' : `<div class="card"><h2>Куспіди будинків</h2>${housesTable(ch)}</div>`}
      <div class="card"><h2>Точки</h2>${c.unk ? '' : `<div class="kv">${['fortune', 'spirit', 'vertex', 'east'].map(i => `<div>${pname(i)}</div><div>${fmtLon(A.getBody(ch, i).lon)}</div>`).join('')}</div>`}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn sec" data-act="edit" data-id="${c.id}">Редагувати</button><button class="btn sec" data-act="copytext" data-id="${c.id}">Карта текстом</button></div>`;
  } else if (t === 'asp') {
    const all = A.chartAspects(ch, Object.assign(aspCfg(), { angles: !c.unk }));
    // сітка
    const ids = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'node'];
    let grid = '<div class="scrollx"><table class="t" style="text-align:center"><tr><th></th>' + ids.slice(0, -1).map(i => `<th style="text-align:center">${gl(i)}</th>`).join('') + '</tr>';
    for (let i = 1; i < ids.length; i++) { grid += `<tr><th style="font-size:14px">${gl(ids[i])}</th>`; for (let j = 0; j < ids.length - 1; j++) { if (j >= i) { grid += '<td></td>'; continue; } const a = all.find(x => (x.a === ids[i] && x.b === ids[j]) || (x.b === ids[i] && x.a === ids[j])); grid += `<td>${a ? asym(a.asp) : ''}</td>`; } grid += '</tr>'; }
    grid += '</table></div>';
    body = `<div class="card"><h2>Аспектарій</h2>${grid}</div><div class="card"><h2>Список (${all.length})</h2>${aspectsTable(all, '', '')}</div>`;
  } else if (t === 'tech') {
    body = techHTML(c, ch);
  } else if (t === 'reloc') {
    body = relocHTML(c, ch);
  } else if (t === 'text') {
    body = `<div class="card"><h2>Заготовка тлумачення</h2><p class="small muted">Автоматичний конспект за ключовими значеннями; використовуйте як основу для консультації.</p>${interpHTML(ch)}</div>`;
  } else if (t === 'time') {
    body = `<div class="card"><h2>Ректифікація: слайдер часу</h2><p class="small muted">Пересувайте час і дивіться, як змінюються ASC, MC і будинки Місяця та планет. Дата й місце — з картки клієнта.</p>
      <div style="display:flex;align-items:baseline;justify-content:space-between"><b id="rt-t" style="font:600 28px var(--serif)">${c.unk ? '12:00' : c.time}</b><span class="muted small">крок 1 хв</span></div>
      <input id="rt" type="range" min="0" max="1439" step="1" value="${(() => { const [h, m] = (c.unk ? '12:00' : c.time).split(':').map(Number); return h * 60 + m; })()}">
      <div id="rt-out" style="margin-top:10px"></div>
      <div style="display:flex;gap:8px;margin-top:8px"><button class="btn sec sm" data-act="rtapply" data-id="${c.id}">Записати цей час клієнту</button></div></div>`;
  } else if (t === 'notes') {
    const cs = (c.consults || []).slice().sort((a, b) => b.date.localeCompare(a.date));
    body = `<div class="card"><h2>Нотатки</h2><label class="f"><textarea id="cl-notes" placeholder="Загальні нотатки про клієнта">${esc(c.notes || '')}</textarea></label></div>
      <div class="h2" style="display:flex;justify-content:space-between;align-items:center;margin:0 4px 8px">Консультації<button class="btn sm" data-act="newconsult" data-id="${c.id}">+ Додати</button></div>
      ${cs.length ? `<div class="list">${cs.map(k => `<div class="row tap chev" data-act="editconsult" data-id="${c.id}" data-k="${k.id}"><div class="grow"><div class="t">${fmtDate(k.date)} · ${esc(k.topic || 'Консультація')}</div><div class="s">${esc((k.notes || '').slice(0, 80))}</div></div>${k.fee ? `<div class="r">${esc(k.fee)}</div>` : ''}</div>`).join('')}</div>` : '<div class="empty">Консультацій ще немає</div>'}`;
  }
  return { title: c.name, sub: `${fmtDate(c.date)}${c.unk ? '' : ' ' + c.time} · ${c.place || ''}`, back: true, right: `<button class="icon-btn" data-act="edit" data-id="${c.id}">Змінити</button>`,
    html: `<div class="seg" id="ct">${tabs.map(([k, n]) => `<button data-act="ctab" data-k="${k}" class="${t === k ? 'on' : ''}">${n}</button>`).join('')}</div>${body}`,
    after(root) {
      if (t === 'chart') { bindWheel(root, ch); bindAspRows(root); }
      if (t === 'asp' || t === 'text' || t === 'tech') bindAspRows(root);
      if (t === 'tech' || t === 'reloc') techBind(root, c, ch);
      if (t === 'notes') { const n = $('#cl-notes'); if (n) n.onchange = () => { c.notes = n.value; save(); toast('Збережено'); }; }
      if (t === 'time') rtBind(c);
    } };
}
function rtBind(c) {
  const sl = $('#rt'), out = $('#rt-out'); if (!sl) return;
  const upd = () => {
    const m = +sl.value, tt = `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; $('#rt-t').textContent = tt;
    const t = A.localToJD(c.date, tt, c.tz, c.off); const ch = A.castChart({ jd: t.jd, lat: +c.lat, lon: +c.lon, hsys: db.settings.hsys, zodiac: db.settings.zodiac, meanNode: db.settings.meanNode });
    const mo = A.getBody(ch, 'moon'), su = A.getBody(ch, 'sun');
    out.innerHTML = `<div class="kv"><div>ASC</div><div>${fmtLon(ch.asc)}</div><div>MC</div><div>${fmtLon(ch.mc)}</div><div>Місяць</div><div>${fmtLon(mo.lon)} · ${mo.house} буд.</div><div>Сонце</div><div>${su.house} буд.</div></div>`;
    sl.dataset.t = tt;
  }; sl.oninput = upd; upd();
}
function viewForecast() {
  const cs = db.clients; const sel = db.ui.fcClient && getClient(db.ui.fcClient) ? db.ui.fcClient : (cs[0] && cs[0].id);
  if (!cs.length) return { title: 'Прогнози', html: `<div class="empty">Додайте клієнта у вкладці «Клієнти», щоб бачити транзити, прогресії й соляри.</div>` };
  const c = getClient(sel), tab = V_STATE.fcTab, ch = natalOf(c);
  const tabs = [['transits', 'Транзити'], ['prog', 'Прогресії'], ['arc', 'Дирекції'], ['sr', 'Соляр'], ['lunar', 'Місячні'], ['year', 'Рік']];
  const dt = db.ui.fcDate || todayStr();
  let body = '';
  const dateInput = `<div class="two"><label class="f">Дата<input id="fc-d" type="date" value="${dt}"></label><label class="f">Клієнт<select id="fc-c">${cs.map(x => `<option value="${x.id}" ${x.id === sel ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label></div>`;
  const tzc = db.settings.loc.tz;
  if (tab === 'transits') {
    const to = db.ui.fcTo || addDays(dt, 60);
    const hits = A.transitHits(ch, A.localToJD(dt, '00:00', tzc).jd, A.localToJD(to, '23:59', tzc).jd, { moon: db.settings.transitMoon && (new Date(to) - new Date(dt)) <= 40 * 864e5, aspects: db.ui.fcAsp || ['conj', 'opp', 'tri', 'sq', 'sex'], targets: ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'node'].concat(c.unk ? [] : ['asc', 'mc']), transiting: db.ui.fcSlow ? ['jupiter', 'saturn', 'uranus', 'neptune', 'pluto'] : (db.settings.transitMoon ? A.FAST : A.FAST.filter(x => x !== 'moon')) });
    const tr = bodyTr(A.localToJD(dt, '12:00', tzc).jd);
    let rows = ''; let lastDay = '';
    for (const h of hits) { const lt = A.jdToLocal(h.jd, tzc); const day = `${lt.d} ${D.MONTHS_GEN[lt.m - 1]} ${lt.y}`;
      if (day !== lastDay) { rows += `<div class="h2" style="margin:14px 4px 6px">${D.WD[lt.wd]}, ${day}</div>`; lastDay = day; }
      rows += `<div class="list" style="margin-bottom:6px"><div class="row tap" data-act="hit" data-i="${hits.indexOf(h)}"><div class="grow"><div class="t">${gl(h.body)} ${asym(h.asp)} ${gl(h.target)} <span class="muted small">${pname(h.body)} ${D.ASPECT_INFO[h.asp][0].toLowerCase()} ${pname(h.target)}${h.retro ? ' (R)' : ''}</span></div><div class="s">${pad(lt.h)}:${pad(lt.mi)} · ${fmtLon(h.lon)}</div></div></div></div>`; }
    window.__hits = hits;
    body = `${dateInput}<div class="two"><label class="f">До<input id="fc-to" type="date" value="${to}"></label><div style="display:flex;gap:6px;align-items:flex-end;margin-bottom:12px;flex-wrap:wrap"><button class="btn sec sm" data-act="rng" data-n="7">7д</button><button class="btn sec sm" data-act="rng" data-n="30">30д</button><button class="btn sec sm" data-act="rng" data-n="90">3міс</button><button class="btn sec sm" data-act="rng" data-n="365">рік</button></div></div>
    <div class="chips" style="margin-bottom:10px"><button class="chip ${db.ui.fcSlow ? 'acc' : ''}" data-act="fslow">Лише повільні (♃–♇)</button><button class="chip ${db.settings.transitMoon ? 'acc' : ''}" data-act="fmoon">З Місяцем (≤40 дн.)</button><button class="chip ${(db.ui.fcAsp || []).includes('qcx') ? 'acc' : ''}" data-act="fminor">+ мінорні</button></div>
    <div class="card"><h2>Транзитна карта на ${fmtDate(dt)} 12:00 (${esc(db.settings.loc.name)}) навколо натальної</h2>${transitBiwheel(ch, dt)}</div>
    <div class="card"><h2>Небо на ${fmtDate(dt)} (12:00)</h2>${tr.html}</div>
    <div class="h2" style="margin:8px 4px">Точні транзити до натальної (${hits.length})</div>${rows || '<div class="empty">Немає точних аспектів за обраними фільтрами</div>'}`;
  } else if (tab === 'prog') {
    const tjd = A.localToJD(dt, '12:00', tzc).jd, pc = A.progressedChart(ch, tjd);
    const asp = A.crossAspects(pc, ch, { minor: false, scale: .35, angles: true }, ['sun', 'moon', 'mercury', 'venus', 'mars', 'asc', 'mc'], ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'asc', 'mc', 'node']).filter(a => !(a.a === a.b));
    const pj = A.jd2cal(pc.progJD);
    body = `${dateInput}<div class="card"><h2>Вторинні прогресії на ${fmtDate(dt)} (вік ${ageOn(c, dt)})</h2><p class="small muted">День за рік. Прогресивна дата: ${pj.d}.${pj.m}.${pj.y}. Прогресивний Місяць проходить знак за ≈2,5 року.</p>${wheel(ch, { outer: pc, aspects: asp, aLookup: (a, i) => i === 0 ? A.getBody(pc, a.a) : A.getBody(ch, a.b) })}</div>
    <div class="card"><h2>Позиції прогресій</h2>${planetsTable(pc)}</div>
    <div class="card"><h2>Прогресивні → натальні (орбіс ≤ 1–2°)</h2>${aspectsTable(asp, 'Прогрес.', 'Натал.')}</div>`;
  } else if (tab === 'arc') {
    const tjd = A.localToJD(dt, '12:00', tzc).jd, sa = A.solarArc(ch, tjd);
    const asp = A.crossAspects(sa, ch, { minor: false, scale: .25, angles: true }, ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'asc', 'mc'], ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'asc', 'mc']).filter(a => a.a !== a.b);
    body = `${dateInput}<div class="card"><h2>Дирекції за дугою Сонця</h2><p class="small muted">Дуга: ${sa.arc.toFixed(3)}°. Усі точки зсуваються на цю дугу.</p>${wheel(ch, { outer: sa, aspects: asp, aLookup: (a, i) => i === 0 ? A.getBody(sa, a.a) : A.getBody(ch, a.b), hideOuter: ['node', 'lilith', 'uranus', 'neptune', 'pluto'] })}</div>
    <div class="card"><h2>Дирекції → натал (орбіс ≤ 1–1,5°)</h2>${aspectsTable(asp, 'Дирекція', 'Натал.')}</div>`;
  } else if (tab === 'sr') {
    const yr = +dt.slice(0, 4), useNatalLoc = db.ui.srLoc === 'natal';
    const loc = useNatalLoc ? locOf(c) : db.settings.loc;
    const sr = A.solarReturn(ch, yr, loc), sj = A.jd2cal(sr.jd);
    const asp = A.crossAspects(sr, ch, { minor: false, scale: .7 }, ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'asc', 'mc'], ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'asc', 'mc']);
    body = `${dateInput}<div class="seg"><button data-act="srloc" data-k="here" class="${!useNatalLoc ? 'on' : ''}">Місце: ${esc(db.settings.loc.name)}</button><button data-act="srloc" data-k="natal" class="${useNatalLoc ? 'on' : ''}">За місцем народження</button></div>
    <div class="card"><h2>Соляр ${yr}</h2><p class="small muted">Момент повернення Сонця: <b>${fmtJD(sr.jd, loc.tz, null)}</b> (${esc(loc.tz)}). ASC соляра ${fmtLon(sr.asc)}, MC ${fmtLon(sr.mc)}. Місце — ${useNatalLoc ? 'народження' : esc(db.settings.loc.name)}.</p>${wheel(sr, { aspects: A.chartAspects(sr, { minor: false, scale: .9 }) })}</div>
    <div class="card"><h2>Позиції соляра</h2>${planetsTable(sr)}</div>
    <div class="card"><h2>Соляр ↔ натал</h2>${aspectsTable(asp, 'Соляр', 'Натал.')}</div>`;
  } else if (tab === 'lunar') {
    body = dateInput + lunarReturnsHTML(c, ch, dt);
  } else if (tab === 'year') {
    const yr = +dt.slice(0, 4); const j0 = A.localToJD(`${yr}-01-01`, '00:00', tzc).jd, j1 = A.localToJD(`${yr}-12-31`, '23:59', tzc).jd;
    const hits = A.transitHits(ch, j0, j1, { moon: false, aspects: ['conj', 'opp', 'sq', 'tri', 'sex'], transiting: ['jupiter', 'saturn', 'uranus', 'neptune', 'pluto'], targets: ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'asc', 'mc', 'node'] });
    const by = {}; hits.forEach(h => { const k = `${h.body}|${h.asp}|${h.target}`; (by[k] = by[k] || []).push(h); });
    body = `${dateInput}<div class="card"><h2>Повільні транзити ${yr}</h2><p class="small muted">Групи: кілька точних проходів через ретроградність.</p>${Object.values(by).map(g => `<div class="pl-line"><span style="flex:1">${gl(g[0].body)} ${asym(g[0].asp)} ${gl(g[0].target)} <b>${pname(g[0].body)} ${D.ASPECT_INFO[g[0].asp][0].toLowerCase()} ${pname(g[0].target)}</b><br><span class="small muted">${g.map(h => fmtJD(h.jd, tzc, null, { noTime: true, year: false })).join(' · ')}</span></span></div>`).join('') || '<p class="muted">Немає</p>'}</div>
    <div class="card"><h2>Затемнення ${yr}</h2>${A.lunations(j0, j1).filter(x => x.eclipse).map(e => `<div class="pl-line"><span style="flex:1"><b>${fmtJD(e.jd, tzc, null, { noTime: true, year: false })}</b> · ${D.ECLIPSE_NAME[e.eclipse]}<br><span class="small muted">${fmtLon(e.lon)} ${(() => { const ha = ch.unk ? '' : '· у натальному ' + A.houseOf(e.lon, ch.cusps) + ' будинку'; return ha; })()}</span></span></div>`).join('') || '<p class="muted">Немає</p>'}</div>
    <div class="card"><h2>Ретроградності та інгреси повільних</h2>${yearEvents(j0, j1, tzc)}</div>`;
  }
  return { title: 'Прогнози', sub: c.name, html: `<div class="seg">${tabs.map(([k, n]) => `<button data-act="ftab" data-k="${k}" class="${tab === k ? 'on' : ''}">${n}</button>`).join('')}</div>${body}`, after(root) {
    const d = $('#fc-d'); if (d) d.onchange = e => { db.ui.fcDate = e.target.value || todayStr(); if (tab === 'transits') db.ui.fcTo = addDays(db.ui.fcDate, 60); save(); render(); };
    const cc = $('#fc-c'); if (cc) cc.onchange = e => { db.ui.fcClient = e.target.value; save(); render(); };
    const to = $('#fc-to'); if (to) to.onchange = e => { db.ui.fcTo = e.target.value; save(); render(); };
    if (tab === 'prog' || tab === 'arc' || tab === 'sr') bindAspRows(root);
    root.querySelectorAll('.wheel').forEach(w => { }); const wd = root.querySelector('.wheel'); if (wd && tab === 'prog') bindWheel(root, ch, A.progressedChart(ch, A.localToJD(dt, '12:00', tzc).jd));
    if (wd && tab === 'sr') bindWheel(root, A.solarReturn(ch, +dt.slice(0, 4), db.ui.srLoc === 'natal' ? locOf(c) : db.settings.loc));
  } };
}
function bodyTr(jd) {
  const rows = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'node'].map(id => { const p = A.bodyPos(id, jd), sp = A.speedOf(id, jd), sg = Math.floor(p.lon / 30); return `<span class="chip" style="display:inline-flex;gap:4px">${gl(id)} ${fmtLon(p.lon)}${sp < 0 && id !== 'node' ? '<b class="hard"> R</b>' : ''}</span>`; });
  return { html: `<div class="chips">${rows.join('')}</div>` };
}
function yearEvents(j0, j1, tz) {
  const ev = []; ['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'].forEach(id => { A.scanStations(id, j0, j1).forEach(e => ev.push({ jd: e.jd, t: `${gl(id)} ${pname(id)} — станція ${e.type === 'retro' ? 'ретроград' : 'директ'}, ${fmtLon(e.lon)}` })); });
  ['jupiter', 'saturn', 'uranus', 'neptune', 'pluto'].forEach(id => { A.scanSigns(id, j0, j1).forEach(e => ev.push({ jd: e.jd, t: `${gl(id)} ${pname(id)} входить ${D.SIGN_LOC[e.sign].replace(/^(в|у) /, 'до знаку ')}${e.retro ? ' (ретро)' : ''}` })); });
  ev.sort((a, b) => a.jd - b.jd); return ev.map(e => `<div class="pl-line"><span style="width:92px;flex:none" class="muted small">${fmtJD(e.jd, tz, null, { noTime: true, year: false })}</span><span style="flex:1">${e.t}</span></div>`).join('') || '<p class="muted">Немає</p>';
}

/* ---- Небо ---- */
function skyChart(jd) { const L = db.settings.loc; return A.castChart({ jd, lat: L.lat, lon: L.lon, hsys: db.settings.hsys, zodiac: db.settings.zodiac, meanNode: db.settings.meanNode }); }
function phaseGlyph(el) { const e = (el % 360 + 360) % 360; return e < 22.5 || e >= 337.5 ? '●' : e < 67.5 ? '☽' : e < 112.5 ? '◑' : e < 157.5 ? '◔' : e < 202.5 ? '○' : e < 247.5 ? '◕' : e < 292.5 ? '◐' : '☾'; }
function moonInfo(jd) { const el = A.norm360(A.lonOf('moon', jd) - A.lonOf('sun', jd)); const ill = (1 - Math.cos(el * Math.PI / 180)) / 2; const names = ['Новий місяць', 'Молодий місяць', 'Перша чверть', 'Прибуваючий', 'Повня', 'Спадаючий', 'Остання чверть', 'Старий місяць']; return { el, ill, name: names[Math.floor((el + 22.5) % 360 / 45)], day: el / 12.19 + 1 }; }
function skyEventsForDay(dateStr, tz, o) {
  const j0 = A.localToJD(dateStr, '00:00', tz).jd, j1 = A.localToJD(addDays(dateStr, 1), '00:00', tz).jd; const ev = [];
  A.lunations(j0, j1).forEach(l => ev.push({ jd: l.jd, t: `${D.PHASE_NAME[l.phase]} ${fmtLon(l.lon)}${l.eclipse ? ' · <b class="hard">' + D.ECLIPSE_NAME[l.eclipse] + '</b>' : ''}` }));
  ['sun', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'moon'].forEach(id => A.scanSigns(id, j0, j1).forEach(e => ev.push({ jd: e.jd, t: `${gl(id)} ${pname(id)} ${id === 'moon' ? 'у ' : 'ingress → '}${D.SIGN_NAMES[e.sign]} <span class="g">${SG(e.sign)}</span>${e.retro ? ' (ретро)' : ''}` })));
  ['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'].forEach(id => A.scanStations(id, j0, j1).forEach(e => ev.push({ jd: e.jd, t: `${gl(id)} ${pname(id)} — станція ${e.type === 'retro' ? 'ретроград' : 'директ'}` })));
  const ids = ['sun', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'].concat(db.settings.transitMoon || o && o.moon ? ['moon'] : []);
  const steps = []; for (let t = j0; t <= j1 + 0.25; t += 0.25) steps.push(t);
  const L = {}; ids.forEach(id => L[id] = steps.map(t => A.lonOf(id, t)));
  for (let i = 0; i < ids.length; i++) for (let k = i + 1; k < ids.length; k++) for (const ang of [0, 60, 90, 120, 180]) for (const AA of (ang === 0 || ang === 180 ? [ang] : [ang, 360 - ang])) {
    const g = n => A.norm180(L[ids[i]][n] - L[ids[k]][n] - AA);
    for (let n = 0; n < steps.length - 1; n++) { const g0 = g(n), g1 = g(n + 1); if (Math.abs(g0) < 25 && Math.abs(g1) < 25 && (g0 < 0) !== (g1 < 0)) { const tt = A.bisect(x => A.norm180(A.lonOf(ids[i], x) - A.lonOf(ids[k], x) - AA), steps[n], steps[n + 1], 30); if (tt >= j0 && tt < j1) ev.push({ jd: tt, t: `${gl(ids[i])} ${asym(ang === 0 ? 'conj' : ang === 60 ? 'sex' : ang === 90 ? 'sq' : ang === 120 ? 'tri' : 'opp')} ${gl(ids[k])} <span class="muted small">${pname(ids[i])} ${D.ASPECT_INFO[ang === 0 ? 'conj' : ang === 60 ? 'sex' : ang === 90 ? 'sq' : ang === 120 ? 'tri' : 'opp'][0].toLowerCase()} ${pname(ids[k])}</span>` }); } }
  }
  const v = A.moonVoC(j0 + 0.5); const vs = v.start, ve = v.end; if (ve >= j0 && vs < j1) ev.push({ jd: Math.max(vs, j0), t: `☽ Місяць без курсу <span class="muted small">до ${fmtJD(ve, tz, null, { year: false })}${v.lastAspect ? ' · останній аспект: ' + pname(v.lastAspect.body) + ' ' + v.lastAspect.angle + '°' : ''}</span>` });
  const v2 = A.moonVoC(j0 + 0.01); if (v2.start !== v.start && v2.end >= j0 && v2.start < j1) ev.push({ jd: Math.max(v2.start, j0), t: `☽ Місяць без курсу <span class="muted small">до ${fmtJD(v2.end, tz, null, { year: false })}</span>` });
  return ev.sort((a, b) => a.jd - b.jd);
}
function viewSky() {
  const tab = V_STATE.skyTab, tz = db.settings.loc.tz, L = db.settings.loc;
  const dt = db.ui.skyDate || todayStr(); const tm = db.ui.skyTime || (() => { const n = new Date(); return `${pad(n.getHours())}:${pad(n.getMinutes())}`; })();
  const tabs = [['now', 'Зараз'], ['cal', 'Календар'], ['eph', 'Ефемериди'], ['hours', 'Години']];
  let body = '';
  const loc = `<div class="chips" style="margin-bottom:10px"><button class="chip acc" data-act="pickloc">📍 ${esc(L.name)}</button><span class="chip">${esc(tz)}</span></div>`;
  if (tab === 'now') {
    const t = A.localToJD(dt, tm, tz), ch = skyChart(t.jd), mi = moonInfo(t.jd), voc = A.moonVoC(t.jd);
    const asp = A.chartAspects(ch, { minor: false, scale: .6 }).filter(a => !['asc', 'mc'].includes(a.a));
    body = `${loc}<div class="two"><label class="f">Дата<input id="sk-d" type="date" value="${dt}"></label><label class="f">Час<input id="sk-t" type="time" value="${tm}"></label></div>
    <div class="card"><h2>Небо над ${esc(L.name)}</h2>${wheel(ch, { aspects: asp })}</div>
    <div class="card"><h2>Місяць</h2><div class="kv"><div>Фаза</div><div><span class="g" style="font-size:20px">${phaseGlyph(mi.el)}</span> ${mi.name}, ${Math.round(mi.ill * 100)}%</div><div>Місячний день</div><div>≈ ${Math.floor(mi.day)}-й (від фази, спрощено)</div><div>Знак</div><div>${fmtLon(A.getBody(ch, 'moon').lon)}</div><div>Без курсу</div><div>${voc.active ? '<b class="hard">так</b>' : 'ні'}, ${fmtJD(voc.start, tz, null, { year: false })} → ${fmtJD(voc.end, tz, null, { year: false })}</div></div></div>
    <div class="card"><h2>Позиції</h2>${planetsTable(ch)}</div>
    <div class="card"><h2>Аспекти між планетами</h2>${aspectsTable(asp, '', '')}</div>`;
  } else if (tab === 'cal') {
    const mo = V_STATE.calMonth || dt.slice(0, 7); const [y, m] = mo.split('-').map(Number);
    const first = new Date(Date.UTC(y, m - 1, 1)), dim = new Date(Date.UTC(y, m, 0)).getUTCDate(); const off = (first.getUTCDay() + 6) % 7;
    const j0 = A.localToJD(`${mo}-01`, '00:00', tz).jd, j1 = A.localToJD(addDays(`${mo}-${pad(dim)}`, 1), '00:00', tz).jd;
    const lun = A.lunations(j0, j1), byDay = {}; lun.forEach(l => { const t = A.jdToLocal(l.jd, tz); (byDay[t.d] = byDay[t.d] || []).push(l); });
    let cells = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'].map(x => `<div class="dow">${x}</div>`).join(''); for (let i = 0; i < off; i++) cells += '<div></div>';
    for (let d = 1; d <= dim; d++) {
      const ds = `${mo}-${pad(d)}`, jn = A.localToJD(ds, '12:00', tz).jd, ms = Math.floor(A.lonOf('moon', jn) / 30) % 12, ls = byDay[d] || [];
      const ph = ls[0] ? (ls[0].phase === 0 ? '●' : ls[0].phase === 180 ? '○' : ls[0].phase === 90 ? '◐' : '◑') : ''; const ec = ls.find(l => l.eclipse);
      cells += `<div class="day ${ds === todayStr() ? 'today' : ''} ${V_STATE.calSel === ds ? 'sel' : ''}" data-act="day" data-d="${ds}"><span>${d}</span><span class="mg">${SG(ms)}</span><span class="ph">${ph}</span>${ec ? '<span class="ec">★</span>' : ''}</div>`;
    }
    const slow = []; ['sun', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'].forEach(id => { A.scanSigns(id, j0, j1).forEach(e => slow.push({ jd: e.jd, t: `${gl(id)} ${pname(id)} → ${D.SIGN_NAMES[e.sign]} <span class="g">${SG(e.sign)}</span>${e.retro ? ' (ретро)' : ''}` })); A.scanStations(id, j0, j1).forEach(e => slow.push({ jd: e.jd, t: `${gl(id)} ${pname(id)} — станція ${e.type === 'retro' ? 'ретроград' : 'директ'}` })); });
    lun.forEach(l => slow.push({ jd: l.jd, t: `<b>${D.PHASE_NAME[l.phase]}</b> ${fmtLon(l.lon)}${l.eclipse ? ' · <b class="hard">' + D.ECLIPSE_NAME[l.eclipse] + '</b>' : ''}` })); slow.sort((a, b) => a.jd - b.jd);
    body = `${loc}<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px"><button class="icon-btn" data-act="calm" data-n="-1">‹</button><b style="font:600 18px var(--serif)">${D.MONTHS[m - 1]} ${y}</b><button class="icon-btn" data-act="calm" data-n="1">›</button></div>
    <div class="grid7" style="margin-bottom:12px">${cells}</div><p class="small muted">Знак у клітинці — Місяць о 12:00; ●/○ — новий місяць / повня, ◐ ◑ — чверті; ★ — затемнення.</p>
    <div class="card"><h2>Події місяця</h2>${slow.map(e => `<div class="pl-line"><span class="muted small" style="width:88px;flex:none">${fmtJD(e.jd, tz, null, { year: false })}</span><span style="flex:1">${e.t}</span></div>`).join('')}</div>`;
  } else if (tab === 'eph') {
    body = ephemerisHTML();
  } else if (tab === 'hours') {
    const j0 = A.localToJD(dt, '00:00', tz).jd, wd = A.jdToLocal(j0 + 0.5, tz).wd;
    const rs = A.riseSet(j0 - 0.0, L.lat, L.lon, 'sun'), rs2 = A.riseSet(j0 + 1, L.lat, L.lon, 'sun');
    const jn = A.localToJD(dt, tm, tz).jd; let hrs = [];
    if (rs.rise && rs.set && rs2.rise) hrs = A.planetaryHours(rs.rise, rs.set, rs2.rise, wd);
    body = `${loc}<label class="f">Дата<input id="sk-d" type="date" value="${dt}"></label>
    <div class="card"><h2>${D.WD[wd]} — день ${pname(A.DAY_RULER[wd])}</h2>${rs.rise ? `<div class="kv"><div>Схід Сонця</div><div>${fmtJD(rs.rise, tz, null, { noDate: true })}</div><div>Захід Сонця</div><div>${fmtJD(rs.set, tz, null, { noDate: true })}</div><div>Місяць</div><div>${(() => { const mr = A.riseSet(j0, L.lat, L.lon, 'moon'); return `${mr.rise ? fmtJD(mr.rise, tz, null, { noDate: true }) : '—'} / ${mr.set ? fmtJD(mr.set, tz, null, { noDate: true }) : '—'}`; })()}</div></div>` : '<p class="muted">Сонце не сходить/не заходить у цю дату для обраної широти</p>'}</div>
    ${hrs.length ? `<div class="card"><h2>Планетарні години</h2>${hrs.map(h => `<div class="pl-line" style="${jn >= h.start && jn < h.end ? 'background:color-mix(in srgb,var(--accent) 12%,transparent);border-radius:8px' : ''}"><span class="muted small" style="width:96px;flex:none">${fmtJD(h.start, tz, null, { noDate: true })}–${fmtJD(h.end, tz, null, { noDate: true })}</span><span class="gl">${gl(h.ruler)}</span><span style="flex:1">${pname(h.ruler)} ${h.day ? '' : '<span class="chip">ніч</span>'}</span></div>`).join('')}</div>` : ''}
    <div class="card"><h2>Події дня</h2>${skyEventsForDay(dt, tz).map(e => `<div class="pl-line"><span class="muted small" style="width:48px;flex:none">${fmtJD(e.jd, tz, null, { noDate: true })}</span><span style="flex:1">${e.t}</span></div>`).join('') || '<p class="muted">Немає</p>'}</div>`;
  }
  return { title: 'Небо', sub: 'Ефемериди, місяць, календар', html: `<div class="seg">${tabs.map(([k, n]) => `<button data-act="stab" data-k="${k}" class="${tab === k ? 'on' : ''}">${n}</button>`).join('')}</div>${body}`, after(root) {
    const d = $('#sk-d'); if (d) d.onchange = e => { db.ui.skyDate = e.target.value || todayStr(); save(); render(); };
    const t = $('#sk-t'); if (t) t.onchange = e => { db.ui.skyTime = e.target.value; save(); render(); };
    const w = root.querySelector('.wheel'); if (w) bindWheel(root, skyChart(A.localToJD(dt, tm, tz).jd)); bindAspRows(root);
  } };
}
function pickLocSheet(done) {
  const sh = sheet(`<h3 style="font:600 18px var(--serif);margin:0 0 8px">Місце для неба й прогнозів</h3><label class="f"><input id="lc-q" type="search" placeholder="Знайти місто" autocomplete="off"></label><div class="list" id="lc-list" style="max-height:48vh;overflow:auto"></div>
  <div class="two"><label class="f">Широта<input id="lc-lat" inputmode="text" value="${db.settings.loc.lat}"></label><label class="f">Довгота<input id="lc-lon" inputmode="text" value="${db.settings.loc.lon}"></label></div><label class="f">Часовий пояс<input id="lc-tz" value="${esc(db.settings.loc.tz)}" autocapitalize="off"></label><button class="btn" id="lc-ok" style="width:100%">Застосувати</button>`);
  const draw = () => { const q = $('#lc-q', sh).value.trim().toLowerCase(); const L = D.CITIES.filter(c => !q || c.name.toLowerCase().includes(q)).slice(0, 60); $('#lc-list', sh).innerHTML = L.map(c => `<div class="row tap" data-n="${esc(c.name)}"><div class="grow"><div class="t">${esc(c.name)}</div><div class="s">${c.cc} · ${esc(c.tz)}</div></div></div>`).join(''); };
  draw(); $('#lc-q', sh).oninput = draw;
  $('#lc-list', sh).onclick = e => { const r = e.target.closest('[data-n]'); if (!r) return; const c = D.CITIES.find(x => x.name === r.dataset.n); db.settings.loc = { name: c.name, lat: c.lat, lon: c.lon, tz: c.tz }; save(); sh.close(); render(); };
  $('#lc-ok', sh).onclick = () => { const la = parseCoord($('#lc-lat', sh).value), lo = parseCoord($('#lc-lon', sh).value); if (isNaN(la) || isNaN(lo)) return toast('Перевірте координати'); db.settings.loc = { name: 'Власне місце', lat: la, lon: lo, tz: $('#lc-tz', sh).value || 'UTC' }; save(); sh.close(); render(); };
}

/* ---- Синастрія ---- */
function viewSyn() {
  const cs = db.clients; if (cs.length < 2) return { title: 'Синастрія', html: `<div class="empty">Для синастрії потрібно щонайменше двоє клієнтів у базі.</div>` };
  const a = getClient(db.ui.synA) || cs[0], b = getClient(db.ui.synB) || cs[1]; const tab = db.ui.synTab || 'cross';
  const opts = id => cs.map(x => `<option value="${x.id}" ${x.id === id ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
  const cA = natalOf(a), cB = natalOf(b);
  const tabs = [['cross', 'Аспекти'], ['comp', 'Композит'], ['dav', 'Девісон'], ['over', 'Будинки']];
  let body = '';
  const personal = ['sun', 'moon', 'mercury', 'venus', 'mars', 'asc', 'mc'];
  if (tab === 'cross') {
    const all = A.crossAspects(cA, cB, { minor: false, scale: .8 }), key = all.filter(x => personal.includes(x.a) && personal.includes(x.b));
    const soft = all.filter(x => ['tri', 'sex'].includes(x.asp)).length, hard = all.filter(x => ['sq', 'opp'].includes(x.asp)).length, con = all.filter(x => x.asp === 'conj').length;
    body = `<div class="card"><h2>Біколесо</h2>${wheel(cA, { outer: cB, aspects: all.filter(x => x.orb < 4), aLookup: (x, i) => i === 0 ? A.getBody(cA, x.a) : A.getBody(cB, x.b), hideOuter: ['node', 'lilith'] })}<div class="chips"><span class="chip">Внутрішнє: ${esc(a.name)}</span><span class="chip acc">Зовнішнє: ${esc(b.name)}</span></div></div>
    <div class="card"><h2>Баланс</h2><div class="chips"><span class="chip soft">гармонійних ${soft}</span><span class="chip bad">напружених ${hard}</span><span class="chip">з’єднань ${con}</span></div><p class="small muted" style="margin-top:8px">Лише кількісна орієнтація. Значення має кожен аспект у контексті обох карт.</p></div>
    <div class="card"><h2>Ключові зв’язки (особисті планети й осі)</h2>${aspectsTable(key, esc(a.name.split(' ')[0]), esc(b.name.split(' ')[0]))}</div>
    <div class="card"><h2>Усі міжкартові аспекти (${all.length})</h2>${aspectsTable(all, esc(a.name.split(' ')[0]), esc(b.name.split(' ')[0]))}</div>`;
  } else if (tab === 'comp') {
    const cp = A.composite(cA, cB); const asp = A.chartAspects(cp, { minor: false, scale: .8 }).filter(x => !['asc', 'mc'].includes(x.a));
    body = `<div class="card"><h2>Композитна карта (середні точки)</h2>${wheel(cp, { aspects: asp, keepHouses: true })}</div><div class="card"><h2>Позиції</h2>${planetsTable(cp)}</div><div class="card"><h2>Аспекти композита</h2>${aspectsTable(asp, '', '')}</div>`;
  } else if (tab === 'dav') {
    const dv = A.davison(cA, cB, db.settings.hsys, db.settings.zodiac), asp = A.chartAspects(dv, { minor: false, scale: .8 });
    body = `<div class="card"><h2>Карта Девісона</h2><p class="small muted">Середній момент часу та місця: ${fmtJD(dv.jd, 'UTC', null)} UTC, ${fmtCoord(dv.lat, dv.lon)}.</p>${wheel(dv, { aspects: asp })}</div><div class="card"><h2>Позиції</h2>${planetsTable(dv)}</div>`;
  } else if (tab === 'over') {
    const ov = (X, Y, nX, nY) => `<div class="card"><h2>Планети ${esc(nY)} у будинках ${esc(nX)}</h2>${['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn'].map(id => `<div class="pl-line"><span class="gl">${gl(id)}</span><span style="flex:1">${pname(id)} → <b>${X.unk ? '—' : A.houseOf(A.getBody(Y, id).lon, X.cusps)} буд.</b> <span class="muted small">${X.unk ? '' : D.HOUSE_KW[A.houseOf(A.getBody(Y, id).lon, X.cusps) - 1].split(',')[0]}</span></span></div>`).join('')}</div>`;
    body = ov(cA, cB, a.name, b.name) + ov(cB, cA, b.name, a.name);
  }
  return { title: 'Синастрія', sub: `${a.name} · ${b.name}`, html: `<div class="two"><label class="f">Перша особа<select id="sy-a">${opts(a.id)}</select></label><label class="f">Друга особа<select id="sy-b">${opts(b.id)}</select></label></div><div class="seg">${tabs.map(([k, n]) => `<button data-act="syt" data-k="${k}" class="${tab === k ? 'on' : ''}">${n}</button>`).join('')}</div>${body}`, after(root) {
    $('#sy-a').onchange = e => { db.ui.synA = e.target.value; save(); render(); }; $('#sy-b').onchange = e => { db.ui.synB = e.target.value; save(); render(); }; bindAspRows(root);
    const w = root.querySelector('.wheel'); if (w && tab === 'cross') bindWheel(root, cA, cB);
  } };
}

/* ---- Ще ---- */
function viewMore(p) {
  const cur = cur_s(); const s = p.s;
  if (s === 'menu') return { title: 'Ще', html: `<div class="list">
    <div class="row tap chev" data-act="go" data-s="quick"><div class="grow"><div class="t">Швидка карта</div><div class="s">Розрахунок без збереження в базу</div></div></div>
    <div class="row tap chev" data-act="go" data-s="import"><div class="grow"><div class="t">Імпорт із Zet 9 / CSV / текст</div><div class="s">Перенесення клієнтів</div></div></div>
    <div class="row tap chev" data-act="go" data-s="export"><div class="grow"><div class="t">Експорт і резервна копія</div><div class="s">JSON, CSV (для Zet), текст</div></div></div>
    <div class="row tap chev" data-act="go" data-s="verify"><div class="grow"><div class="t">Перевірка точності та звірка із Zet 9</div><div class="s">Еталони Swiss Ephemeris, порівняння ваших даних</div></div></div>
    <div class="row tap chev" data-act="go" data-s="settings"><div class="grow"><div class="t">Налаштування</div><div class="s">Будинки, зодіак, орбіси, тема</div></div></div>
    <div class="row tap chev" data-act="go" data-s="about"><div class="grow"><div class="t">Про застосунок і точність</div><div class="s">Що рахується і як перевірено</div></div></div></div>
    <div class="card"><h2>Встановлення на iPhone</h2><p class="small">Відкрийте сторінку в Safari → кнопка «Поділитися» → «На початковий екран». Застосунок відкриватиметься на весь екран, а дані зберігатимуться на цьому пристрої.</p></div>` };
  if (s === 'settings') return viewSettings();
  if (s === 'import') return viewImport();
  if (s === 'export') return viewExport();
  if (s === 'quick') return viewQuick();
  if (s === 'about') return { title: 'Про застосунок', back: true, html: aboutHTML() };
  if (s === 'verify') return viewVerify();
  return { title: '', html: '' };
}
function cur_s() { return cur().s; }
function viewSettings() {
  const s = db.settings;
  return { title: 'Налаштування', back: true, html: `<div class="card">
  <label class="f">Система будинків<select id="s-h">${Object.entries(A.HOUSE_SYSTEMS).map(([k, v]) => `<option value="${k}" ${s.hsys === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
  <label class="f">Зодіак<select id="s-z"><option value="trop" ${s.zodiac === 'trop' ? 'selected' : ''}>Тропічний</option><option value="lahiri" ${s.zodiac === 'lahiri' ? 'selected' : ''}>Сидеричний (Лахірі)</option><option value="fagan" ${s.zodiac === 'fagan' ? 'selected' : ''}>Сидеричний (Фаган-Бредлі)</option></select></label>
  <label class="chk"><input id="s-n" type="checkbox" ${s.meanNode ? 'checked' : ''}> Середній вузол (замість істинного)</label>
  <label class="chk"><input id="s-m" type="checkbox" ${s.minor ? 'checked' : ''}> Показувати мінорні аспекти</label>
  <label class="f" style="margin-top:10px">Орбіси: ×<span id="s-ov">${s.orbScale.toFixed(2)}</span><input id="s-o" type="range" min="0.4" max="1.5" step="0.05" value="${s.orbScale}"></label>
  <label class="f">Тема<select id="s-t"><option value="auto" ${s.theme === 'auto' ? 'selected' : ''}>Як у системі</option><option value="light" ${s.theme === 'light' ? 'selected' : ''}>Світла</option><option value="dark" ${s.theme === 'dark' ? 'selected' : ''}>Темна</option></select></label>
  <button class="btn sec" data-act="pickloc" style="width:100%">Поточне місце: ${esc(s.loc.name)} — змінити</button></div>
  <div class="card"><h2>Орбіси аспектів, °</h2><div class="two">${A.ASPECTS.map(a => `<label class="f">${a.sym} ${D.ASPECT_INFO[a.id][0]}<input class="orb" data-id="${a.id}" inputmode="decimal" value="${(s.orbs && s.orbs[a.id] != null) ? s.orbs[a.id] : a.orb}"></label>`).join('')}</div></div>`, after() {
    const ch = (id, fn) => { $('#' + id).onchange = e => { fn(e.target); save(); chartCache.clear(); applyTheme(); render(); }; };
    ch('s-h', t => s.hsys = t.value); ch('s-z', t => s.zodiac = t.value); ch('s-n', t => s.meanNode = t.checked); ch('s-m', t => s.minor = t.checked); ch('s-t', t => s.theme = t.value);
    $('#s-o').oninput = e => { $('#s-ov').textContent = (+e.target.value).toFixed(2); }; $('#s-o').onchange = e => { s.orbScale = +e.target.value; save(); render(); };
    document.querySelectorAll('.orb').forEach(i => i.onchange = () => { s.orbs = s.orbs || {}; const v = parseFloat(i.value.replace(',', '.')); if (!isNaN(v)) { s.orbs[i.dataset.id] = v; A.DEFAULT_ORBS[i.dataset.id] = v; save(); toast('Орбіс збережено'); } });
  } };
}
function aboutHTML() {
  return `<div class="card"><h2>Що вміє</h2><ul class="tx"><li>База клієнтів: дані народження, часовий пояс із урахуванням історичних змін, надійність часу (Родден), нотатки, консультації.</li><li>Натальна карта: 12 тіл, вузли, Лілит, ASC/MC/DSC/IC, вертекс, Частина Фортуни/Духу; 10 систем будинків; тропічний і сидеричний зодіак.</li><li>Аспекти з окремими орбісами, аспектарій, конфігурації (великий тригон, Т-квадрат, йод, великий хрест, стеліум), баланс стихій і хрестів.</li><li>Прогнози: транзити з точними датами, вторинні прогресії, дирекції дугою Сонця, соляр у будь-якому місці, повільні транзити року, затемнення, станції.</li><li>Небо: поточне небо, календар місяця, фази, Місяць без курсу, планетарні години, схід/захід.</li><li>Синастрія: міжкартові аспекти, композит, карта Девісона, накладання будинків.</li><li>Імпорт зі списків Zet 9 (CSV/текст), експорт для резервного копіювання.</li></ul></div>
  <div class="card"><h2>Точність (виміряна)</h2><p class="small">Порівняння з Swiss Ephemeris (astro.com, 10.12.2026 02:47 UT): Сонце −1″, Місяць +3″, Меркурій −3″, Венера −3″, Марс −6″, Юпітер −10″, Сатурн 0″, Уран −1″, Нептун −31″, Плутон −20″, істинний вузол −27″. За 1985 рік (таблиця) відхилення: Сатурн і Плутон до ≈1′, решта ≤0,5′. Карта Ейнштейна: усі планети, ASC, MC, Частина Фортуни збігаються з опублікованими в межах 1′. Для сучасних дат (1800–2050) цього достатньо, щоб градуси й мінути збігалися з Zet 9; в останній мінуті можливі розбіжності на 1′ для Нептуна, Плутона, Сатурна. Поза 1800–2050 точність нижча. Астероїди (Хірон, Церера), нерухомі зірки не рахуються. Детальна самоперевірка — у «Ще → Перевірка точності».</p></div>
  <div class="card"><h2>Дані</h2><p class="small">Усе зберігається лише на цьому пристрої (у пам’яті браузера). Робіть резервну копію у «Ще → Експорт». Якщо очистити дані Safari для сайту, база зникне.</p></div>`;
}
function viewExport() {
  return { title: 'Експорт', back: true, html: `<div class="card"><h2>Резервна копія</h2><p class="small muted">Повна копія всіх клієнтів, консультацій і налаштувань.</p><button class="btn" data-act="exjson" style="width:100%">Показати / зберегти JSON</button></div>
  <div class="card"><h2>Список клієнтів (CSV)</h2><p class="small muted">Ім’я; дата; час; місце; широта; довгота; пояс. Зручно для перенесення в Zet 9, Excel, Numbers.</p><button class="btn sec" data-act="excsv" style="width:100%">Показати / зберегти CSV</button></div>
  <div class="card"><h2>Відновлення</h2><p class="small muted">Вставте JSON резервної копії, щоб відновити базу.</p><button class="btn sec" data-act="restore" style="width:100%">Відновити з JSON</button></div>
  <div class="card"><h2>Небезпечна зона</h2><button class="btn bad" data-act="wipe" style="width:100%">Видалити всі дані</button></div>` };
}
function csvEsc(x) { x = String(x == null ? '' : x); return /[;"\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; }
function exportCSV() { const rows = [['Ім’я', 'Дата', 'Час', 'Місце', 'Широта', 'Довгота', 'Пояс', 'Родден', 'Нотатки']]; db.clients.forEach(c => rows.push([c.name, fmtDate(c.date), c.unk ? '' : c.time, c.place, c.lat, c.lon, c.tz, c.rodden, c.notes])); return '﻿' + rows.map(r => r.map(csvEsc).join(';')).join('\n'); }
function viewImport() {
  return { title: 'Імпорт', back: true, html: `<div class="card"><h2>Вставте список</h2><p class="small muted">Один клієнт на рядок: <b>Ім’я; дата; час; місто</b> (дата 15.06.1985 або 1985-06-15; час 10:30; можна додати широту й довготу). Роздільник — «;», кому або табуляцію. Перший рядок може бути заголовком (Name/Ім’я, Date/Дата, Time/Час, City/Місто, Lat, Lon, TZ). Підходить для експорту списків із Zet 9, Excel, Numbers.</p>
  <label class="f"><textarea id="im-t" style="min-height:160px;font:13px ui-monospace,Menlo,monospace" placeholder="Іван Петренко; 15.06.1985; 10:30; Київ&#10;Марія; 03.11.1990; 22:15; Львів"></textarea></label>
  <button class="btn" data-act="imparse" style="width:100%">Розібрати</button><div id="im-out" style="margin-top:12px"></div></div>` };
}
function parseImport(txt) {
  const lines = txt.replace(/\r/g, '').split('\n').filter(l => l.trim()); if (!lines.length) return [];
  const sepc = [';', '\t', ','].map(s => [s, (lines[0].match(new RegExp(s === '\t' ? '\t' : '\\' + s, 'g')) || []).length]).sort((a, b) => b[1] - a[1])[0];
  const sep = sepc[1] ? sepc[0] : ';';
  const split = l => { const out = []; let cur = '', q = false; for (let i = 0; i < l.length; i++) { const ch = l[i]; if (ch === '"') { if (q && l[i + 1] === '"') { cur += '"'; i++; } else q = !q; } else if (ch === sep && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out.map(x => x.trim()); };
  let head = split(lines[0]).map(x => x.toLowerCase()); const isHead = head.some(h => /(name|ім|фио|ф\.и|дата|date|час|time|місто|city|lat|шир)/.test(h)) && !head.some(h => /\d{1,2}[.\/-]\d{1,2}[.\/-]\d{2,4}/.test(h));
  const idx = { name: 0, date: 1, time: 2, city: 3, lat: 4, lon: 5, tz: 6 };
  if (isHead) { lines.shift(); const f = (re) => head.findIndex(h => re.test(h)); const m = { name: f(/(name|ім|фио|ф\.и|клієнт)/), date: f(/(дата|date|birth|нар)/), time: f(/(час|time)/), city: f(/(місто|місце|city|place|город)/), lat: f(/(lat|шир)/), lon: f(/(lon|довг|долг)/), tz: f(/(tz|пояс|zone|зсув|utc)/) }; Object.keys(m).forEach(k => { if (m[k] >= 0) idx[k] = m[k]; else idx[k] = -1; }); }
  return lines.map(l => {
    const c = split(l), g = k => idx[k] >= 0 ? (c[idx[k]] || '') : ''; const r = { name: g('name'), issues: [] };
    let ds = g('date'), dm = ds.match(/^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})$/) || ds.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); let date = '';
    if (dm) date = dm[1].length === 4 ? `${dm[1]}-${pad(dm[2])}-${pad(dm[3])}` : `${dm[3]}-${pad(dm[2])}-${pad(dm[1])}`; else r.issues.push('дата');
    const tm = g('time').match(/(\d{1,2})[:.](\d{2})/); r.unk = !tm; r.time = tm ? `${pad(tm[1])}:${tm[2]}` : '12:00'; r.date = date;
    const city = g('city'); const q = city.toLowerCase().replace(/[’']/g, '’'); const ct = D.CITIES.find(x => x.name.toLowerCase() === q) || D.CITIES.find(x => q && x.name.toLowerCase().startsWith(q)) || D.CITIES.find(x => q && q.startsWith(x.name.toLowerCase()));
    const la = parseCoord(g('lat')), lo = parseCoord(g('lon')); r.place = city;
    if (!isNaN(la) && !isNaN(lo)) { r.lat = la; r.lon = lo; r.tz = g('tz') && /\//.test(g('tz')) ? g('tz') : (ct ? ct.tz : db.settings.loc.tz); if (!ct && !(g('tz') && /\//.test(g('tz')))) r.issues.push('пояс (взято поточний)'); }
    else if (ct) { r.lat = ct.lat; r.lon = ct.lon; r.tz = ct.tz; r.place = r.place || ct.name; }
    else { r.lat = db.settings.loc.lat; r.lon = db.settings.loc.lon; r.tz = db.settings.loc.tz; r.issues.push('місто не знайдено (поставлено ' + db.settings.loc.name + ')'); }
    if (!r.name) r.issues.push('ім’я'); return r;
  });
}
function viewQuick() {
  const q = db.ui.quick || { name: 'Швидка карта', date: todayStr(), time: '12:00', unk: false, place: db.settings.loc.name, lat: db.settings.loc.lat, lon: db.settings.loc.lon, tz: db.settings.loc.tz, off: '' };
  let res = '';
  if (db.ui.quickRun) { try { const c = Object.assign({ id: 'quick' }, q); const ch = natalOf(c); res = `<div class="card">${wheel(ch, { aspects: A.chartAspects(ch, aspCfg()).filter(a => !['asc', 'mc'].includes(a.a)) })}</div><div class="card"><h2>Позиції</h2>${planetsTable(ch)}</div><div class="card"><h2>Аспекти</h2>${aspectsTable(A.chartAspects(ch, aspCfg()), '', '')}</div><button class="btn sec" data-act="quicksave" style="width:100%">Зберегти як клієнта</button>`; } catch (e) { res = '<div class="warn">Помилка розрахунку</div>'; } }
  return { title: 'Швидка карта', back: true, html: clientForm(Object.assign({ rodden: 'A', notes: '', tags: '' }, q)) + `<button class="btn" data-act="quickrun" style="width:100%;margin-bottom:12px">Розрахувати</button>${res}`, after(root) { const f = $('#f-city'); f.onchange = e => { const x = D.CITIES[+e.target.value]; if (!x) return; $('#f-place').value = x.name; $('#f-lat').value = x.lat; $('#f-lon').value = x.lon; $('#f-tz').value = x.tz; tzInfo(); }; $('#f-unk').onchange = e => { $('#f-time').disabled = e.target.checked; }; ['f-date', 'f-time', 'f-tz', 'f-off'].forEach(i => $('#' + i).addEventListener('input', tzInfo)); tzInfo(); if (res) { const ch = natalOf(Object.assign({ id: 'quick' }, q)); bindWheel(root, ch); bindAspRows(root); } } };
}


/* ---------------- техніки ---------------- */
const rad = Math.PI / 180, TRAD = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn'];
const P10 = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'];
function declOf(b, ch) { const lam = (b.lon + (ch.ayanamsa || 0)) * rad, bet = (b.lat || 0) * rad, e = ch.eps * rad; return Math.asin(Math.sin(bet) * Math.cos(e) + Math.cos(bet) * Math.sin(e) * Math.sin(lam)) / rad; }
const fmtDec = d => `${d >= 0 ? '+' : '−'}${Math.floor(Math.abs(d))}°${pad(Math.round((Math.abs(d) % 1) * 60))}′`;
function techHTML(c, ch) {
  const dt = todayStr(); let h = '';
  // схилення
  const dec = P10.map(id => ({ id, d: declOf(A.getBody(ch, id), ch) }));
  const par = []; for (let i = 0; i < dec.length; i++) for (let j = i + 1; j < dec.length; j++) { const a = dec[i], b = dec[j]; if (Math.abs(a.d - b.d) <= 1) par.push({ a: a.id, b: b.id, t: 'паралель', o: Math.abs(a.d - b.d) }); else if (Math.abs(a.d + b.d) <= 1) par.push({ a: a.id, b: b.id, t: 'контрпаралель', o: Math.abs(a.d + b.d) }); }
  h += `<div class="card"><h2>Схилення</h2><div class="scrollx"><table class="t"><thead><tr><th>Тіло</th><th>Схилення</th><th></th></tr></thead><tbody>${dec.map(x => `<tr><td>${gl(x.id)} ${pname(x.id)}</td><td>${fmtDec(x.d)}</td><td class="small ${Math.abs(x.d) > ch.eps ? 'hard' : 'muted'}">${Math.abs(x.d) > ch.eps ? 'поза межами' : ''}</td></tr>`).join('')}</tbody></table></div>
    <h3 style="margin-top:12px">Паралелі й контрпаралелі (орбіс 1°)</h3>${par.length ? par.map(p => `<div class="pl-line"><span style="flex:1">${gl(p.a)} ${pname(p.a)} — ${gl(p.b)} ${pname(p.b)} <span class="chip">${p.t}</span> <span class="muted small">${p.o.toFixed(2)}°</span></span></div>`).join('') : '<p class="muted small">Немає</p>'}</div>`;
  // середні точки (90° діал)
  const pts = TRAD.concat(['uranus', 'neptune', 'pluto', 'node']).concat(c.unk ? [] : ['asc', 'mc']); const mp = [];
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
    const a = A.getBody(ch, pts[i]), b = A.getBody(ch, pts[j]); const m = A.norm360(a.lon + A.norm180(b.lon - a.lon) / 2);
    for (const x of pts) { if (x === pts[i] || x === pts[j]) continue; let d = ((A.getBody(ch, x).lon - m) % 90 + 90) % 90; d = Math.min(d, 90 - d); if (d <= 1.25) mp.push({ a: pts[i], b: pts[j], x, o: d }); }
  }
  mp.sort((p, q) => p.o - q.o);
  h += `<div class="card"><h2>Середні точки (діал 90°, орбіс 1°15′)</h2>${mp.slice(0, 40).map(m => `<div class="pl-line"><span style="flex:1">${gl(m.a)}/${gl(m.b)} = ${gl(m.x)} <span class="muted small">${pname(m.a)}/${pname(m.b)} = ${pname(m.x)}, орб ${m.o.toFixed(2)}°</span></span></div>`).join('') || '<p class="muted small">Немає</p>'}</div>`;
  // антісції
  const at = P10.concat(c.unk ? [] : ['asc', 'mc']), anti = []; const trop = id => A.getBody(ch, id).lon + (ch.ayanamsa || 0);
  for (const a of at) for (const b of at) { if (a === b) continue; const an = A.norm360(180 - trop(a)), ca = A.norm360(-trop(a)); if (Math.abs(A.norm180(trop(b) - an)) <= 1.5) anti.push({ a, b, t: 'антісцій', o: Math.abs(A.norm180(trop(b) - an)) }); if (Math.abs(A.norm180(trop(b) - ca)) <= 1.5) anti.push({ a, b, t: 'контр-антісцій', o: Math.abs(A.norm180(trop(b) - ca)) }); }
  h += `<div class="card"><h2>Антісції (орбіс 1,5°)</h2>${anti.length ? anti.map(p => `<div class="pl-line"><span style="flex:1">${gl(p.b)} ${pname(p.b)} на ${p.t} ${gl(p.a)} ${pname(p.a)} <span class="muted small">${p.o.toFixed(2)}°</span></span></div>`).join('') : '<p class="muted small">Немає</p>'}</div>`;
  // диспозитори
  const rl = A.MODERN_RULERS; const disp = P10.map(id => ({ id, to: rl[Math.floor(A.getBody(ch, id).lon / 30) % 12] }));
  const fin = []; P10.forEach(id => { let cur = id, seen = []; while (!seen.includes(cur)) { seen.push(cur); cur = rl[Math.floor(A.getBody(ch, cur).lon / 30) % 12]; } const loop = seen.slice(seen.indexOf(cur)); fin.push({ id, loop }); });
  const finals = [...new Set(fin.filter(f => f.loop.length === 1).map(f => f.loop[0]))];
  h += `<div class="card"><h2>Диспозитори</h2>${disp.map(d => `<div class="pl-line"><span style="flex:1">${gl(d.id)} ${pname(d.id)} ${D.SIGN_LOC[Math.floor(A.getBody(ch, d.id).lon / 30) % 12]} → ${gl(d.to)} ${pname(d.to)}${d.to === d.id ? ' <span class="chip acc">у своєму знаку</span>' : ''}</span></div>`).join('')}<p class="small muted" style="margin-top:8px">${finals.length === 1 ? 'Фінальний диспозитор: <b>' + pname(finals[0]) + '</b>.' : finals.length ? 'Фінальні диспозитори: ' + finals.map(pname).join(', ') + '.' : 'Єдиного фінального диспозитора немає: ланцюги замикаються в кільця (взаємні рецепції).'}</p></div>`;
  // профекції
  if (!c.unk) {
    const age = ageOn(c, dt), a0 = Math.floor(ch.asc / 30) % 12; const rows = [];
    for (let k = 0; k < 13; k++) { const ag = age + k, house = ag % 12 + 1, sg = (a0 + ag % 12) % 12, lord = A.RULERS[sg]; rows.push(`<tr class="${k === 0 ? 'cur' : ''}"><td>${ag}</td><td>${house}</td><td>${fmtLon(sg * 30, true).replace(/^0°00′/, '')}</td><td>${gl(lord)} ${pname(lord)}</td></tr>`); }
    const mo = (() => { const bd = c.date.slice(5); const yrS = `${dt.slice(0, 4)}-${bd}`; return Math.max(0, Math.min(11, Math.floor((new Date(dt) - new Date(yrS > dt ? `${+dt.slice(0, 4) - 1}-${bd}` : yrS)) / 864e5 / 30.44))); })();
    const psg = (a0 + age % 12) % 12, msg = (psg + mo) % 12;
    h += `<div class="card"><h2>Річні профекції (від ASC)</h2><p class="small muted">Зараз вік ${age}: профекція в ${age % 12 + 1}-й будинок, знак ${D.SIGN_NAMES[psg]}, управитель року — <b>${pname(A.RULERS[psg])}</b>. Місячна профекція (≈${mo + 1}-й місяць): ${D.SIGN_NAMES[msg]}, управитель — ${pname(A.RULERS[msg])}.</p><div class="scrollx"><table class="t"><thead><tr><th>Вік</th><th>Буд.</th><th>Знак</th><th>Лорд року</th></tr></thead><tbody>${rows.join('')}</tbody></table></div></div>`;
  }
  // гармоніки
  const N = V_STATE.harm || 5;
  h += `<div class="card"><h2>Гармонічна карта</h2><div class="chips" style="margin-bottom:8px">${[2, 3, 4, 5, 7, 8, 9, 11, 12, 16].map(n => `<button class="chip ${n === N ? 'acc' : ''}" data-act="harm" data-n="${n}">H${n}</button>`).join('')}</div>${harmonicWheel(ch, N)}<p class="small muted">Гармоніка ${N}: довготи помножено на ${N}. Кон’юнкції в ній показують ${N}-й клас аспектів (5 = квінтилі, 7 = септили, 9 = ноніли тощо).</p></div>`;
  return h;
}
function harmonicWheel(ch, N) {
  const hb = ch.bodies.filter(b => b.id !== 'snode').map(b => Object.assign({}, b, { lon: A.norm360(b.lon * N), retro: false, speed: 0 }));
  const hc = { bodies: hb, points: [], cusps: [], asc: 0, mc: 0, unk: true };
  const asp = A.chartAspects(hc, { minor: false, scale: .35 }).filter(a => a.asp === 'conj' || a.asp === 'opp');
  return wheel(hc, { aspects: asp }) + `<div class="chips" style="margin-bottom:8px">${asp.filter(a => a.asp === 'conj').map(a => `<span class="chip">${pname(a.a)} ☌ ${pname(a.b)} ${a.orb.toFixed(1)}°</span>`).join('')}</div>`;
}
function relocHTML(c, ch) {
  const idx = V_STATE.reloc == null ? '' : V_STATE.reloc;
  const L = idx === '' ? null : D.CITIES[+idx];
  let h = `<div class="card"><h2>Релокація</h2><p class="small muted">Той самий момент народження, інше місце: змінюються ASC, MC і будинки. Положення планет у знаках не змінюється.</p><label class="f">Нове місце<select id="rl-c"><option value="">— оберіть місто —</option>${D.CITIES.map((x, i) => `<option value="${i}" ${String(i) === String(idx) ? 'selected' : ''}>${esc(x.name)} (${x.cc})</option>`).join('')}</select></label></div>`;
  if (L) {
    const rc = A.castChart({ jd: ch.jd, lat: L.lat, lon: L.lon, hsys: db.settings.hsys, zodiac: db.settings.zodiac, meanNode: db.settings.meanNode });
    h += `<div class="card"><h2>Карта для ${esc(L.name)}</h2>${wheel(rc, { aspects: A.chartAspects(rc, { minor: false, scale: .8 }).filter(a => !['asc', 'mc'].includes(a.a)) })}<div class="chips"><span class="chip acc">ASC ${fmtLon(rc.asc)}</span><span class="chip acc">MC ${fmtLon(rc.mc)}</span><span class="chip">натал: ASC ${fmtLon(ch.asc)}</span></div></div>
    <div class="card"><h2>Будинки планет: натал → ${esc(L.name)}</h2>${P10.map(id => { const n = A.getBody(ch, id).house, r = A.getBody(rc, id).house; return `<div class="pl-line"><span class="gl">${gl(id)}</span><span style="flex:1">${pname(id)}: ${n} → <b>${r}</b> ${n !== r ? '<span class="chip acc">змінився</span>' : ''}</span></div>`; }).join('')}</div>`;
  }
  return h;
}
function techBind(root, c, ch) {
  root.querySelectorAll('[data-act=harm]').forEach(b => b.addEventListener('click', () => { V_STATE.harm = +b.dataset.n; render(); }));
  const rl = $('#rl-c'); if (rl) rl.onchange = e => { V_STATE.reloc = e.target.value; render(); };
}
function lunarReturnsHTML(c, ch, dt) {
  const L = db.settings.loc, tz = L.tz; const m = A.getBody(ch, 'moon'); const natTrop = A.norm360(m.lon + (ch.ayanamsa || 0));
  let t = A.localToJD(dt, '00:00', tz).jd, rows = '', items = [];
  for (let i = 0; i < 13; i++) { const jd = A.findReturn('moon', natTrop, t); const rc = A.castChart({ jd, lat: L.lat, lon: L.lon, hsys: db.settings.hsys, zodiac: db.settings.zodiac, meanNode: db.settings.meanNode }); items.push({ jd, rc }); t = jd + 20; }
  window.__lr = items;
  return `<div class="card"><h2>Місячні повернення (${esc(L.name)})</h2><p class="small muted">Місяць повертається на натальну позицію ${fmtLon(m.lon)} приблизно кожні 27,3 доби. Торкніться рядка, щоб побачити карту повернення.</p></div><div class="list">${items.map((it, i) => `<div class="row tap chev" data-act="lr" data-i="${i}"><div class="grow"><div class="t">${fmtJD(it.jd, tz, null)}</div><div class="s">ASC <span class="g">${SG(Math.floor(it.rc.asc / 30) % 12)}</span> ${fmtLonText(it.rc.asc)} · Місяць у ${A.getBody(it.rc, 'moon').house} буд.</div></div></div>`).join('')}</div>`;
}
function transitBiwheel(ch, dt) {
  const L = db.settings.loc, jd = A.localToJD(dt, '12:00', L.tz).jd; const tc = A.castChart({ jd, lat: L.lat, lon: L.lon, hsys: db.settings.hsys, zodiac: db.settings.zodiac, meanNode: db.settings.meanNode });
  const asp = A.crossAspects(tc, ch, { minor: false, scale: .35, angles: true }, P10.concat(['node']), P10.concat(['node', 'asc', 'mc'])).filter(a => !(a.a === a.b));
  window.__tc = tc; return wheel(ch, { outer: tc, aspects: asp, aLookup: (a, i) => i === 0 ? A.getBody(tc, a.a) : A.getBody(ch, a.b), hideOuter: ['lilith', 'moon'] }) + `<p class="small muted">Внутрішнє коло — натал, зовнішнє — небо на дату (Місяць не показано). Лінії: транзитні аспекти до натального в орбісі ≤ 2–3°.</p>`;
}
function ephemerisHTML() {
  const mo = V_STATE.calMonth || (db.ui.skyDate || todayStr()).slice(0, 7); const [y, m] = mo.split('-').map(Number), dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const ids = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'node'];
  let head = '<tr><th>Дата</th><th>Зор.ч.</th>' + ids.map(i => `<th>${gl(i)}</th>`).join('') + '</tr>', rows = '';
  const z = db.settings.zodiac;
  for (let d = 1; d <= dim; d++) {
    const jd = A.julday(y, m, d, 0), ay = A.ayanamsa(z, jd); const st = A.gmst(jd) / 15; let cells = '';
    for (const id of ids) {
      let lon, sp; if (id === 'node' && db.settings.meanNode) { const T = (jd - 2451545) / 36525; lon = A.norm360(A.meanNode(T) + A.nutation(T).dpsi); sp = -0.053; } else { lon = A.lonOf(id, jd); sp = A.speedOf(id, jd); }
      lon = A.norm360(lon - ay); const sg = Math.floor(lon / 30) % 12, dd = lon - sg * 30; let dg = Math.floor(dd), mm = Math.round((dd - dg) * 60); if (mm === 60) { dg++; mm = 0; }
      cells += `<td>${dg}°${pad(mm)}<span class="g">${SG(sg)}</span>${sp < 0 && id !== 'sun' && id !== 'moon' ? '<b class="hard">R</b>' : ''}</td>`;
    }
    rows += `<tr><td><b>${d}</b></td><td class="muted small">${pad(Math.floor(st))}:${pad(Math.floor((st % 1) * 60))}:${pad(Math.floor(((st * 60) % 1) * 60))}</td>${cells}</tr>`;
  }
  return `<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px"><button class="icon-btn" data-act="calm" data-n="-1">‹</button><b style="font:600 18px var(--serif)">${D.MONTHS[m - 1]} ${y}</b><button class="icon-btn" data-act="calm" data-n="1">›</button></div>
  <p class="small muted">Геоцентричні видимі довготи на 00:00 UT (${z === 'trop' ? 'тропічний' : 'сидеричний'} зодіак, ${db.settings.meanNode ? 'середній' : 'істинний'} вузол). Саме в такому вигляді їх зручно звіряти із ефемеридою Zet 9.</p>
  <div class="card"><div class="scrollx"><table class="t" style="font-size:12.5px">${head}${rows}</table></div></div>`;
}

/* ---------------- перевірка точності й звірка ---------------- */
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
function viewVerify() {
  const cs = db.clients; const st = renderSelfTest();
  return { title: 'Перевірка точності', back: true, html: `
  <div class="card"><h2>Вбудована самоперевірка</h2><p class="small muted">Рушій обчислює еталонні випадки на вашому пристрої й порівнює з незалежними джерелами: друкованою Swiss Ephemeris (секунди дуги), опублікованою картою Ейнштейна та прикладами з книги Meeus.</p>${st.html}</div>
  <div class="card"><h2>Звірка з Zet 9 (або іншою програмою)</h2><p class="small muted">Вставте таблицю позицій із Zet 9 (скопіюйте текст або перепишіть рядками): «Сонце 24°06′ Близнюки», «Місяць 17 54 Телець», «Дім 2 28°37 Рак». Назви українською, російською, англійською, символи ☉ ♈ допустимі. Для звірки в Zet 9 обирайте ті самі налаштування: тропічний зодіак, система будинків, істинний/середній вузол, той самий часовий пояс.</p>
  ${cs.length ? `<label class="f">Клієнт (карта береться з його даних)<select id="zc-c">${cs.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></label>` : '<div class="warn">Спершу додайте клієнта з тими ж даними народження, що й у Zet 9.</div>'}
  <label class="f">Дані з Zet 9<textarea id="zc-t" style="min-height:180px;font:13px ui-monospace,Menlo,monospace" placeholder="Сонце 24°06′ Близнюки&#10;Місяць 17°54′ Телець&#10;Асцендент 18°26′ Лев&#10;Дім 2 7°05′ Діва"></textarea></label>
  <button class="btn" data-act="zcmp" style="width:100%">Порівняти</button><div id="zc-out" style="margin-top:12px"></div></div>
  <div class="card"><h2>Допуски</h2><p class="small">Збіг до 0,5′ вважається відмінним, до 1′ допустимим (різні програми округлюють або беруть різні ефемериди), понад 1′ слід перевірити налаштування: ΔT, істинний/середній вузол, система будинків, часовий пояс і літній час.</p></div>` };
}
const ACT_X = {};
ACT_EXTRA();
function ACT_EXTRA() {
  Object.assign(ACT_X, {
    zcmp: () => {
      const txt = $('#zc-t').value, sel = $('#zc-c'); const c = sel ? getClient(sel.value) : null; const out = $('#zc-out'); if (!c) { out.innerHTML = '<div class="warn">Оберіть клієнта</div>'; return; }
      const ch = natalOf(c), rows = parseZet(txt); if (!rows.length) { out.innerHTML = '<div class="warn">Не вдалося розпізнати жодного рядка</div>'; return; }
      let ok = 0, tbl = rows.map(r => { let mine = r.key.startsWith('h') ? (ch.cusps[+r.key.slice(1)] ) : (A.getBody(ch, r.key) || {}).lon; if (mine == null) return ''; const d = A.norm180(mine - r.lon) * 60, a = Math.abs(d); if (a <= 1) ok++; const cl = a <= .5 ? 'good' : a <= 1 ? 'warn' : 'bad'; const nm = r.key.startsWith('h') ? 'Дім ' + r.key.slice(1) : pname(r.key); return `<tr><td>${nm}</td><td>${fmtLonText(r.lon)}</td><td>${fmtLonText(mine)}</td><td class="${cl === 'bad' ? 'hard' : cl === 'good' ? '' : 'brass'}">${d >= 0 ? '+' : '−'}${a.toFixed(2)}′ ${cl === 'good' ? '✓' : cl === 'warn' ? '≈' : '✗'}</td></tr>`; }).join('');
      out.innerHTML = `<div class="chips" style="margin-bottom:8px"><span class="chip ${ok === rows.length ? 'good' : 'bad'}">у межах 1′: ${ok} з ${rows.length}</span></div><div class="scrollx"><table class="t"><thead><tr><th>Точка</th><th>Zet</th><th>AstroDesk</th><th>Різниця</th></tr></thead><tbody>${tbl}</tbody></table></div><p class="small muted">Налаштування розрахунку: ${A.HOUSE_SYSTEMS[db.settings.hsys]}, ${db.settings.zodiac === 'trop' ? 'тропічний' : 'сидеричний'}, ${db.settings.meanNode ? 'середній' : 'істинний'} вузол; час ${c.unk ? '12:00 (невідомий)' : c.time}, зсув UTC${ch.offsetH >= 0 ? '+' : ''}${ch.offsetH}.</p>`;
    },
    harm: t => { V_STATE.harm = +t.dataset.n; render(); },
    lr: t => { const it = window.__lr[+t.dataset.i]; const rc = it.rc; const sh = sheet(`<h3 style="font:600 18px var(--serif);margin:0 0 6px">Місячне повернення ${fmtJD(it.jd, db.settings.loc.tz, null)}</h3>${wheel(rc, { aspects: A.chartAspects(rc, { minor: false, scale: .7 }).filter(a => !['asc', 'mc'].includes(a.a)) })}<div class="chips"><span class="chip acc">ASC ${fmtLon(rc.asc)}</span><span class="chip acc">MC ${fmtLon(rc.mc)}</span></div>`); }
  });
}

/* ---------------- рендер і події ---------------- */
function applyTheme() { const t = db.settings.theme; if (t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', t); }
function render(resetScroll) {
  const m = $('main'); if (m && !resetScroll) scrollTop = m.scrollTop; const c = cur(); let v;
  try {
    v = R.tab === 'clients' ? (c.s === 'list' ? viewClients() : c.s === 'client' ? viewClient(c) : viewClientEdit(c)) : R.tab === 'forecast' ? viewForecast() : R.tab === 'sky' ? viewSky() : R.tab === 'syn' ? viewSyn() : viewMore(c);
  } catch (e) { console.error(e); v = { title: 'Помилка', html: `<div class="warn">Не вдалося побудувати екран: ${esc(e.message)}</div>` }; }
  const canBack = R.stack[R.tab].length > 1;
  $('#app').innerHTML = `<header class="bar">${canBack || v.back ? '<button class="icon-btn" data-act="back" aria-label="Назад">‹ Назад</button>' : ''}<h1>${esc(v.title)}${v.sub ? `<span class="sub">${esc(v.sub)}</span>` : ''}</h1>${v.right || ''}</header><main>${v.html}</main>
  <nav class="tabs">${TABS.map(([k, n, ic]) => `<button data-act="tab" data-k="${k}" class="${R.tab === k ? 'on' : ''}"><span class="ic">${ic}${V}</span>${n}</button>`).join('')}</nav>`;
  const mm = $('main'); if (!resetScroll) mm.scrollTop = scrollTop; else mm.scrollTop = 0;
  const q = $('#q'); if (q) q.oninput = e => { V_STATE.search = e.target.value; const pos = e.target.selectionStart; render(); const n = $('#q'); n.focus(); n.setSelectionRange(pos, pos); };
  v.after && v.after(mm);
}
const ACT = {
  back: () => pop(), tab: t => setTab(t.dataset.k),
  open: t => { V_STATE.clientTab = 'chart'; push('client', { id: t.dataset.id }); }, new: () => push('edit', {}), edit: t => push('edit', { id: t.dataset.id }),
  ctab: t => { V_STATE.clientTab = t.dataset.k; render(); }, ftab: t => { V_STATE.fcTab = t.dataset.k; render(true); }, stab: t => { V_STATE.skyTab = t.dataset.k; render(true); }, syt: t => { db.ui.synTab = t.dataset.k; save(); render(true); },
  saveclient: t => { const old = t.dataset.id ? getClient(t.dataset.id) : null; const c = readForm(old); if (!c) return; if (!old) db.clients.push(c); save(); chartCache.clear(); toast('Збережено'); R.stack.clients = [{ s: 'list' }, { s: 'client', id: c.id }]; render(true); },
  delclient: t => { const sh = sheet(`<h3 style="margin:0 0 8px">Видалити клієнта?</h3><p class="muted">Дані й консультації буде втрачено.</p><div style="display:flex;gap:8px"><button class="btn bad" id="dy">Видалити</button><button class="btn sec" id="dn">Скасувати</button></div>`); $('#dn', sh).onclick = () => sh.close(); $('#dy', sh).onclick = () => { db.clients = db.clients.filter(x => x.id !== t.dataset.id); save(); sh.close(); R.stack.clients = [{ s: 'list' }]; render(true); }; },
  copytext: t => { const c = getClient(t.dataset.id); showText('Карта: ' + c.name, natalText(c, natalOf(c))); },
  rtapply: t => { const c = getClient(t.dataset.id), sl = $('#rt'); if (!sl) return; c.time = sl.dataset.t; c.unk = false; save(); chartCache.clear(); toast('Час записано: ' + c.time); },
  newconsult: t => consultSheet(t.dataset.id), editconsult: t => consultSheet(t.dataset.id, t.dataset.k),
  hit: t => { const h = window.__hits[+t.dataset.i]; const info = D.ASPECT_INFO[h.asp]; const c = getClient(db.ui.fcClient) || db.clients[0]; const ch = natalOf(c); const tg = A.getBody(ch, h.target);
    sheet(`<h3 style="font:600 19px var(--serif)">${gl(h.body)} ${pname(h.body)} ${asym(h.asp)} ${gl(h.target)} ${pname(h.target)}</h3><p><b>${fmtJD(h.jd, db.settings.loc.tz, null)}</b></p><p>Транзитна позиція: ${fmtLon(h.lon)}${h.retro ? ' (ретроградна)' : ''}<br>Натальна ${pname(h.target)}: ${fmtLon(tg.lon)}${!c.unk && tg.house ? ', ' + tg.house + ' буд.' : ''}</p><p><b>${info[0]}</b> — ${info[1]}.</p><p class="muted small">${pname(h.body)}: ${D.PLANETS[h.body][2]}.<br>${pname(h.target)}: ${D.PLANETS[h.target][2]}.</p>`); },
  rng: t => { db.ui.fcTo = addDays(db.ui.fcDate || todayStr(), +t.dataset.n); save(); render(); },
  fslow: () => { db.ui.fcSlow = !db.ui.fcSlow; save(); render(); }, fmoon: () => { db.settings.transitMoon = !db.settings.transitMoon; save(); render(); },
  fminor: () => { const a = db.ui.fcAsp || ['conj', 'opp', 'tri', 'sq', 'sex']; db.ui.fcAsp = a.includes('qcx') ? ['conj', 'opp', 'tri', 'sq', 'sex'] : ['conj', 'opp', 'tri', 'sq', 'sex', 'qcx', 'ssq', 'sesq']; save(); render(); },
  srloc: t => { db.ui.srLoc = t.dataset.k; save(); render(); }, pickloc: () => pickLocSheet(),
  day: t => { V_STATE.calSel = t.dataset.d; const ds = t.dataset.d, tz = db.settings.loc.tz; const ev = skyEventsForDay(ds, tz); const mi = moonInfo(A.localToJD(ds, '12:00', tz).jd); const [y, m, d] = ds.split('-').map(Number);
    sheet(`<h3 style="font:600 19px var(--serif);margin:0 0 4px">${d} ${D.MONTHS_GEN[m - 1]} ${y}</h3><p class="muted small"><span class="g">${phaseGlyph(mi.el)}</span> ${mi.name}, ${Math.round(mi.ill * 100)}%</p>${ev.map(e => `<div class="pl-line"><span class="muted small" style="width:48px;flex:none">${fmtJD(e.jd, tz, null, { noDate: true })}</span><span style="flex:1">${e.t}</span></div>`).join('') || '<p class="muted">Подій немає</p>'}`); },
  calm: t => { const mo = V_STATE.calMonth || (db.ui.skyDate || todayStr()).slice(0, 7); const [y, m] = mo.split('-').map(Number); const n = new Date(Date.UTC(y, m - 1 + +t.dataset.n, 1)); V_STATE.calMonth = `${n.getUTCFullYear()}-${pad(n.getUTCMonth() + 1)}`; render(); },
  go: t => push(t.dataset.s, {}),
  exjson: () => showText('Резервна копія (JSON)', JSON.stringify({ app: 'AstroDesk', v: 1, exported: new Date().toISOString(), clients: db.clients, settings: db.settings }, null, 1), `astrodesk-backup-${todayStr()}.json`),
  excsv: () => showText('Клієнти (CSV)', exportCSV(), `astrodesk-clients-${todayStr()}.csv`),
  restore: () => { const sh = sheet(`<h3 style="margin:0 0 8px">Відновлення</h3><label class="f"><textarea id="rs-t" style="min-height:180px;font:12px monospace" placeholder="Вставте JSON"></textarea></label><div style="display:flex;gap:8px"><button class="btn" id="rs-m">Додати до бази</button><button class="btn sec" id="rs-r">Замінити базу</button></div>`);
    const go = replace => { try { const d = JSON.parse($('#rs-t', sh).value); if (!Array.isArray(d.clients)) throw 0; if (replace) { db.clients = d.clients; if (d.settings) db.settings = Object.assign(freshDB().settings, d.settings); } else { const ids = new Set(db.clients.map(c => c.id)); d.clients.forEach(c => { if (!ids.has(c.id)) db.clients.push(c); }); } save(); chartCache.clear(); sh.close(); toast('Відновлено: ' + d.clients.length); render(true); } catch (e) { toast('Невірний JSON'); } };
    $('#rs-m', sh).onclick = () => go(false); $('#rs-r', sh).onclick = () => go(true); },
  wipe: () => { const sh = sheet(`<h3 style="margin:0 0 8px">Видалити всі дані?</h3><p class="muted">Це незворотно. Спершу зробіть резервну копію.</p><div style="display:flex;gap:8px"><button class="btn bad" id="w1">Видалити все</button><button class="btn sec" id="w2">Скасувати</button></div>`); $('#w2', sh).onclick = () => sh.close(); $('#w1', sh).onclick = () => { db = freshDB(); save(); chartCache.clear(); sh.close(); R.stack.clients = [{ s: 'list' }]; render(true); }; },
  imparse: () => { const rows = parseImport($('#im-t').value); const out = $('#im-out'); if (!rows.length) { out.innerHTML = '<p class="muted">Нічого не знайдено</p>'; return; }
    window.__imp = rows; out.innerHTML = `<div class="list">${rows.map((r, i) => `<div class="row"><input type="checkbox" class="imc" data-i="${i}" ${r.date && r.name ? 'checked' : 'disabled'} style="width:20px;height:20px"><div class="grow"><div class="t">${esc(r.name || '(без імені)')}</div><div class="s">${fmtDate(r.date) || '—'} ${r.unk ? '' : r.time} · ${esc(r.place || '')}</div>${r.issues.length ? `<div class="s hard">⚠ ${r.issues.join(', ')}</div>` : ''}</div></div>`).join('')}</div><button class="btn" data-act="imdo" style="width:100%">Імпортувати вибрані</button>`; },
  imdo: () => { let n = 0; document.querySelectorAll('.imc:checked').forEach(cb => { const r = window.__imp[+cb.dataset.i]; db.clients.push({ id: uid(), consults: [], created: Date.now(), name: r.name, date: r.date, time: r.time, unk: r.unk, place: r.place, lat: r.lat, lon: r.lon, tz: r.tz, off: '', rodden: r.unk ? 'X' : 'A', tags: 'імпорт', notes: '' }); n++; }); save(); chartCache.clear(); toast('Імпортовано: ' + n); R.tab = 'clients'; R.stack.clients = [{ s: 'list' }]; render(true); },
  quickrun: () => { const c = readForm({ id: 'quick' }); if (!c) return; db.ui.quick = { name: c.name, date: c.date, time: c.time, unk: c.unk, place: c.place, lat: c.lat, lon: c.lon, tz: c.tz, off: c.off }; db.ui.quickRun = true; save(); render(); },
  quicksave: () => { const q = db.ui.quick; if (!q) return; db.clients.push(Object.assign({ id: uid(), consults: [], created: Date.now(), rodden: 'A', tags: '', notes: '' }, q, { name: q.name === 'Швидка карта' ? 'Без імені ' + fmtDate(q.date) : q.name })); save(); toast('Додано до клієнтів'); }
};
function consultSheet(cid, kid) {
  const c = getClient(cid), k = kid ? c.consults.find(x => x.id === kid) : { id: uid(), date: todayStr(), topic: '', notes: '', fee: '' };
  const sh = sheet(`<h3 style="margin:0 0 8px;font:600 18px var(--serif)">${kid ? 'Консультація' : 'Нова консультація'}</h3><div class="two"><label class="f">Дата<input id="k-d" type="date" value="${k.date}"></label><label class="f">Оплата<input id="k-f" value="${esc(k.fee)}"></label></div><label class="f">Тема<input id="k-t" value="${esc(k.topic)}"></label><label class="f">Нотатки<textarea id="k-n" style="min-height:140px">${esc(k.notes)}</textarea></label><div style="display:flex;gap:8px"><button class="btn" id="k-s">Зберегти</button>${kid ? '<button class="btn bad" id="k-x">Видалити</button>' : ''}</div>`);
  $('#k-s', sh).onclick = () => { Object.assign(k, { date: $('#k-d', sh).value || todayStr(), topic: $('#k-t', sh).value, notes: $('#k-n', sh).value, fee: $('#k-f', sh).value }); if (!kid) c.consults.push(k); save(); sh.close(); render(); };
  if (kid) $('#k-x', sh).onclick = () => { c.consults = c.consults.filter(x => x.id !== kid); save(); sh.close(); render(); };
}
Object.assign(ACT, ACT_X);
document.addEventListener('click', e => { const t = e.target.closest('[data-act]'); if (!t) return; const f = ACT[t.dataset.act]; if (f) { e.preventDefault(); f(t); } });
window.__astro = { db: () => db, render, R, V_STATE, ACT, setTab, push };
applyTheme(); render(true);
})();
