/* AstroDesk engine — власний астрологічний рушій (без зовнішніх залежностей).
   Планети: Standish (JPL) + збурення Юпітера/Сатурна/Урана; Місяць: Meeus гл.47; будинки: 11 систем. */
(function (root) {
'use strict';
const D2R = Math.PI / 180, R2D = 180 / Math.PI, J2000 = 2451545.0;
const norm360 = x => { x %= 360; return x < 0 ? x + 360 : x; };
const norm180 = x => { x = norm360(x); return x > 180 ? x - 360 : x; };
const sin = x => Math.sin(x * D2R), cos = x => Math.cos(x * D2R), tan = x => Math.tan(x * D2R);
const asin = x => Math.asin(Math.max(-1, Math.min(1, x))) * R2D;
const atan2 = (y, x) => Math.atan2(y, x) * R2D;

/* ---------- час ---------- */
function julday(y, m, d, h) {
  let Y = y, M = m;
  if (M <= 2) { Y--; M += 12; }
  const greg = y > 1582 || (y === 1582 && (m > 10 || (m === 10 && d >= 15)));
  let B = 0;
  if (greg) { const A = Math.floor(Y / 100); B = 2 - A + Math.floor(A / 4); }
  return Math.floor(365.25 * (Y + 4716)) + Math.floor(30.6001 * (M + 1)) + d + (h || 0) / 24 + B - 1524.5;
}
function jd2cal(jd) {
  jd += 0.5; const Z = Math.floor(jd), F = jd - Z; let A = Z;
  if (Z >= 2299161) { const al = Math.floor((Z - 1867216.25) / 36524.25); A = Z + 1 + al - Math.floor(al / 4); }
  const B = A + 1524, C = Math.floor((B - 122.1) / 365.25), D = Math.floor(365.25 * C), E = Math.floor((B - D) / 30.6001);
  const day = B - D - Math.floor(30.6001 * E), month = E < 14 ? E - 1 : E - 13, year = month > 2 ? C - 4716 : C - 4715;
  return { y: year, m: month, d: day, h: F * 24 };
}
function deltaT(y) {
  if (y >= 2005 && y < 2035) {
    const t = [[2005, 64.69], [2010, 66.07], [2015, 67.64], [2020, 69.36], [2024, 69.18], [2026, 69.2], [2030, 69.9], [2035, 70.8]];
    for (let i = 0; i < t.length - 1; i++) if (y < t[i + 1][0]) return t[i][1] + (t[i + 1][1] - t[i][1]) * (y - t[i][0]) / (t[i + 1][0] - t[i][0]);
  }
  let t, u;
  if (y < 1600) { u = (y - 1000) / 100; return 1574.2 - 556.01 * u + 71.23472 * u * u + 0.319781 * u ** 3 - 0.8503463 * u ** 4 - 0.005050998 * u ** 5 + 0.0083572073 * u ** 6; }
  if (y < 1700) { t = y - 1600; return 120 - 0.9808 * t - 0.01532 * t * t + t ** 3 / 7129; }
  if (y < 1800) { t = y - 1700; return 8.83 + 0.1603 * t - 0.0059285 * t * t + 0.00013336 * t ** 3 - t ** 4 / 1174000; }
  if (y < 1860) { t = y - 1800; return 13.72 - 0.332447 * t + 0.0068612 * t * t + 0.0041116 * t ** 3 - 0.00037436 * t ** 4 + 0.0000121272 * t ** 5 - 0.0000001699 * t ** 6 + 0.000000000875 * t ** 7; }
  if (y < 1900) { t = y - 1860; return 7.62 + 0.5737 * t - 0.251754 * t * t + 0.01680668 * t ** 3 - 0.0004473624 * t ** 4 + t ** 5 / 233174; }
  if (y < 1920) { t = y - 1900; return -2.79 + 1.494119 * t - 0.0598939 * t * t + 0.0061966 * t ** 3 - 0.000197 * t ** 4; }
  if (y < 1941) { t = y - 1920; return 21.20 + 0.84493 * t - 0.076100 * t * t + 0.0020936 * t ** 3; }
  if (y < 1961) { t = y - 1950; return 29.07 + 0.407 * t - t * t / 233 + t ** 3 / 2547; }
  if (y < 1986) { t = y - 1975; return 45.45 + 1.067 * t - t * t / 260 - t ** 3 / 718; }
  if (y < 2005) { t = y - 2000; return 63.86 + 0.3345 * t - 0.060374 * t * t + 0.0017275 * t ** 3 + 0.000651814 * t ** 4 + 0.00002373599 * t ** 5; }
  if (y < 2150) return -20 + 32 * ((y - 1820) / 100) ** 2 - 0.5628 * (2150 - y);
  u = (y - 1820) / 100; return -20 + 32 * u * u;
}
const yearOf = jd => 2000 + (jd - J2000) / 365.25;
const jdTT = jd => jd + deltaT(yearOf(jd)) / 86400;
const centuries = jdt => (jdt - J2000) / 36525;

/* ---------- нутація, нахил, зоряний час ---------- */
function nutation(T) {
  const O = 125.04452 - 1934.136261 * T, L = 280.4665 + 36000.7698 * T, Lm = 218.3165 + 481267.8813 * T;
  return {
    dpsi: (-17.20 * sin(O) - 1.32 * sin(2 * L) - 0.23 * sin(2 * Lm) + 0.21 * sin(2 * O)) / 3600,
    deps: (9.20 * cos(O) + 0.57 * cos(2 * L) + 0.10 * cos(2 * Lm) - 0.09 * cos(2 * O)) / 3600
  };
}
const meanObliq = T => 23.439291111 - 0.013004167 * T - 1.638889e-7 * T * T + 5.0361e-7 * T ** 3;
function gmst(jdUT) {
  const T = (jdUT - J2000) / 36525;
  return norm360(280.46061837 + 360.98564736629 * (jdUT - J2000) + 0.000387933 * T * T - T ** 3 / 38710000);
}

/* ---------- прецесія екліптичних координат J2000 -> дата ---------- */
function precessEcl(lon0, lat0, T) {
  const eta = (47.0029 * T - 0.03302 * T * T + 0.00006 * T ** 3) / 3600;
  const Pi = 174.876384 - 869.8089 * T / 3600 + 0.03536 * T * T / 3600;
  const p = (5029.0966 * T + 1.11113 * T * T - 0.000006 * T ** 3) / 3600;
  const A = cos(eta) * cos(lat0) * sin(Pi - lon0) - sin(eta) * sin(lat0);
  const B = cos(lat0) * cos(Pi - lon0);
  const C = cos(eta) * sin(lat0) + sin(eta) * cos(lat0) * sin(Pi - lon0);
  return { lon: norm360(p + Pi - atan2(A, B)), lat: asin(C) };
}
function sph2cart(lon, lat, r) { return [r * cos(lat) * cos(lon), r * cos(lat) * sin(lon), r * sin(lat)]; }
function cart2sph(v) { const r = Math.hypot(v[0], v[1], v[2]); return { lon: norm360(atan2(v[1], v[0])), lat: asin(v[2] / r), r }; }

/* ---------- Місяць (Meeus, гл. 47) ---------- */
const MOON_LR = [
[0,0,1,0,6288774,-20905355],[2,0,-1,0,1274027,-3699111],[2,0,0,0,658314,-2955968],[0,0,2,0,213618,-569925],
[0,1,0,0,-185116,48888],[0,0,0,2,-114332,-3149],[2,0,-2,0,58793,246158],[2,-1,-1,0,57066,-152138],
[2,0,1,0,53322,-170733],[2,-1,0,0,45758,-204586],[0,1,-1,0,-40923,-129620],[1,0,0,0,-34720,108743],
[0,1,1,0,-30383,104755],[2,0,0,-2,15327,10321],[0,0,1,2,-12528,0],[0,0,1,-2,10980,79661],
[4,0,-1,0,10675,-34782],[0,0,3,0,10034,-23210],[4,0,-2,0,8548,-21636],[2,1,-1,0,-7888,24208],
[2,1,0,0,-6766,30824],[1,0,-1,0,-5163,-8379],[1,1,0,0,4987,-16675],[2,-1,1,0,4036,-12831],
[2,0,2,0,3994,-10445],[4,0,0,0,3861,-11650],[2,0,-3,0,3665,14403],[0,1,-2,0,-2689,-7003],
[2,0,-1,2,-2602,0],[2,-1,-2,0,2390,10056],[1,0,1,0,-2348,6322],[2,-2,0,0,2236,-9884],
[0,1,2,0,-2120,5751],[0,2,0,0,-2069,0],[2,-2,-1,0,2048,-4950],[2,0,1,-2,-1773,4130],
[2,0,0,2,-1595,0],[4,-1,-1,0,1215,-3958],[0,0,2,2,-1110,0],[3,0,-1,0,-892,3258],
[2,1,1,0,-810,2616],[4,-1,-2,0,759,-1897],[0,2,-1,0,-713,-2117],[2,2,-1,0,-700,2354],
[2,1,-2,0,691,0],[2,-1,0,-2,596,0],[4,0,1,0,549,-1423],[0,0,4,0,537,-1117],
[4,-1,0,0,520,-1571],[1,0,-2,0,-487,-1739],[2,1,0,-2,-399,0],[0,0,2,-2,-381,-4421],
[1,1,1,0,351,0],[3,0,-2,0,-340,0],[4,0,-3,0,330,0],[2,-1,2,0,327,0],
[0,2,1,0,-323,1165],[1,1,-1,0,299,0],[2,0,3,0,294,0],[2,0,-1,-2,0,8752]];
const MOON_B = [
[0,0,0,1,5128122],[0,0,1,1,280602],[0,0,1,-1,277693],[2,0,0,-1,173237],[2,0,-1,1,55413],[2,0,-1,-1,46271],
[2,0,0,1,32573],[0,0,2,1,17198],[2,0,1,-1,9266],[0,0,2,-1,8822],[2,-1,0,-1,8216],[2,0,-2,-1,4324],
[2,0,1,1,4200],[2,1,0,-1,-3359],[2,-1,-1,1,2463],[2,-1,0,1,2211],[2,-1,-1,-1,2065],[0,1,-1,-1,-1870],
[4,0,-1,-1,1828],[0,1,0,1,-1794],[0,0,0,3,-1749],[0,1,-1,1,-1565],[1,0,0,1,-1491],[0,1,1,1,-1475],
[0,1,1,-1,-1410],[0,1,0,-1,-1344],[1,0,0,-1,-1335],[0,0,3,1,1107],[4,0,0,-1,1021],[4,0,-1,1,833],
[0,0,1,-3,777],[4,0,-2,1,671],[2,0,0,-3,607],[2,0,2,-1,596],[2,-1,1,-1,491],[2,0,-2,1,-451],
[0,0,3,-1,439],[2,0,2,1,422],[2,0,-3,-1,421],[2,1,-1,1,-366],[2,1,0,1,-351],[4,0,0,1,331],
[2,-1,1,1,315],[2,-2,0,-1,302],[0,0,1,3,-283],[2,1,1,-1,-229],[1,1,0,-1,223],[1,1,0,1,223],
[0,1,-2,-1,-220],[2,1,-1,-1,-220],[1,0,1,1,-185],[2,-1,-2,-1,181],[0,1,2,1,-177],[4,0,-2,-1,176],
[4,-1,-1,-1,166],[1,0,1,-1,-164],[4,0,1,-1,132],[1,0,-1,-1,-119],[4,-1,0,-1,115],[2,-2,0,1,107]];
function moonTrue(T) { // повертає довготу, широту (середнє рівнодення дати), відстань км
  const Lp = norm360(218.3164477 + 481267.88123421 * T - 0.0015786 * T * T + T ** 3 / 538841 - T ** 4 / 65194000);
  const D = norm360(297.8501921 + 445267.1114034 * T - 0.0018819 * T * T + T ** 3 / 545868 - T ** 4 / 113065000);
  const M = norm360(357.5291092 + 35999.0502909 * T - 0.0001536 * T * T + T ** 3 / 24490000);
  const Mp = norm360(134.9633964 + 477198.8675055 * T + 0.0087414 * T * T + T ** 3 / 69699 - T ** 4 / 14712000);
  const F = norm360(93.2720950 + 483202.0175233 * T - 0.0036539 * T * T - T ** 3 / 3526000 + T ** 4 / 863310000);
  const A1 = norm360(119.75 + 131.849 * T), A2 = norm360(53.09 + 479264.290 * T), A3 = norm360(313.45 + 481266.484 * T);
  const E = 1 - 0.002516 * T - 0.0000074 * T * T;
  let sl = 0, sr = 0, sb = 0;
  for (const t of MOON_LR) {
    const e = t[1] === 0 ? 1 : (Math.abs(t[1]) === 1 ? E : E * E);
    const a = t[0] * D + t[1] * M + t[2] * Mp + t[3] * F;
    sl += t[4] * e * sin(a); sr += t[5] * e * cos(a);
  }
  for (const t of MOON_B) {
    const e = t[1] === 0 ? 1 : (Math.abs(t[1]) === 1 ? E : E * E);
    sb += t[4] * e * sin(t[0] * D + t[1] * M + t[2] * Mp + t[3] * F);
  }
  sl += 3958 * sin(A1) + 1962 * sin(Lp - F) + 318 * sin(A2);
  sb += -2235 * sin(Lp) + 382 * sin(A3) + 175 * sin(A1 - F) + 175 * sin(A1 + F) + 127 * sin(Lp - Mp) - 115 * sin(Lp + Mp);
  return { lon: norm360(Lp + sl / 1e6), lat: sb / 1e6, dist: 385000.56 + sr / 1000, D, M, Mp, F, Lp };
}

/* ---------- планети ---------- */
// Standish (JPL) table 1, 1800–2050: a,da, e,de, I,dI, L,dL, varpi,dvarpi, Omega,dOmega
const EL = {
  mercury: [0.38709927, 0.00000037, 0.20563593, 0.00001906, 7.00497902, -0.00594749, 252.25032350, 149472.67411175, 77.45779628, 0.16047689, 48.33076593, -0.12534081],
  venus: [0.72333566, 0.00000390, 0.00677672, -0.00004107, 3.39467605, -0.00078890, 181.97909950, 58517.81538729, 131.60246718, 0.00268329, 76.67984255, -0.27769418],
  emb: [1.00000261, 0.00000562, 0.01671123, -0.00004392, -0.00001531, -0.01294668, 100.46457166, 35999.37244981, 102.93768193, 0.32327364, 0, 0],
  mars: [1.52371034, 0.00001847, 0.09339410, 0.00007882, 1.84969142, -0.00813131, -4.55343205, 19140.30268499, -23.94362959, 0.44441088, 49.55953891, -0.29257343],
  jupiter: [5.20288700, -0.00011607, 0.04838624, -0.00013253, 1.30439695, -0.00183714, 34.39644051, 3034.74612775, 14.72847983, 0.21252668, 100.47390909, 0.20469106],
  saturn: [9.53667594, -0.00125060, 0.05386179, -0.00050991, 2.48599187, 0.00193609, 49.95424423, 1222.49362201, 92.59887831, -0.41897216, 113.66242448, -0.28867794],
  uranus: [19.18916464, -0.00196176, 0.04725744, -0.00004397, 0.77263783, -0.00242939, 313.23810451, 428.48202785, 170.95427630, 0.40805281, 74.01692503, 0.04240589],
  neptune: [30.06992276, 0.00026291, 0.00859048, 0.00005105, 1.77004347, 0.00035372, -55.12002969, 218.45945325, 44.96476227, -0.32241464, 131.78422574, -0.00508664],
  pluto: [39.48211675, -0.00031596, 0.24882730, 0.00005170, 17.14001206, 0.00004818, 238.92903833, 145.20780515, 224.06891629, -0.04062942, 110.30393684, -0.01183482]
};
function kepler(Mdeg, e) {
  let E = Mdeg * D2R + e * Math.sin(Mdeg * D2R);
  for (let i = 0; i < 12; i++) { const d = (E - e * Math.sin(E) - Mdeg * D2R) / (1 - e * Math.cos(E)); E -= d; if (Math.abs(d) < 1e-12) break; }
  return E;
}
function standishHelio(name, T) { // геліоцентричні екліптичні J2000, а.о.
  const el = EL[name];
  const a = el[0] + el[1] * T, e = el[2] + el[3] * T, I = el[4] + el[5] * T, L = el[6] + el[7] * T, w = el[8] + el[9] * T, O = el[10] + el[11] * T;
  const M = norm180(L - w), E = kepler(M, e);
  const xv = a * (Math.cos(E) - e), yv = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const v = atan2(yv, xv), r = Math.hypot(xv, yv), om = w - O, u = om + v;
  return [r * (cos(O) * cos(u) - sin(O) * sin(u) * cos(I)), r * (sin(O) * cos(u) + cos(O) * sin(u) * cos(I)), r * sin(u) * sin(I)];
}

// Standish Table 2a + 2b (JPL, 3000 BC–3000 AD) — з поправочними членами b,c,s,f для Юпітера–Плутона
const EL2 = {
  jupiter: [5.20248019, -0.00002864, 0.04853590, 0.00018026, 1.29861416, -0.00322699, 34.33479152, 3034.90371757, 14.27495244, 0.18199196, 100.29282654, 0.13024619, -0.00012452, 0.06064060, -0.35635438, 38.35125000],
  saturn: [9.54149883, -0.00003065, 0.05550825, -0.00032044, 2.49424102, 0.00451969, 50.07571329, 1222.11494724, 92.86136063, 0.54179478, 113.63998702, -0.25015002, 0.00025899, -0.13434469, 0.87320147, 38.35125000],
  uranus: [19.18797948, -0.00020455, 0.04685740, -0.00001550, 0.77298127, -0.00180155, 314.20276625, 428.49512595, 172.43404441, 0.09266985, 73.96250215, 0.05739699, 0.00058331, -0.97731848, 0.17689245, 7.67025000],
  neptune: [30.06952752, 0.00006447, 0.00895439, 0.00000818, 1.77005520, 0.00022400, 304.22289287, 218.46515314, 46.68158724, 0.01009938, 131.78635853, -0.00606302, -0.00041348, 0.68346318, -0.10162547, 7.67025000],
  pluto: [39.48686035, 0.00449751, 0.24885238, 0.00006016, 17.14104260, 0.00000501, 238.96535011, 145.18042903, 224.09702598, -0.00968827, 110.30167986, -0.00809981, -0.01262724, 0, 0, 0]
};
function standishHelio2(name, T) {
  const el = EL2[name];
  const a = el[0] + el[1] * T, e = el[2] + el[3] * T, I = el[4] + el[5] * T, L = el[6] + el[7] * T, w = el[8] + el[9] * T, O = el[10] + el[11] * T;
  const M = norm180(L - w + el[12] * T * T + el[13] * cos(el[15] * T) + el[14] * sin(el[15] * T)), E = kepler(M, e);
  const xv = a * (Math.cos(E) - e), yv = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const v = atan2(yv, xv), r = Math.hypot(xv, yv), u = (w - O) + v;
  return [r * (cos(O) * cos(u) - sin(O) * sin(u) * cos(I)), r * (sin(O) * cos(u) + cos(O) * sin(u) * cos(I)), r * sin(u) * sin(I)];
}
// Schlyter: еліптичні елементи на дату з поправками збурень (Юпітер, Сатурн, Уран) — ecliptic of date
function schlyterHelio(name, d) {
  let N, i, w, a, e, M;
  if (name === 'jupiter') { N = 100.4542 + 2.76854e-5 * d; i = 1.3030 - 1.557e-7 * d; w = 273.8777 + 1.64505e-5 * d; a = 5.20256; e = 0.048498 + 4.469e-9 * d; M = 19.8950 + 0.0830853001 * d; }
  else if (name === 'saturn') { N = 113.6634 + 2.38980e-5 * d; i = 2.4886 - 1.081e-7 * d; w = 339.3939 + 2.97661e-5 * d; a = 9.55475; e = 0.055546 - 9.499e-9 * d; M = 316.9670 + 0.0334442282 * d; }
  else { N = 74.0005 + 1.3978e-5 * d; i = 0.7733 + 1.9e-8 * d; w = 96.6612 + 3.0565e-5 * d; a = 19.18171 - 1.55e-8 * d; e = 0.047318 + 7.45e-9 * d; M = 142.5905 + 0.011725806 * d; }
  M = norm360(M);
  const E = kepler(M, e);
  const xv = a * (Math.cos(E) - e), yv = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const v = atan2(yv, xv), r = Math.hypot(xv, yv);
  const u = v + w;
  const xh = r * (cos(N) * cos(u) - sin(N) * sin(u) * cos(i)), yh = r * (sin(N) * cos(u) + cos(N) * sin(u) * cos(i)), zh = r * sin(u) * sin(i);
  let lon = atan2(yh, xh), lat = atan2(zh, Math.hypot(xh, yh));
  const Mj = norm360(19.8950 + 0.0830853001 * d), Ms = norm360(316.9670 + 0.0334442282 * d), Mu = norm360(142.5905 + 0.011725806 * d);
  if (name === 'jupiter') {
    lon += -0.332 * sin(2 * Mj - 5 * Ms - 67.6) - 0.056 * sin(2 * Mj - 2 * Ms + 21) + 0.042 * sin(3 * Mj - 5 * Ms + 21)
      - 0.036 * sin(Mj - 2 * Ms) + 0.022 * cos(Mj - Ms) + 0.023 * sin(2 * Mj - 3 * Ms + 52) - 0.016 * sin(Mj - 5 * Ms - 69);
  } else if (name === 'saturn') {
    lon += 0.812 * sin(2 * Mj - 5 * Ms - 67.6) - 0.229 * cos(2 * Mj - 4 * Ms - 2) + 0.119 * sin(Mj - 2 * Ms - 3)
      + 0.046 * sin(2 * Mj - 6 * Ms - 69) + 0.014 * sin(Mj - 3 * Ms + 32);
    lat += -0.020 * cos(2 * Mj - 4 * Ms - 2) + 0.018 * sin(2 * Mj - 6 * Ms - 49);
  } else {
    lon += 0.040 * sin(Ms - 2 * Mu + 6) + 0.035 * sin(Ms - 3 * Mu + 33) - 0.015 * sin(Mj - Mu + 20);
  }
  return sph2cart(norm360(lon), lat, r);
}
function helioOfDate(name, jdt) { // вектор в екліптиці дати, а.о.
  const T = centuries(jdt);
  const th = (root.__theory || {})[name] || ((name === 'jupiter' || name === 'saturn') ? 'schlyter' : 't1');
  let v;
  if (th === 'schlyter' && (name === 'jupiter' || name === 'saturn' || name === 'uranus')) return schlyterHelio(name, jdt - 2451543.5);
  if (th === 't2' && EL2[name]) v = standishHelio2(name, T); else v = standishHelio(name, T);
  const s = cart2sph(v), p = precessEcl(s.lon, s.lat, T);
  return sph2cart(p.lon, p.lat, s.r);
}
function earthHelio(jdt) {
  const T = centuries(jdt);
  const emb = helioOfDate('emb', jdt);
  const m = moonTrue(T), k = 0.0121506683, mv = sph2cart(m.lon, m.lat, m.dist / 149597870.7);
  return [emb[0] - k * mv[0], emb[1] - k * mv[1], emb[2] - k * mv[2]];
}
const KAPPA = 20.49552 / 3600;
function aberrate(lon, lat, T, sunLon) {
  const e = 0.016708634 - 0.000042037 * T, pi = 102.93735 + 1.71946 * T + 0.00046 * T * T;
  const dl = (-KAPPA * cos(sunLon - lon) + e * KAPPA * cos(pi - lon)) / cos(lat);
  const db = -KAPPA * sin(lat) * (sin(sunLon - lon) - e * sin(pi - lon));
  return { lon: lon + dl, lat: lat + db };
}
function sunPos(jdt) {
  const T = centuries(jdt), E = earthHelio(jdt), s = cart2sph(E), nu = nutation(T);
  return { lon: norm360(s.lon + 180 - 20.4898 / 3600 / s.r + nu.dpsi), lat: -s.lat, dist: s.r };
}
function planetPos(name, jdt) {
  const T = centuries(jdt), E = earthHelio(jdt), nu = nutation(T);
  let tau = 0, g;
  for (let k = 0; k < 3; k++) {
    const P = helioOfDate(name, jdt - tau);
    g = [P[0] - E[0], P[1] - E[1], P[2] - E[2]];
    tau = 0.0057755183 * Math.hypot(g[0], g[1], g[2]);
  }
  const s = cart2sph(g), sunTrue = norm360(cart2sph(E).lon + 180);
  const ab = aberrate(s.lon, s.lat, T, sunTrue);
  return { lon: norm360(ab.lon + nu.dpsi), lat: ab.lat, dist: s.r };
}
function meanNode(T) { return norm360(125.0445479 - 1934.1362891 * T + 0.0020754 * T * T + T ** 3 / 467441 - T ** 4 / 60616000); }
function trueNode(T) { // оскулюючий вузол орбіти Місяця (як у Swiss Ephemeris «true node»)
  const h = 0.02 / 36525, p = t => { const m = moonTrue(t); return sph2cart(m.lon, m.lat, m.dist); };
  const r0 = p(T), r1 = p(T - h), r2 = p(T + h), dt = 0.04;
  const v = [(r2[0] - r1[0]) / dt, (r2[1] - r1[1]) / dt, (r2[2] - r1[2]) / dt];
  const hx = r0[1] * v[2] - r0[2] * v[1], hy = r0[2] * v[0] - r0[0] * v[2];
  return norm360(atan2(hx, -hy) + nutation(T).dpsi);
}
function meanLilith(T) { return norm360(83.3532465 + 4069.0137287 * T - 0.0103200 * T * T - T ** 3 / 80053 + T ** 4 / 18999000 + 180 + nutation(T).dpsi); }

const BODIES = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'node', 'lilith'];
function bodyPos(id, jdUT) { // тропічна, істинне рівнодення дати
  const jdt = jdTT(jdUT), T = centuries(jdt);
  if (id === 'sun') return sunPos(jdt);
  if (id === 'moon') { const m = moonTrue(T); return { lon: norm360(m.lon + nutation(T).dpsi), lat: m.lat, dist: m.dist / 149597870.7 }; }
  if (id === 'node') return { lon: trueNode(T), lat: 0, dist: 0 };
  if (id === 'lilith') return { lon: meanLilith(T), lat: 0, dist: 0 };
  return planetPos(id, jdt);
}
const lonOf = (id, jd) => bodyPos(id, jd).lon;
function speedOf(id, jd) {
  const h = id === 'moon' ? 0.02 : 0.1;
  return norm180(lonOf(id, jd + h) - lonOf(id, jd - h)) / (2 * h);
}

/* ---------- аянамша ---------- */
const AYAN = { trop: null, lahiri: 23.85306, fagan: 24.74030 };
function ayanamsa(sys, jdUT) {
  if (!AYAN[sys]) return 0;
  const T = (jdUT - J2000) / 36525;
  return AYAN[sys] + (5028.796195 * T + 1.1054348 * T * T) / 3600;
}

/* ---------- будинки ---------- */
function ascAt(ramc, eps, lat) { return norm360(atan2(cos(ramc), -(sin(ramc) * cos(eps) + tan(lat) * sin(eps)))); }
function mcOf(ramc, eps) { let m = atan2(sin(ramc), cos(ramc) * cos(eps)); return norm360(m); }
function lonFromRA(ra, eps) { return norm360(atan2(sin(ra), cos(ra) * cos(eps))); }
const HOUSE_SYSTEMS = {
  P: 'Плацідус', K: 'Кох', O: 'Порфірій', R: 'Регіомонтан', C: 'Кампанус', B: 'Алкабіцій',
  T: 'Топоцентрична', E: 'Рівнобедрена (від ASC)', W: 'Цілі знаки', M: 'Меридіанна'
};
function houses(ramc, eps, lat, sys) {
  const asc = ascAt(ramc, eps, lat), mc = mcOf(ramc, eps);
  const c = new Array(13);
  const polar = Math.abs(lat) > 90 - eps - 0.2;
  if (polar && ['P', 'K', 'B'].includes(sys)) sys = 'O';
  c[1] = asc; c[10] = mc;
  const fin = () => { c[4] = norm360(c[10] + 180); c[7] = norm360(c[1] + 180); c[5] = norm360(c[11] + 180); c[6] = norm360(c[12] + 180); c[8] = norm360(c[2] + 180); c[9] = norm360(c[3] + 180); return c; };
  if (sys === 'E') { for (let i = 1; i <= 12; i++) c[i] = norm360(asc + 30 * (i - 1)); return { cusps: c, asc, mc, system: sys }; }
  if (sys === 'W') { const s = Math.floor(asc / 30) * 30; for (let i = 1; i <= 12; i++) c[i] = norm360(s + 30 * (i - 1)); return { cusps: c, asc, mc, system: sys }; }
  if (sys === 'M') { for (let i = 1; i <= 12; i++) c[i] = lonFromRA(ramc + 30 * (i - 10), eps); return { cusps: c, asc, mc, system: sys }; }
  if (sys === 'O') {
    const q1 = norm360(asc - mc), q2 = norm360(norm360(mc + 180) - asc); // дуга MC→ASC (зодіакальна)
    const d1 = norm360(asc - mc) / 3, d2 = norm360(norm360(mc + 180) - asc) / 3;
    c[11] = norm360(mc + d1); c[12] = norm360(mc + 2 * d1); c[2] = norm360(asc + d2); c[3] = norm360(asc + 2 * d2);
    return { cusps: fin(), asc, mc, system: sys };
  }
  if (sys === 'P') {
    const iter = (f, up) => {
      let ra = ramc + (up ? f * 90 : 0), lam = lonFromRA(ra, eps);
      for (let k = 0; k < 60; k++) {
        const dec = asin(sin(eps) * sin(lam));
        const ad = asin(tan(lat) * tan(dec));
        let ra2;
        if (up === 1) ra2 = ramc + f * (90 + ad);                 // 11, 12 (f=1/3, 2/3 DSA)
        else ra2 = ramc + 180 - f * (90 - ad);                    // 2, 3 (f=2/3, 1/3 NSA)
        const l2 = lonFromRA(ra2, eps);
        if (Math.abs(norm180(l2 - lam)) < 1e-9) { lam = l2; break; }
        lam = l2;
      }
      return lam;
    };
    c[11] = iter(1 / 3, 1); c[12] = iter(2 / 3, 1); c[2] = iter(2 / 3, 0); c[3] = iter(1 / 3, 0);
    return { cusps: fin(), asc, mc, system: sys };
  }
  if (sys === 'B') {
    const dec = asin(sin(eps) * sin(asc)), ad = asin(tan(lat) * tan(dec)), dsa = 90 + ad, nsa = 90 - ad;
    c[11] = lonFromRA(ramc + dsa / 3, eps); c[12] = lonFromRA(ramc + 2 * dsa / 3, eps);
    c[2] = lonFromRA(ramc + 180 - 2 * nsa / 3, eps); c[3] = lonFromRA(ramc + 180 - nsa / 3, eps);
    return { cusps: fin(), asc, mc, system: sys };
  }
  if (sys === 'K') {
    const dec = asin(sin(eps) * sin(mc)), ad = asin(tan(lat) * tan(dec)), dsa = 90 + ad;
    c[11] = ascAt(ramc - 2 * dsa / 3, eps, lat); c[12] = ascAt(ramc - dsa / 3, eps, lat);
    c[2] = ascAt(ramc + dsa / 3, eps, lat); c[3] = ascAt(ramc + 2 * dsa / 3, eps, lat);
    return { cusps: fin(), asc, mc, system: sys };
  }
  const tl = tan(lat);
  if (sys === 'R' || sys === 'T') {
    const f1 = sys === 'R' ? 0.5 : 1 / 3, f2 = sys === 'R' ? sin(60) : 2 / 3;
    const l1 = Math.atan(tl * f1) * R2D, l2 = Math.atan(tl * f2) * R2D;
    c[11] = ascAt(ramc - 60, eps, l1); c[12] = ascAt(ramc - 30, eps, l2); c[2] = ascAt(ramc + 30, eps, l2); c[3] = ascAt(ramc + 60, eps, l1);
    return { cusps: fin(), asc, mc, system: sys };
  }
  if (sys === 'C') {
    const cl = Math.max(cos(lat), 1e-9);
    const l1 = asin(sin(lat) / 2), l2 = asin(Math.sqrt(3) / 2 * sin(lat));
    const x1 = Math.atan(Math.sqrt(3) / cl) * R2D, x2 = Math.atan(1 / Math.sqrt(3) / cl) * R2D;
    c[11] = ascAt(ramc - x1, eps, l1); c[12] = ascAt(ramc - x2, eps, l2); c[2] = ascAt(ramc + x2, eps, l2); c[3] = ascAt(ramc + x1, eps, l1);
    return { cusps: fin(), asc, mc, system: sys };
  }
  return houses(ramc, eps, lat, 'P');
}
function houseOf(lon, cusps) {
  for (let i = 1; i <= 12; i++) {
    const a = cusps[i], b = cusps[i % 12 + 1];
    if (norm360(lon - a) < norm360(b - a) || (norm360(b - a) === 0)) return i;
  }
  return 1;
}

/* ---------- карта ---------- */
const SIGNS = ['Овен', 'Телець', 'Близнюки', 'Рак', 'Лев', 'Діва', 'Терези', 'Скорпіон', 'Стрілець', 'Козоріг', 'Водолій', 'Риби'];
function castChart(o) {
  const jd = o.jd, lat = o.lat, lon = o.lon, sys = o.hsys || 'P', zod = o.zodiac || 'trop';
  const jdt = jdTT(jd), T = centuries(jdt), nu = nutation(T), eps = meanObliq(T) + nu.deps;
  const ramc = norm360(gmst(jd) + nu.dpsi * cos(eps) + lon);
  const ay = ayanamsa(zod, jd);
  const H = houses(ramc, eps, lat, sys);
  const cusps = H.cusps.map(v => v === undefined ? v : norm360(v - ay));
  const bodies = [];
  for (const id of BODIES) {
    if (id === 'node' && o.meanNode) { /* середній вузол */ }
    const p = bodyPos(id, jd);
    let l = p.lon;
    if (id === 'node' && o.meanNode) l = norm360(meanNode(T) + nu.dpsi);
    const sp = speedOf(id, jd);
    const bl = norm360(l - ay);
    bodies.push({ id, lon: bl, lat: p.lat, dist: p.dist, speed: sp, retro: sp < 0 && id !== 'sun' && id !== 'moon', house: houseOf(bl, cusps) });
  }
  const nd = bodies.find(b => b.id === 'node');
  bodies.push({ id: 'snode', lon: norm360(nd.lon + 180), lat: 0, speed: nd.speed, retro: true, house: houseOf(norm360(nd.lon + 180), cusps) });
  const sun = bodies[0], moon = bodies[1];
  const asc = cusps[1], mc = cusps[10];
  const day = houseOf(sun.lon, cusps) >= 7; // Сонце над горизонтом: будинки 7–12
  const lonN = x => norm360(x);
  // Вертекс і Ест-пойнт
  let vx = ascAt(ramc + 180, eps, 90 - Math.abs(lat)); if (lat < 0) vx = norm360(vx + 180);
  vx = norm360(vx - ay);
  const ep = norm360(ascAt(ramc, eps, 0) - ay);
  const fort = day ? lonN(asc + moon.lon - sun.lon) : lonN(asc + sun.lon - moon.lon);
  const spirit = day ? lonN(asc + sun.lon - moon.lon) : lonN(asc + moon.lon - sun.lon);
  const points = [
    { id: 'asc', lon: asc, house: 1 }, { id: 'mc', lon: mc, house: 10 },
    { id: 'dsc', lon: norm360(asc + 180), house: 7 }, { id: 'ic', lon: norm360(mc + 180), house: 4 },
    { id: 'vertex', lon: vx, house: houseOf(vx, cusps) }, { id: 'east', lon: ep, house: houseOf(ep, cusps) },
    { id: 'fortune', lon: fort, house: houseOf(fort, cusps) }, { id: 'spirit', lon: spirit, house: houseOf(spirit, cusps) }
  ];
  return { jd, lat, lon, hsys: H.system, zodiac: zod, eps, ramc, ayanamsa: ay, cusps, asc, mc, bodies, points, day };
}
const getBody = (ch, id) => ch.bodies.find(b => b.id === id) || ch.points.find(p => p.id === id);

/* ---------- аспекти ---------- */
const ASPECTS = [
  { id: 'conj', angle: 0, orb: 8, major: true, sym: '☌', kind: 'neutral' },
  { id: 'opp', angle: 180, orb: 8, major: true, sym: '☍', kind: 'hard' },
  { id: 'tri', angle: 120, orb: 7, major: true, sym: '△', kind: 'soft' },
  { id: 'sq', angle: 90, orb: 7, major: true, sym: '□', kind: 'hard' },
  { id: 'sex', angle: 60, orb: 5, major: true, sym: '⚹', kind: 'soft' },
  { id: 'qcx', angle: 150, orb: 3, major: false, sym: '⚻', kind: 'adjust' },
  { id: 'ssx', angle: 30, orb: 2, major: false, sym: '⚺', kind: 'minor' },
  { id: 'ssq', angle: 45, orb: 2, major: false, sym: '∠', kind: 'hard' },
  { id: 'sesq', angle: 135, orb: 2, major: false, sym: '⚼', kind: 'hard' },
  { id: 'qui', angle: 72, orb: 1.5, major: false, sym: 'Q', kind: 'minor' },
  { id: 'bqu', angle: 144, orb: 1.5, major: false, sym: 'bQ', kind: 'minor' }
];
const DEFAULT_ORBS = Object.fromEntries(ASPECTS.map(a => [a.id, a.orb]));
function findAspect(lonA, spA, lonB, spB, cfg) {
  const orbs = (cfg && cfg.orbs) || DEFAULT_ORBS, minor = !cfg || cfg.minor !== false, scale = (cfg && cfg.scale) || 1;
  const sep = Math.abs(norm180(lonB - lonA));
  let best = null;
  for (const a of ASPECTS) {
    if (!a.major && !minor) continue;
    const lim = (orbs[a.id] != null ? orbs[a.id] : a.orb) * scale;
    const d = Math.abs(sep - a.angle);
    if (d <= lim && (!best || d < best.orb)) best = { asp: a.id, angle: a.angle, orb: d, sep };
  }
  if (!best) return null;
  const h = 0.05, sepN = Math.abs(norm180((lonB + (spB || 0) * h) - (lonA + (spA || 0) * h)));
  best.applying = Math.abs(sepN - best.angle) < best.orb;
  return best;
}
function chartAspects(ch, cfg, ids) {
  const list = (ids || ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'node', 'lilith']);
  const pts = list.map(id => getBody(ch, id)).filter(Boolean);
  const extra = cfg && cfg.angles ? ['asc', 'mc'].map(id => getBody(ch, id)) : [];
  const all = pts.concat(extra), res = [];
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const A = all[i], B = all[j];
    if ((A.id === 'node' && B.id === 'snode') || (A.id === 'snode' && B.id === 'node')) continue;
    const small = ['node', 'lilith', 'snode'].includes(A.id) || ['node', 'lilith', 'snode'].includes(B.id);
    const asp = findAspect(A.lon, A.speed, B.lon, B.speed, Object.assign({}, cfg, { scale: (cfg && cfg.scale || 1) * (small ? 0.6 : 1) }));
    if (asp) res.push(Object.assign({ a: A.id, b: B.id }, asp));
  }
  return res.sort((x, y) => x.orb - y.orb);
}
function crossAspects(chA, chB, cfg, idsA, idsB) {
  const la = (idsA || ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'node', 'lilith', 'asc', 'mc']);
  const lb = (idsB || la), res = [];
  for (const ia of la) for (const ib of lb) {
    const A = getBody(chA, ia), B = getBody(chB, ib); if (!A || !B) continue;
    const small = ['node', 'lilith'].includes(ia) || ['node', 'lilith'].includes(ib);
    const asp = findAspect(A.lon, A.speed, B.lon, B.speed, Object.assign({}, cfg, { scale: (cfg && cfg.scale || 1) * (small ? 0.6 : 1) }));
    if (asp) res.push(Object.assign({ a: ia, b: ib }, asp));
  }
  return res.sort((x, y) => x.orb - y.orb);
}

