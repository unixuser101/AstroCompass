// Pure maths helpers: device orientation -> pointing direction, and pole-star position.
const D2R = Math.PI / 180, R2D = 180 / Math.PI;

const wrap360 = (a) => ((a % 360) + 360) % 360;
const wrap180 = (a) => { a = wrap360(a); return a > 180 ? a - 360 : a; };

// W3C DeviceOrientation (Z-X'-Y'' intrinsic: alpha, beta, gamma) -> unit vector, in an
// East/North/Up frame, of the phone axis we use as the pointer.
//   mode 'top'  : the phone's +Y axis (out of the top edge)
//   mode 'back' : the phone's -Z axis (out of the back / camera side)
function pointingVector(alpha, beta, gamma, mode) {
  const cA = Math.cos(alpha * D2R), sA = Math.sin(alpha * D2R);
  const cB = Math.cos(beta * D2R), sB = Math.sin(beta * D2R);
  const cG = Math.cos(gamma * D2R), sG = Math.sin(gamma * D2R);
  if (mode === 'back') {
    return [-(cG * sA * sB + cA * sG), -(sA * sG - cA * cG * sB), -(cB * cG)];
  }
  return [-cB * sA, cA * cB, sB];
}

// ENU vector -> { az (deg from north, clockwise), alt (deg above horizon) }
function vecToAzAlt(v) {
  const [e, n, u] = v;
  return { az: wrap360(Math.atan2(e, n) * R2D), alt: Math.atan2(u, Math.hypot(e, n)) * R2D };
}

function julianDate(date) { return date.getTime() / 86400000 + 2440587.5; }

// Greenwich mean sidereal time (deg)
function gmst(jd) {
  const T = (jd - 2451545.0) / 36525;
  return wrap360(280.46061837 + 360.98564736629 * (jd - 2451545.0) + 0.000387933 * T * T - T * T * T / 38710000);
}

// IAU 1976 precession of J2000 RA/Dec (deg) to the equinox of date.
function precess(raDeg, decDeg, jd) {
  const T = (jd - 2451545.0) / 36525;
  const as = D2R / 3600;
  const zeta = (2306.2181 * T + 0.30188 * T * T + 0.017998 * T ** 3) * as;
  const z = (2306.2181 * T + 1.09468 * T * T + 0.018203 * T ** 3) * as;
  const th = (2004.3109 * T - 0.42665 * T * T - 0.041833 * T ** 3) * as;
  const a0 = raDeg * D2R, d0 = decDeg * D2R;
  const A = Math.cos(d0) * Math.sin(a0 + zeta);
  const B = Math.cos(th) * Math.cos(d0) * Math.cos(a0 + zeta) - Math.sin(th) * Math.sin(d0);
  const C = Math.sin(th) * Math.cos(d0) * Math.cos(a0 + zeta) + Math.cos(th) * Math.sin(d0);
  return { ra: wrap360((Math.atan2(A, B) + z) * R2D), dec: Math.asin(C) * R2D };
}

const POLE_STARS = {
  north: { name: 'Polaris', ra: (2 + 31 / 60 + 49.09 / 3600) * 15, dec: 89 + 15 / 60 + 50.8 / 3600 },
  south: { name: 'σ Octantis', ra: (21 + 8 / 60 + 46.86 / 3600) * 15, dec: -(88 + 57 / 60 + 23.4 / 3600) },
};

// Pole star hour angle and where it sits around the pole.
// Returns x,y on a unit circle in screen coords (x right, y down) for the naked-eye view
// when facing the pole; invert = rotate 180° for a polar scope.
function poleStar(date, lonDeg, south, invert) {
  const star = south ? POLE_STARS.south : POLE_STARS.north;
  const jd = julianDate(date);
  const p = precess(star.ra, star.dec, jd);
  const lst = wrap360(gmst(jd) + lonDeg);
  const ha = wrap360(lst - p.ra);              // deg
  const s = Math.sin(ha * D2R), c = Math.cos(ha * D2R);
  // Facing north the star circles counter-clockwise; facing south, clockwise.
  let x = south ? s : -s, y = -c;
  if (invert) { x = -x; y = -y; }
  const clock = wrap360(Math.atan2(x, -y) * R2D) / 30; // 0..12, 12 o'clock at top
  return { name: star.name, haHours: ha / 15, x, y, clock: clock === 0 ? 12 : clock,
           poleDistArcmin: (90 - Math.abs(p.dec)) * 60, raNow: p.ra, decNow: p.dec };
}

if (typeof module !== 'undefined') {
  module.exports = { pointingVector, vecToAzAlt, wrap180, wrap360, poleStar, precess, gmst, julianDate };
}
