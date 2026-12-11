/* AstroDesk: транзити. Залежить від astro.js. window.Transits */
(function () {
'use strict';
const A = window.Astro;
const TASP = ['conj', 'sex', 'sq', 'tri', 'opp'];
const DEF_ORBS = { conj: 3, sex: 2, sq: 3, tri: 3, opp: 3 };
const TBODIES = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'node'];
const FASTB = ['sun', 'moon', 'mercury', 'venus', 'mars'], SLOWB = ['jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'node'];
const TTARGETS = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'node', 'snode', 'asc', 'dsc', 'mc', 'ic'];
const ANG = { conj: 0, sex: 60, sq: 90, tri: 120, opp: 180 };
// крок і вікно пошуку (діб) для кожної планети
const SCAN = { moon: [0.1, 6], sun: [0.5, 100], mercury: [0.25, 60], venus: [0.5, 160], mars: [1, 330], jupiter: [1.5, 650], saturn: [2, 1000], uranus: [3, 2200], neptune: [4, 3300], pluto: [4, 3800], node: [2, 700] };
const nowJD = () => Date.now() / 86400000 + 2440587.5;
const n180 = A.norm180, n360 = A.norm360;
function chartAt(natal, jd, meanNode) {
  const ch = A.castChart({ jd, lat: natal.lat, lon: natal.lon, hsys: natal.hsys, zodiac: natal.zodiac, meanNode: !!meanNode });
  return ch;
}
function lonB(id, jd, meanNode) { return id === 'node' && meanNode ? A.meanNode(jd) : A.lonOf(id, jd); }
function targetLon(natal, id) { const b = A.getBody(natal, id); return b ? b.lon : null; }
function houseOfTr(natal, lon) { return natal.unk ? null : A.houseOf(lon, natal.cusps); }

// активні аспекти на момент jd з періодом дії та точними проходами
function activeAspects(natal, jd, cfg) {
  const orbs = Object.assign({}, DEF_ORBS, cfg.orbs || {}), meanNode = !!cfg.meanNode;
  const planets = (cfg.planets || TBODIES), aspects = (cfg.aspects || TASP), targets = (cfg.targets || TTARGETS).filter(t => !(natal.unk && ['asc', 'dsc', 'mc', 'ic'].includes(t)));
  const out = [];
  for (const id of planets) {
    const sc = SCAN[id]; if (!sc) continue; const [step, span] = sc, scale = id === 'moon' ? 0.5 : 1;
    const tmin = jd - span, tmax = jd + span, N = Math.ceil((tmax - tmin) / step), times = new Array(N + 1), lons = new Array(N + 1);
    for (let i = 0; i <= N; i++) { times[i] = tmin + i * step; lons[i] = lonB(id, times[i], meanNode); }
    const lon0 = lonB(id, jd, meanNode), sp0 = (lonB(id, jd + 0.05, meanNode) - lonB(id, jd - 0.05, meanNode) + 540) % 360 - 180;
    for (const tid of targets) {
      const tl = targetLon(natal, tid); if (tl == null) continue;
      for (const ak of aspects) {
        const ang = ANG[ak], lim = (orbs[ak] != null ? orbs[ak] : 3) * scale, angs = ang === 0 || ang === 180 ? [ang] : [ang, 360 - ang];
        for (const an of angs) {
          const g = x => n180(x - tl - an), g0 = g(lon0);
          if (Math.abs(g0) > lim) continue;
          // інтервали в орбісі
          const inO = lons.map(l => Math.abs(g(l)) <= lim), iv = []; let s = -1;
          for (let i = 0; i <= N; i++) { if (inO[i] && s < 0) s = i; if ((!inO[i] || i === N) && s >= 0) { iv.push([s, inO[i] ? i : i - 1]); s = -1; } }
          const ci = iv.findIndex(v => times[v[0]] <= jd + step && times[v[1]] >= jd - step); if (ci < 0) continue;
          let a = ci, b = ci; const gap = span / 4;
          while (a > 0 && times[iv[a][0]] - times[iv[a - 1][1]] < gap) a--;
          while (b < iv.length - 1 && times[iv[b + 1][0]] - times[iv[b][1]] < gap) b++;
          let i0 = iv[a][0], i1 = iv[b][1]; let tS = times[i0], tE = times[i1], clipS = false, clipE = false;
          const edge = (ia, ib, lo) => { // уточнення межі орбісу
            const f = t => Math.abs(g(lonB(id, t, meanNode))) - lim; return A.bisect(t => f(t), Math.min(ia, ib), Math.max(ia, ib), 30); };
          if (i0 === 0) clipS = true; else tS = edge(times[i0 - 1], times[i0]);
          if (i1 === N) clipE = true; else tE = edge(times[i1], times[i1 + 1]);
          // точні проходи в межах епізоду
          const exacts = [];
          for (let i = Math.max(0, i0 - 1); i < Math.min(N, i1 + 1); i++) {
            const g1 = g(lons[i]), g2 = g(lons[i + 1]);
            if (Math.abs(g1) < 30 && Math.abs(g2) < 30 && (g1 < 0) !== (g2 < 0) && g1 !== g2) { const te = A.bisect(t => g(lonB(id, t, meanNode)), times[i], times[i + 1], 40); exacts.push({ jd: te, retro: (lonB(id, te + 0.05, meanNode) - lonB(id, te - 0.05, meanNode) + 540) % 360 - 180 < 0 }); }
          }
          const sep = Math.abs(n180(lon0 - tl)), orb = Math.abs(g0);
          // сходиться або розходиться: порівняння орбісу через малий крок
          const g1 = Math.abs(g(lonB(id, jd + 0.02, meanNode))), applying = g1 < orb;
          out.push({ body: id, target: tid, asp: ak, angle: an, orb, lim, applying, retro: sp0 < 0, lon: lon0, start: tS, end: tE, clipS, clipE, exacts, nextExact: exacts.find(e => e.jd >= jd) || null, prevExact: exacts.slice().reverse().find(e => e.jd < jd) || null });
        }
      }
    }
  }
  return out.sort((x, y) => x.orb / x.lim - y.orb / y.lim);
}
// календар точних аспектів у періоді
function exactCalendar(natal, jdFrom, jdTo, cfg) {
  const targets = (cfg.targets || TTARGETS).filter(t => !(natal.unk && ['asc', 'dsc', 'mc', 'ic'].includes(t)) && t !== 'snode');
  const res = A.transitHits(natal, jdFrom, jdTo, { transiting: cfg.planets || TBODIES, targets, aspects: cfg.aspects || TASP, moon: (cfg.planets || TBODIES).includes('moon') });
  // південний вузол: протилежна точка до північного
  if ((cfg.targets || TTARGETS).includes('snode')) {
    const nd = A.getBody(natal, 'node'); if (nd) {
      const fake = { bodies: [{ id: 'snode', lon: n360(nd.lon + 180) }], points: [] };
      const r2 = A.transitHits(fake, jdFrom, jdTo, { transiting: cfg.planets || TBODIES, targets: ['snode'], aspects: cfg.aspects || TASP, moon: (cfg.planets || TBODIES).includes('moon') });
      for (const x of r2) res.push(x);
    }
  }
  return res.sort((a, b) => a.jd - b.jd);
}
window.Transits = { TASP, DEF_ORBS, TBODIES, FASTB, SLOWB, TTARGETS, nowJD, chartAt, activeAspects, exactCalendar, houseOfTr, lonB };
})();