/* ---------- гідності, патерни, баланс ---------- */
const RULERS = { 0: 'mars', 1: 'venus', 2: 'mercury', 3: 'moon', 4: 'sun', 5: 'mercury', 6: 'venus', 7: 'mars', 8: 'jupiter', 9: 'saturn', 10: 'saturn', 11: 'jupiter' };
const MODERN_RULERS = Object.assign({}, RULERS, { 7: 'pluto', 10: 'uranus', 11: 'neptune' });
const EXALT = { sun: 0, moon: 1, mercury: 5, venus: 11, mars: 9, jupiter: 3, saturn: 6 };
function dignity(id, signIdx) {
  const dom = { sun: [4], moon: [3], mercury: [2, 5], venus: [1, 6], mars: [0, 7], jupiter: [8, 11], saturn: [9, 10], uranus: [10], neptune: [11], pluto: [7] }[id];
  if (!dom) return null;
  if (dom.includes(signIdx)) return 'domicile';
  if (EXALT[id] === signIdx) return 'exaltation';
  if (dom.some(s => (s + 6) % 12 === signIdx)) return 'detriment';
  if (EXALT[id] != null && (EXALT[id] + 6) % 12 === signIdx) return 'fall';
  return null;
}
function balance(ch) {
  const ids = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'];
  const el = [0, 0, 0, 0], md = [0, 0, 0];
  const w = { sun: 2, moon: 2, mercury: 1, venus: 1, mars: 1, jupiter: 1, saturn: 1, uranus: 0.5, neptune: 0.5, pluto: 0.5 };
  for (const id of ids) { const s = Math.floor(getBody(ch, id).lon / 30); el[s % 4] += w[id]; md[s % 3] += w[id]; }
  const a = Math.floor(ch.asc / 30); el[a % 4] += 2; md[a % 3] += 2;
  const half = { n: 0, s: 0, e: 0, w: 0 };
  for (const id of ids) { const h = getBody(ch, id).house; if (h >= 7) half.s++; else half.n++; if (h >= 10 || h <= 3) half.e++; else half.w++; }
  return { elements: el, modes: md, hemispheres: half };
}
function patterns(ch, cfg) {
  const ids = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'];
  const orbs = Object.assign({}, DEFAULT_ORBS, { conj: 8, opp: 8, tri: 7, sq: 7, sex: 5, qcx: 3 }, cfg && cfg.orbs);
  const has = (a, b, ang, extra) => { const A = getBody(ch, a), B = getBody(ch, b); return Math.abs(Math.abs(Math.abs(norm180(A.lon - B.lon)) - ang)) <= (orbs[{ 0: 'conj', 180: 'opp', 120: 'tri', 90: 'sq', 60: 'sex', 150: 'qcx' }[ang]] + (extra || 0)); };
  const out = [];
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) for (let k = j + 1; k < ids.length; k++) {
    const t = [ids[i], ids[j], ids[k]];
    if (has(t[0], t[1], 120) && has(t[1], t[2], 120) && has(t[0], t[2], 120)) out.push({ type: 'grandtrine', ids: t });
    for (let r = 0; r < 3; r++) { // T-квадрат: опозиція + два квадрати
      const [p, q, f] = [t[r], t[(r + 1) % 3], t[(r + 2) % 3]];
      if (has(p, q, 180) && has(p, f, 90) && has(q, f, 90)) out.push({ type: 'tsquare', ids: [p, q, f], apex: f });
      if (has(p, q, 60) && has(p, f, 150) && has(q, f, 150)) out.push({ type: 'yod', ids: [p, q, f], apex: f });
    }
  }
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) for (let k = j + 1; k < ids.length; k++) for (let l = k + 1; l < ids.length; l++) {
    const q = [ids[i], ids[j], ids[k], ids[l]];
    const perms = [[0, 1, 2, 3], [0, 2, 1, 3], [0, 3, 1, 2]];
    for (const p of perms) {
      const [a, b, c, d] = p.map(x => q[x]);
      if (has(a, c, 180) && has(b, d, 180) && has(a, b, 90) && has(b, c, 90) && has(c, d, 90) && has(a, d, 90)) out.push({ type: 'grandcross', ids: q });
    }
  }
  // стелліум: 3+ планети в одному знаку (або в межах 10°)
  const sorted = ids.map(id => getBody(ch, id)).sort((a, b) => a.lon - b.lon);
  for (let s = 0; s < 12; s++) {
    const inS = sorted.filter(b => Math.floor(b.lon / 30) === s && !['uranus', 'neptune', 'pluto'].includes(b.id) || (Math.floor(b.lon / 30) === s && ['uranus', 'neptune', 'pluto'].includes(b.id)));
    if (inS.length >= 3) out.push({ type: 'stellium', ids: inS.map(b => b.id), sign: s });
  }
  // дедуплікація T-квадратів/йодів
  const seen = new Set();
  return out.filter(p => { const key = p.type + [...p.ids].sort().join(','); if (seen.has(key)) return false; seen.add(key); return true; });
}

