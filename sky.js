// Low-precision Sun, Moon and star positions (good to a few hundredths of a degree for
// the Sun and ~0.3 deg for the Moon), for calibrating the compass against a known bearing.
// Depends on astro.js (D2R, R2D, wrap360, julianDate, gmst, precess, POLE_STARS).

function sunRaDec(jd) {
  const n = jd - 2451545.0;
  const L = wrap360(280.460 + 0.9856474 * n), g = wrap360(357.528 + 0.9856003 * n) * D2R;
  const lam = (L + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * D2R;
  const eps = (23.439 - 0.0000004 * n) * D2R;
  return { ra: wrap360(Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam)) * R2D),
           dec: Math.asin(Math.sin(eps) * Math.sin(lam)) * R2D, parallax: 0 };
}

function moonRaDec(jd) {
  const T = (jd - 2451545.0) / 36525;
  const s = (a) => Math.sin(a * D2R), c = (a) => Math.cos(a * D2R);
  const lam = 218.32 + 481267.881 * T + 6.29 * s(135.0 + 477198.87 * T) - 1.27 * s(259.3 - 413335.36 * T)
    + 0.66 * s(235.7 + 890534.22 * T) + 0.21 * s(269.9 + 954397.74 * T) - 0.19 * s(357.5 + 35999.05 * T)
    - 0.11 * s(186.5 + 966404.03 * T);
  const bet = 5.13 * s(93.3 + 483202.02 * T) + 0.28 * s(228.2 + 960400.89 * T)
    - 0.28 * s(318.3 + 6003.15 * T) - 0.17 * s(217.6 - 407332.21 * T);
  const par = 0.9508 + 0.0518 * c(135.0 + 477198.87 * T) + 0.0095 * c(259.3 - 413335.36 * T)
    + 0.0078 * c(235.7 + 890534.22 * T) + 0.0028 * c(269.9 + 954397.74 * T);
  const eps = (23.439 - 0.0130 * T) * D2R, l = lam * D2R, b = bet * D2R;
  const x = Math.cos(b) * Math.cos(l);
  const y = Math.cos(eps) * Math.cos(b) * Math.sin(l) - Math.sin(eps) * Math.sin(b);
  const z = Math.sin(eps) * Math.cos(b) * Math.sin(l) + Math.cos(eps) * Math.sin(b);
  return { ra: wrap360(Math.atan2(y, x) * R2D), dec: Math.asin(z) * R2D, parallax: par };
}

// RA/Dec (deg, of date) -> topocentric azimuth (from true north, clockwise) and altitude.
function raDecToAzAlt(ra, dec, parallax, date, latDeg, lonDeg) {
  const jd = julianDate(date);
  const H = (wrap360(gmst(jd) + lonDeg - ra)) * D2R, d = dec * D2R, p = latDeg * D2R;
  let alt = Math.asin(Math.sin(p) * Math.sin(d) + Math.cos(p) * Math.cos(d) * Math.cos(H)) * R2D;
  const az = wrap360(Math.atan2(-Math.sin(H) * Math.cos(d), Math.cos(p) * Math.sin(d) - Math.sin(p) * Math.cos(d) * Math.cos(H)) * R2D);
  alt -= parallax * Math.cos(alt * D2R);               // Moon's parallax (up to ~1 deg)
  if (alt > -1) alt += 1.02 / Math.tan((alt + 10.3 / (alt + 5.11)) * D2R) / 60; // refraction
  return { az, alt };
}

function bodyAzAlt(body, date, latDeg, lonDeg) {
  const jd = julianDate(date);
  if (body === 'sun') { const p = sunRaDec(jd); return raDecToAzAlt(p.ra, p.dec, 0, date, latDeg, lonDeg); }
  if (body === 'moon') { const p = moonRaDec(jd); return raDecToAzAlt(p.ra, p.dec, p.parallax, date, latDeg, lonDeg); }
  if (body === 'polaris') {
    const st = POLE_STARS.north, p = precess(st.ra, st.dec, jd);
    return raDecToAzAlt(p.ra, p.dec, 0, date, latDeg, lonDeg);
  }
  return null;
}

if (typeof module !== 'undefined') module.exports = { sunRaDec, moonRaDec, raDecToAzAlt, bodyAzAlt };
