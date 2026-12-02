// AstroCompass app logic.
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const KEY = 'astrocompass.settings';
  const DEFAULTS = {
    mode: 'top', night: false, dim: 0.6, avgWin: 3, tol: 0.5, vibrate: true,
    useManualLoc: false, mLat: null, mLon: null, useManualDecl: false, mDecl: 0,
    altOff: 0, azOff: 0, psInvert: true, lastFix: null, cal: null,
  };
  const S = Object.assign({}, DEFAULTS, safeParse(localStorage.getItem(KEY)));
  function safeParse(t) { try { return JSON.parse(t) || {}; } catch (e) { return {}; } }
  const save = () => localStorage.setItem(KEY, JSON.stringify(S));

  // ---------- state ----------
  let fix = S.lastFix;           // {lat, lon, alt, acc, t}
  let vec = null;                // averaged ENU pointing vector (magnetic frame)
  const samples = [];            // recent raw readings {t, alpha, beta, gamma}
  let jitter = null;             // spread of heading readings over the window (deg)
  let raw = null;                // last raw {alpha,beta,gamma}
  let haveAbsolute = false, lastEventAt = 0, wasAligned = false, wakeLock = null;

  // ---------- night vision ----------
  function applyNight() {
    document.documentElement.classList.toggle('night', !!S.night);
    document.documentElement.style.setProperty('--dim', S.dim);
    const txt = S.night ? '🔴 Night: on' : '🔴 Night';
    $('nightBtn').textContent = txt;
    $('nightBtn').setAttribute('aria-pressed', S.night);
    $('nightBtn0').textContent = 'Night vision: ' + (S.night ? 'on' : 'off');
    $('night').checked = S.night;
    document.querySelector('meta[name=theme-color]').content = '#000000';
  }
  function toggleNight() { S.night = !S.night; save(); applyNight(); }
  $('nightBtn').onclick = toggleNight;
  $('nightBtn0').onclick = toggleNight;

  // ---------- settings UI ----------
  const bind = (id, key, kind) => {
    const el = $(id);
    if (kind === 'check') el.checked = !!S[key]; else el.value = S[key] ?? '';
    el.addEventListener(kind === 'check' ? 'change' : 'input', () => {
      if (kind === 'check') S[key] = el.checked;
      else if (kind === 'num') { const v = parseFloat(el.value); S[key] = isFinite(v) ? v : (key in DEFAULTS && typeof DEFAULTS[key] === 'number' ? DEFAULTS[key] : null); }
      else S[key] = el.value;
      save(); applyNight();
    });
  };
  bind('mode', 'mode', 'text'); bind('night', 'night', 'check'); bind('dim', 'dim', 'num');
  bind('avgWin', 'avgWin', 'num'); bind('tol', 'tol', 'num'); bind('vibrate', 'vibrate', 'check');
  bind('useManualLoc', 'useManualLoc', 'check'); bind('mLat', 'mLat', 'num'); bind('mLon', 'mLon', 'num');
  bind('useManualDecl', 'useManualDecl', 'check'); bind('mDecl', 'mDecl', 'num');
  bind('altOff', 'altOff', 'num'); bind('azOff', 'azOff', 'num'); bind('psInvert', 'psInvert', 'check');
  $('mode').addEventListener('change', () => { vec = null; });

  $('zeroAlt').onclick = () => {
    if (!vec) return;
    const { alt } = vecToAzAlt(vec);
    S.altOff = +(-alt).toFixed(2); $('altOff').value = S.altOff; save();
  };
  $('resetCal').onclick = () => { S.altOff = 0; S.azOff = 0; $('altOff').value = 0; $('azOff').value = 0; save(); };

  // ---------- location ----------
  function location() {
    if (S.useManualLoc && isFinite(S.mLat) && isFinite(S.mLon) && S.mLat !== null && S.mLon !== null)
      return { lat: S.mLat, lon: S.mLon, alt: 0, src: 'manual' };
    if (fix) return { lat: fix.lat, lon: fix.lon, alt: fix.alt || 0, src: 'gps', acc: fix.acc, t: fix.t };
    return null;
  }
  function startGps() {
    if (!('geolocation' in navigator)) return;
    navigator.geolocation.watchPosition((p) => {
      fix = { lat: p.coords.latitude, lon: p.coords.longitude, alt: p.coords.altitude || 0,
              acc: p.coords.accuracy, t: Date.now() };
      S.lastFix = fix;
      if (S.mLat === null) { S.mLat = +fix.lat.toFixed(4); S.mLon = +fix.lon.toFixed(4); $('mLat').value = S.mLat; $('mLon').value = S.mLon; }
      save();
    }, (err) => { if (!fix) $('startMsg').textContent = 'Location: ' + err.message; },
    { enableHighAccuracy: true, maximumAge: 60000, timeout: 60000 });
  }
  $('gpsBtn').onclick = () => navigator.geolocation && navigator.geolocation.getCurrentPosition((p) => {
    fix = { lat: p.coords.latitude, lon: p.coords.longitude, alt: p.coords.altitude || 0, acc: p.coords.accuracy, t: Date.now() };
    S.lastFix = fix; S.mLat = +fix.lat.toFixed(4); S.mLon = +fix.lon.toFixed(4);
    $('mLat').value = S.mLat; $('mLon').value = S.mLon; save();
  }, (e) => alertLine('GPS: ' + e.message), { enableHighAccuracy: true, timeout: 30000, maximumAge: 0 });

  let declCache = { key: '', val: 0 };
  function declination(loc) {
    if (S.useManualDecl && isFinite(S.mDecl)) return { val: S.mDecl, src: 'manual' };
    if (!loc) return null;
    const key = loc.lat.toFixed(2) + ',' + loc.lon.toFixed(2);
    if (key !== declCache.key) {
      declCache = { key, val: wmmDeclination(loc.lat, loc.lon, (loc.alt || 0) / 1000, decimalYear(new Date())).declination };
    }
    return { val: declCache.val, src: 'WMM2025' };
  }

  // ---------- sensors ----------
  function onOrientation(e) {
    if (e.alpha == null || e.beta == null || e.gamma == null) return;
    const absolute = e.type === 'deviceorientationabsolute' || e.absolute === true;
    let alpha = e.alpha;
    if (!absolute) {
      if (typeof e.webkitCompassHeading === 'number') alpha = 360 - e.webkitCompassHeading; // iOS
      else { if (!haveAbsolute) setStatus('No compass reference from this browser', 'far'); return; }
    }
    haveAbsolute = true; lastEventAt = performance.now();
    raw = { alpha, beta: e.beta, gamma: e.gamma };
    const t = performance.now();
    samples.push({ t, alpha, beta: e.beta, gamma: e.gamma });
    while (samples.length && t - samples[0].t > 20000) samples.shift();
  }

  // Mean pointing over the last `sec` seconds (vector mean, so 359 and 1 average to 0).
  function average(sec, mode, sinceT) {
    const now = performance.now(), from = Math.max(now - sec * 1000, sinceT || 0);
    const sum = [0, 0, 0], vs = [];
    for (let i = samples.length - 1; i >= 0 && samples[i].t >= from; i--) {
      const s = samples[i], v = pointingVector(s.alpha, s.beta, s.gamma, mode);
      vs.push(v); sum[0] += v[0]; sum[1] += v[1]; sum[2] += v[2];
    }
    if (!vs.length) return null;
    const mean = sum.map((c) => c / vs.length), m = vecToAzAlt(mean);
    let sq = 0;
    for (const v of vs) { const d = wrap180(vecToAzAlt(v).az - m.az); sq += d * d; }
    return { vec: mean, az: m.az, alt: m.alt, n: vs.length, jitter: Math.sqrt(sq / vs.length) };
  }

  async function start() {
    $('startMsg').textContent = '';
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
        const r = await DeviceOrientationEvent.requestPermission();
        if (r !== 'granted') throw new Error('Motion sensor permission denied');
      }
    } catch (err) { $('startMsg').textContent = err.message; return; }
    if ('ondeviceorientationabsolute' in window) window.addEventListener('deviceorientationabsolute', onOrientation);
    else window.addEventListener('deviceorientation', onOrientation);
    startGps();
    requestWakeLock();
    $('startOverlay').classList.add('hidden');
    requestAnimationFrame(frame);
    // Only works when installed/fullscreen; never wait on it.
    try { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('portrait').catch(() => {}); } catch (e) {}
  }
  $('startBtn').onclick = start;

  async function requestWakeLock() {
    try { if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) {}
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') requestWakeLock(); });

  // ---------- rendering ----------
  const fmt = (v, d = 1) => (v == null || !isFinite(v)) ? '–' : v.toFixed(d);
  const fmtLat = (v) => Math.abs(v).toFixed(4) + '°' + (v >= 0 ? 'N' : 'S');
  const fmtLon = (v) => Math.abs(v).toFixed(4) + '°' + (v >= 0 ? 'E' : 'W');
  function setStatus(text, cls) { const el = $('status'); el.textContent = text; el.className = cls || ''; }
  function alertLine(t) { setStatus(t, 'far'); }
  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  const scope = $('scope'), ctx = scope.getContext('2d');
  let lastPs = 0;

  function frame() {
    requestAnimationFrame(frame);
    const avg = average(Math.min(Math.max(S.avgWin || 3, 0.2), 10), S.mode);
    vec = avg ? avg.vec : null; jitter = avg ? avg.jitter : null;
    $('jit').textContent = jitter == null ? '–' : `±${jitter.toFixed(2)}° (${avg.n} readings)`;
    $('calInfo').textContent = S.cal ? `${S.cal.src}, ${S.azOff >= 0 ? '+' : ''}${(+S.azOff).toFixed(2)}°, ${new Date(S.cal.at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}` : (S.azOff ? `manual ${S.azOff}°` : 'none');
    const loc = location();
    const dec = declination(loc);
    const south = loc ? loc.lat < 0 : false;
    const tgtAz = south ? 180 : 0;
    const tgtAlt = loc ? Math.abs(loc.lat) : null;

    $('tgtName').textContent = loc ? (south ? 'South celestial pole' : 'North celestial pole') : 'Need location';
    $('tgtVals').textContent = loc ? `${tgtAz.toFixed(1)}° / ${tgtAlt.toFixed(2)}°` : '–';
    $('loc').textContent = loc ? `${fmtLat(loc.lat)} ${fmtLon(loc.lon)}${loc.src === 'gps' ? ` ±${Math.round(loc.acc || 0)}m` : ' (manual)'}` : 'waiting for GPS…';
    $('decl').textContent = dec ? `${dec.val >= 0 ? '+' : ''}${dec.val.toFixed(2)}° ${dec.val >= 0 ? 'E' : 'W'} (${dec.src})` : '–';

    let azErr = null, altErr = null, cur = null;
    if (vec && performance.now() - lastEventAt < 3000) {
      const m = vecToAzAlt(vec);
      const trueAz = wrap360(m.az + (dec ? dec.val : 0) + (S.azOff || 0));
      const alt = m.alt + (S.altOff || 0);
      cur = { magAz: wrap360(m.az + (S.azOff || 0)), trueAz, alt };
      $('hdgTrue').textContent = fmt(trueAz) + '°';
      $('hdgMag').textContent = fmt(cur.magAz) + '°';
      $('altNow').textContent = fmt(alt, 2) + '°';
      const roll = S.mode === 'top' && raw ? raw.gamma : null;
      $('rollNow').textContent = roll == null ? '–' : fmt(roll) + '°';
      if (loc && dec) { azErr = wrap180(trueAz - tgtAz); altErr = alt - tgtAlt; }
    } else if (haveAbsolute) {
      setStatus('Sensor stalled. Is the screen on?', 'far');
    }

    // Guidance text
    const tol = S.tol || 0.5;
    const cls = (e) => Math.abs(e) <= tol ? 'ok' : Math.abs(e) <= tol * 4 ? 'near' : 'far';
    if (azErr != null) {
      $('azErr').textContent = (azErr > 0 ? '+' : '') + azErr.toFixed(1) + '°';
      $('azErr').className = 'val ' + cls(azErr);
      $('azDir').textContent = Math.abs(azErr) <= tol ? '✓ on target'
        : azErr > 0 ? '◀ turn LEFT (anticlockwise)' : 'turn RIGHT (clockwise) ▶';
      $('altErr').textContent = (altErr > 0 ? '+' : '') + altErr.toFixed(1) + '°';
      $('altErr').className = 'val ' + cls(altErr);
      $('altDir').textContent = Math.abs(altErr) <= tol ? '✓ on target' : altErr > 0 ? '▼ LOWER' : '▲ RAISE';
      const aligned = Math.abs(azErr) <= tol && Math.abs(altErr) <= tol;
      if (aligned) setStatus('ALIGNED ✓  refine with polar scope', 'ok');
      else setStatus(`Off by ${Math.hypot(azErr * Math.cos(tgtAlt * D2R), altErr).toFixed(1)}° on the sky`, cls(Math.max(Math.abs(azErr), Math.abs(altErr))));
      if (aligned && !wasAligned && S.vibrate && navigator.vibrate) navigator.vibrate([60, 60, 60]);
      wasAligned = aligned;
    } else {
      ['azErr', 'altErr'].forEach((id) => { $(id).textContent = '–'; $(id).className = 'val'; });
      $('azDir').textContent = ''; $('altDir').textContent = '';
      if (!haveAbsolute) setStatus('Waiting for compass…', 'near');
      else if (!loc) setStatus('Waiting for location (or enter it in Settings)', 'near');
    }

    drawScope(azErr, altErr, tol, south);
    const now = performance.now();
    if (now - lastPs > 1000 && loc) { lastPs = now; drawPolarScope(loc, south); }
  }

  function drawScope(azErr, altErr, tol, south) {
    const W = scope.width, H = scope.height, cx = W / 2, cy = H / 2, R = W / 2 - 34;
    const fg = css('--fg'), muted = css('--muted'), line = css('--line'), good = css('--good'), dot = css('--dot'), bad = css('--bad');
    ctx.clearRect(0, 0, W, H);
    // pick a scale so the dot is visible
    const err = azErr == null ? 10 : Math.max(Math.abs(azErr), Math.abs(altErr));
    const range = err > 10 ? 30 : err > 3 ? 10 : err > 1 ? 3 : 1;
    const k = R / range;
    ctx.lineWidth = 2; ctx.strokeStyle = line;
    for (let i = 1; i <= 3; i++) { ctx.beginPath(); ctx.arc(cx, cy, (R * i) / 3, 0, 2 * Math.PI); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy); ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R); ctx.stroke();
    // tolerance zone
    ctx.strokeStyle = good; ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.arc(cx, cy, Math.min(tol * k, R), 0, 2 * Math.PI); ctx.stroke(); ctx.setLineDash([]);
    // labels
    ctx.fillStyle = muted; ctx.font = '22px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(`±${range}°`, cx + R - 30, cy - R + 14);
    ctx.fillText('too high', cx, 14); ctx.fillText('too low', cx, H - 14);
    ctx.save(); ctx.translate(16, cy); ctx.rotate(-Math.PI / 2); ctx.fillText(south ? 'too far E' : 'too far W', 0, 0); ctx.restore();
    ctx.save(); ctx.translate(W - 16, cy); ctx.rotate(Math.PI / 2); ctx.fillText(south ? 'too far W' : 'too far E', 0, 0); ctx.restore();
    // pole marker
    ctx.strokeStyle = fg; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx - 12, cy); ctx.lineTo(cx + 12, cy); ctx.moveTo(cx, cy - 12); ctx.lineTo(cx, cy + 12); ctx.stroke();
    if (azErr == null) return;
    // pointer dot: right = pointing too far clockwise, up = too high
    let x = azErr * k, y = -altErr * k;
    const d = Math.hypot(x, y);
    const clipped = d > R;
    if (clipped) { x *= R / d; y *= R / d; }
    const aligned = Math.abs(azErr) <= tol && Math.abs(altErr) <= tol;
    ctx.fillStyle = aligned ? good : clipped ? bad : dot;
    ctx.beginPath(); ctx.arc(cx + x, cy + y, aligned ? 18 : 14, 0, 2 * Math.PI); ctx.fill();
    ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 2; ctx.setLineDash([4, 6]);
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + x, cy + y); ctx.stroke(); ctx.setLineDash([]);
  }

  function drawPolarScope(loc, south) {
    const ps = poleStar(new Date(), loc.lon, south, !!S.psInvert);
    const c = $('ps'), g = c.getContext('2d');
    const W = c.width, cx = W / 2, cy = W / 2, R = W / 2 - 40;
    const fg = css('--fg'), muted = css('--muted'), line = css('--line'), accent = css('--accent');
    g.clearRect(0, 0, W, W);
    g.strokeStyle = line; g.lineWidth = 2;
    g.beginPath(); g.arc(cx, cy, R, 0, 2 * Math.PI); g.stroke();
    g.fillStyle = muted; g.font = '20px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let h = 1; h <= 12; h++) {
      const a = (h * 30) * D2R;
      g.fillText(String(h), cx + Math.sin(a) * (R + 22), cy - Math.cos(a) * (R + 22));
    }
    g.strokeStyle = fg; g.beginPath(); g.moveTo(cx - 8, cy); g.lineTo(cx + 8, cy); g.moveTo(cx, cy - 8); g.lineTo(cx, cy + 8); g.stroke();
    g.fillStyle = accent; g.beginPath(); g.arc(cx + ps.x * R, cy + ps.y * R, 9, 0, 2 * Math.PI); g.fill();
    const hh = Math.floor(ps.haHours), mm = Math.floor((ps.haHours - hh) * 60);
    const ch = Math.floor(ps.clock), cm = Math.round((ps.clock - ch) * 60);
    const clockTxt = `${ch === 0 ? 12 : ch}:${String(cm % 60).padStart(2, '0')}`;
    $('psSummary').textContent = `${ps.name} at ${clockTxt} o'clock`;
    $('psText').textContent = `${ps.name} hour angle ${hh}h ${String(mm).padStart(2, '0')}m, ${ps.poleDistArcmin.toFixed(1)}′ from the pole. ` +
      `Shown ${S.psInvert ? 'as seen through an inverting polar scope (rotated 180°)' : 'as seen by eye, facing the pole'}; 12 is up.` +
      (south ? ' σ Oct is faint (mag 5.4): use the Octans trapezium on your reticle if it has one.' : '');
  }

  window.AC = { S, save, average, location: () => location(), declination: (l) => declination(l), samples };
  applyNight();
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})();