/* ---------- транзити / прогресії / повернення ---------- */
const FAST = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'];
function bisect(f, a, b, n) { let fa = f(a); for (let i = 0; i < (n || 40); i++) { const m = (a + b) / 2, fm = f(m); if ((fa < 0) === (fm < 0)) { a = m; fa = fm; } else b = m; } return (a + b) / 2; }
function transitHits(natal, jdFrom, jdTo, cfg) {
  const orbCfg = Object.assign({}, cfg);
  const aspIds = cfg.aspects || ['conj', 'opp', 'tri', 'sq', 'sex'];
  const bodies = (cfg.transiting || FAST.slice(0, 10)).filter(id => cfg.moon || id !== 'moon');
  const targets = (cfg.targets || ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'node', 'asc', 'mc']);
  const res = [];
  for (const id of bodies) {
    const step = id === 'moon' ? 0.25 : id === 'mercury' || id === 'venus' || id === 'sun' || id === 'mars' ? 0.5 : 1;
    const times = [], lons = [];
    for (let t = jdFrom; t <= jdTo + step; t += step) { times.push(t); lons.push(lonOf(id, t)); }
    for (const tid of targets) {
      const tg = getBody(natal, tid); if (!tg) continue;
      for (const aid of aspIds) {
        const ang = ASPECTS.find(a => a.id === aid).angle;
        const angs = ang === 0 || ang === 180 ? [ang] : [ang, 360 - ang];
        for (const A of angs) {
          const g = x => norm180(x - tg.lon - A);
          for (let i = 0; i < times.length - 1; i++) {
            const g0 = g(lons[i]), g1 = g(lons[i + 1]);
            if (Math.abs(g0) < 30 && Math.abs(g1) < 30 && (g0 < 0) !== (g1 < 0) && times[i] <= jdTo) {
              const tt = bisect(t => g(lonOf(id, t)), times[i], times[i + 1], 30);
              if (tt >= jdFrom && tt <= jdTo) res.push({ jd: tt, body: id, target: tid, asp: aid, lon: lonOf(id, tt), retro: speedOf(id, tt) < 0 });
            }
          }
        }
      }
    }
  }
  return res.sort((a, b) => a.jd - b.jd);
}
function progressedJD(natalJD, targetJD) { return natalJD + (targetJD - natalJD) / 365.2422; }
function progressedChart(natal, targetJD, o) {
  const pj = progressedJD(natal.jd, targetJD);
  const ch = castChart({ jd: pj, lat: natal.lat, lon: natal.lon, hsys: natal.hsys, zodiac: natal.zodiac });
  // прогресивні MC/ASC за дугою RA Сонця
  const sunN = bodyPos('sun', natal.jd), sunP = bodyPos('sun', pj), eps = natal.eps;
  const ra = l => norm360(atan2(sin(l) * cos(eps), cos(l)));
  const ramcP = norm360(natal.ramc + norm180(ra(sunP.lon) - ra(sunN.lon)));
  const H = houses(ramcP, eps, natal.lat, natal.hsys);
  ch.cusps = H.cusps.map(v => v === undefined ? v : norm360(v - natal.ayanamsa)); ch.asc = ch.cusps[1]; ch.mc = ch.cusps[10];
  ch.points = [{ id: 'asc', lon: ch.asc, house: 1 }, { id: 'mc', lon: ch.mc, house: 10 }];
  ch.bodies.forEach(b => b.house = houseOf(b.lon, ch.cusps));
  ch.progJD = pj; ch.targetJD = targetJD;
  return ch;
}
function solarArc(natal, targetJD) {
  const pj = progressedJD(natal.jd, targetJD);
  const arc = norm360(lonOf('sun', pj) - lonOf('sun', natal.jd));
  const dir = {
    jd: natal.jd, arc, cusps: natal.cusps, bodies: natal.bodies.map(b => Object.assign({}, b, { lon: norm360(b.lon + arc), speed: 0, house: undefined })),
    points: natal.points.map(p => Object.assign({}, p, { lon: norm360(p.lon + arc) })), asc: norm360(natal.asc + arc), mc: norm360(natal.mc + arc)
  };
  dir.bodies.forEach(b => b.house = houseOf(b.lon, natal.cusps));
  return dir;
}
function findReturn(id, natalLon, jdStart, dir) {
  // наступне повернення тіла на natalLon після jdStart
  const rate = id === 'sun' ? 0.9856 : 13.176;
  let t = jdStart + norm360(natalLon - lonOf(id, jdStart)) / rate;
  for (let i = 0; i < 20; i++) { const d = norm180(natalLon - lonOf(id, t)); t += d / rate; if (Math.abs(d) < 1e-7) break; }
  return t;
}
function solarReturn(natal, year, loc) {
  const natLon = bodyPos('sun', natal.jd).lon;
  const start = julday(year, 1, 1, 0) + (natLon / 0.9856) * 0; // грубо: початок року
  const approx = julday(year, 1, 1, 0);
  const cal = jd2cal(natal.jd);
  const guess = julday(year, cal.m, cal.d, 12) - 5;
  const jd = findReturn('sun', natLon, guess, 1);
  const L = loc || natal;
  return castChart({ jd, lat: L.lat, lon: L.lon, hsys: natal.hsys, zodiac: natal.zodiac });
}
function composite(chA, chB, hsys) {
  const mid = (a, b) => { const d = norm180(b - a); return norm360(a + d / 2); };
  const ids = BODIES.concat(['snode']);
  const bodies = ids.map(id => { const A = getBody(chA, id), B = getBody(chB, id); return { id, lon: mid(A.lon, B.lon), lat: 0, speed: 0, retro: false }; });
  const asc = mid(chA.asc, chB.asc), mc = mid(chA.mc, chB.mc);
  const cusps = new Array(13); for (let i = 1; i <= 12; i++) cusps[i] = norm360(asc + 30 * (i - 1));
  bodies.forEach(b => b.house = houseOf(b.lon, cusps));
  return { jd: (chA.jd + chB.jd) / 2, lat: (chA.lat + chB.lat) / 2, lon: (chA.lon + chB.lon) / 2, cusps, asc, mc, bodies, points: [{ id: 'asc', lon: asc, house: 1 }, { id: 'mc', lon: mc, house: 10 }], hsys: 'E', composite: true };
}
function davison(chA, chB, hsys, zodiac) {
  return castChart({ jd: (chA.jd + chB.jd) / 2, lat: (chA.lat + chB.lat) / 2, lon: (chA.lon + chB.lon) / 2, hsys, zodiac });
}

/* ---------- події неба ---------- */
function nextPhase(jd, target) {
  const el = j => norm360(lonOf('moon', j) - lonOf('sun', j));
  let t = jd + ((target - el(jd) + 360) % 360) / 12.19;
  for (let i = 0; i < 12; i++) { const d = norm180(target - el(t)); t += d / 12.19; if (Math.abs(d) < 1e-6) break; }
  return t;
}
function lunations(jdFrom, jdTo) {
  const out = []; let t = jdFrom;
  const targets = [0, 90, 180, 270];
  let cur = jdFrom - 1;
  while (cur < jdTo) {
    let best = null;
    for (const tg of targets) { const tt = nextPhase(cur, tg); if (tt > cur && (!best || tt < best.jd)) best = { jd: tt, phase: tg }; }
    if (!best) break; cur = best.jd + 1;
    if (best.jd >= jdFrom && best.jd <= jdTo) {
      const m = bodyPos('moon', best.jd), s = bodyPos('sun', best.jd);
      const item = { jd: best.jd, phase: best.phase, lon: best.phase === 180 ? m.lon : (best.phase === 0 ? s.lon : m.lon), moonLat: m.lat };
      if (best.phase === 0 && Math.abs(m.lat) < 1.55) item.eclipse = Math.abs(m.lat) < 0.9 ? 'solar-central' : 'solar-partial';
      if (best.phase === 180 && Math.abs(m.lat) < 1.55) item.eclipse = Math.abs(m.lat) < 0.5 ? 'lunar-total' : Math.abs(m.lat) < 1.0 ? 'lunar-partial' : 'lunar-penumbral';
      out.push(item);
    }
  }
  return out;
}
function scanSigns(id, jdFrom, jdTo) {
  const step = id === 'moon' ? 0.2 : (id === 'sun' || id === 'mercury' || id === 'venus' || id === 'mars') ? 0.5 : 2, out = [];
  let tPrev = jdFrom, sPrev = Math.floor(lonOf(id, jdFrom) / 30);
  for (let t = jdFrom + step; t <= jdTo + step; t += step) {
    const s = Math.floor(lonOf(id, t) / 30);
    if (s !== sPrev) {
      const edge = (id === 'node' ? 0 : 0);
      const toward = ((s - sPrev + 12) % 12) === 1 ? s : sPrev;
      const target = toward * 30;
      const tt = bisect(x => norm180(lonOf(id, x) - target), tPrev, t, 40);
      if (tt >= jdFrom && tt <= jdTo) out.push({ jd: tt, body: id, sign: s, from: sPrev, retro: ((s - sPrev + 12) % 12) !== 1 });
      sPrev = s;
    }
    tPrev = t;
  }
  return out;
}
function scanStations(id, jdFrom, jdTo) {
  const out = []; let prev = speedOf(id, jdFrom), tPrev = jdFrom;
  const step = id === 'mercury' ? 1 : 2;
  for (let t = jdFrom + step; t <= jdTo + step; t += step) {
    const sp = speedOf(id, t);
    if ((sp < 0) !== (prev < 0)) {
      const tt = bisect(x => speedOf(id, x), tPrev, t, 30);
      if (tt >= jdFrom && tt <= jdTo) out.push({ jd: tt, body: id, type: prev > 0 ? 'retro' : 'direct', lon: lonOf(id, tt) });
    }
    prev = sp; tPrev = t;
  }
  return out;
}
function moonVoC(jd, includeOuter) {
  const lon0 = lonOf('moon', jd), s = Math.floor(lon0 / 30);
  const ing = (target, from, dir) => { let t = from; for (let i = 0; i < 30; i++) { const d = norm180(target - lonOf('moon', t)); t += d / 13.2; if (Math.abs(d) < 1e-6) break; } return t; };
  const endT = ing(((s + 1) % 12) * 30, jd + (30 - lon0 % 30) / 13.2);
  const startT = ing(s * 30, jd - (lon0 % 30) / 13.2);
  const list = includeOuter ? ['sun', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'] : ['sun', 'mercury', 'venus', 'mars', 'jupiter', 'saturn'];
  const angs = [0, 60, 90, 120, 180];
  let last = startT, lastInfo = null;
  const step = 1 / 24, ts = []; for (let t = startT; t <= endT + step; t += step) ts.push(t);
  const ml = ts.map(t => lonOf('moon', t));
  for (const p of list) {
    const pl = ts.map(t => lonOf(p, t));
    for (const A of angs) for (const AA of (A === 0 || A === 180 ? [A] : [A, 360 - A])) {
      const g = i => norm180(ml[i] - pl[i] - AA);
      for (let i = 0; i < ts.length - 1; i++) {
        const g0 = g(i), g1 = g(i + 1);
        if (Math.abs(g0) < 30 && Math.abs(g1) < 30 && (g0 < 0) !== (g1 < 0)) {
          const tt = bisect(x => norm180(lonOf('moon', x) - lonOf(p, x) - AA), ts[i], ts[i + 1], 30);
          if (tt <= endT && tt > last) { last = tt; lastInfo = { body: p, angle: A }; }
        }
      }
    }
  }
  return { start: last, end: endT, signStart: startT, sign: s, lastAspect: lastInfo, active: jd >= last && jd <= endT };
}
function riseSet(jd0UTC, lat, lon, id, h0) { // jd0UTC — початок 24-годинного вікна (UT)
  const alt = t => {
    const p = bodyPos(id || 'sun', t), nu = nutation(centuries(jdTT(t))), eps = meanObliq(centuries(jdTT(t))) + nu.deps;
    const ra = atan2(sin(p.lon) * cos(eps) - tan(p.lat) * sin(eps), cos(p.lon)), dec = asin(sin(p.lat) * cos(eps) + cos(p.lat) * sin(eps) * sin(p.lon));
    const H = gmst(t) + nu.dpsi * cos(eps) + lon - ra;
    return asin(sin(lat) * sin(dec) + cos(lat) * cos(dec) * cos(H));
  };
  const th = h0 != null ? h0 : (id === 'moon' ? 0.125 : -0.8333);
  const res = { rise: null, set: null, noon: null };
  let prev = alt(jd0UTC) - th, tPrev = jd0UTC, mx = -99;
  for (let t = jd0UTC + 1 / 96; t <= jd0UTC + 1 + 1 / 96; t += 1 / 96) {
    const a = alt(t), v = a - th;
    if (a > mx) { mx = a; res.noon = t; }
    if (prev < 0 && v >= 0 && res.rise == null) res.rise = bisect(x => alt(x) - th, tPrev, t, 30);
    if (prev >= 0 && v < 0 && res.set == null) res.set = bisect(x => alt(x) - th, tPrev, t, 30);
    prev = v; tPrev = t;
  }
  return res;
}
const CHALDEAN = ['saturn', 'jupiter', 'mars', 'sun', 'venus', 'mercury', 'moon'];
const DAY_RULER = ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn'];
function planetaryHours(rise, set, nextRise, weekday) {
  const start = CHALDEAN.indexOf(DAY_RULER[weekday]), out = [];
  const dl = (set - rise) / 12, nl = (nextRise - set) / 12;
  for (let i = 0; i < 24; i++) {
    const t0 = i < 12 ? rise + i * dl : set + (i - 12) * nl, t1 = i < 12 ? rise + (i + 1) * dl : set + (i - 11) * nl;
    out.push({ n: i + 1, day: i < 12, start: t0, end: t1, ruler: CHALDEAN[(start + i) % 7] });
  }
  return out;
}

/* ---------- часові пояси ---------- */
const TZ_ALIAS = { 'Europe/Kyiv': 'Europe/Kiev', 'Europe/Kiev': 'Europe/Kyiv', 'Asia/Kolkata': 'Asia/Calcutta', 'Asia/Qostanay': 'Asia/Kostanay' };
function mkFmt(tz) {
  const opt = { hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' };
  try { return new Intl.DateTimeFormat('en-US', Object.assign({ timeZone: tz }, opt)); }
  catch (e) { if (TZ_ALIAS[tz]) return new Intl.DateTimeFormat('en-US', Object.assign({ timeZone: TZ_ALIAS[tz] }, opt)); throw e; }
}
function tzOffsetMs(tz, utcMs) {
  const f = mkFmt(tz);
  const p = {}; for (const x of f.formatToParts(new Date(Math.floor(utcMs / 1000) * 1000))) p[x.type] = x.value;
  const d = new Date(0); d.setUTCFullYear(+p.year, +p.month - 1, +p.day); d.setUTCHours(+p.hour % 24, +p.minute, +p.second, 0);
  return d.getTime() - Math.floor(utcMs / 1000) * 1000;
}
function localToJD(dateStr, timeStr, tz, offsetOverrideH) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const tp = (timeStr || '12:00').split(':').map(Number); const hh = tp[0] || 0, mi = tp[1] || 0, ss = tp[2] || 0;
  const loc = new Date(0); loc.setUTCFullYear(y, m - 1, d); loc.setUTCHours(hh, mi, ss, 0);
  const guess = loc.getTime();
  let off, note = '';
  if (offsetOverrideH != null && offsetOverrideH !== '') off = offsetOverrideH * 3600000;
  else {
    const zone = tz || 'UTC';
    try {
      off = tzOffsetMs(zone, guess);
      let utc = guess - off, off2 = tzOffsetMs(zone, utc);
      if (off2 !== off) { utc = guess - off2; const off3 = tzOffsetMs(zone, utc); if (off3 !== off2) note = 'Неоднозначний або неіснуючий місцевий час (перехід на літній/зимовий).'; off = off2; }
    } catch (e) { off = 0; note = 'Невідомий часовий пояс — використано UTC.'; }
  }
  const utcMs = guess - off;
  return { jd: utcMs / 86400000 + 2440587.5, offsetH: off / 3600000, note };
}
function jdToLocal(jd, tz, offsetOverrideH) {
  const utcMs = (jd - 2440587.5) * 86400000;
  let off = 0;
  if (offsetOverrideH != null && offsetOverrideH !== '') off = offsetOverrideH * 3600000;
  else { try { off = tzOffsetMs(tz || 'UTC', utcMs); } catch (e) { off = 0; } }
  const d = new Date(utcMs + off);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), s: d.getUTCSeconds(), wd: d.getUTCDay(), offsetH: off / 3600000 };
}

root.Astro = {
  julday, jd2cal, deltaT, jdTT, nutation, meanObliq, gmst, norm360, norm180, bodyPos, lonOf, speedOf, moonTrue, castChart, getBody,
  houses, houseOf, HOUSE_SYSTEMS, SIGNS, ASPECTS, DEFAULT_ORBS, findAspect, chartAspects, crossAspects, dignity, balance, patterns,
  transitHits, progressedChart, progressedJD, solarArc, findReturn, solarReturn, composite, davison, nextPhase, lunations, scanSigns, scanStations,
  moonVoC, riseSet, planetaryHours, localToJD, jdToLocal, tzOffsetMs, ayanamsa, BODIES, FAST, RULERS, MODERN_RULERS, CHALDEAN, DAY_RULER, sunPos, planetPos, meanNode, ascAt, mcOf, bisect
};
if (typeof module !== 'undefined') module.exports = root.Astro;
})(typeof window !== 'undefined' ? window : globalThis);
