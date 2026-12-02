// Heading calibration against a reference of known true azimuth.
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const AC = window.AC;
  const S = AC.S;
  S.calSrc = S.calSrc || 'moon';
  $('calSrc').value = S.calSrc;
  $('lmBearing').value = S.lmBearing ?? '';
  let capturing = null; // {t0, until, src, mode}

  const HOW = {
    moon: 'Set the phone in its normal position and aim its pointer (top edge or camera, per Settings) at the Moon. Easiest: put the phone on the telescope and centre the Moon in the eyepiece or finder. Then tap Capture and keep still.',
    polaris: 'Aim the phone pointer at Polaris (or centre Polaris in the telescope with the phone on it). Tap Capture and keep still.',
    sun: 'Stand a straight vertical object (a pole, a door frame edge, a pencil held upright on a level table) in sunlight. Lay the phone flat on a level surface with its top edge pointing along the shadow, from the base of the object towards the tip of the shadow. Tap Capture and keep still. The app knows the shadow points exactly away from the Sun.',
    landmark: 'Find the true bearing to a distant landmark (a mast, a church spire) from a map app, measured from where you stand. Enter it, aim the phone pointer at the landmark, tap Capture and keep still.',
  };

  function target() {
    const loc = AC.location();
    const src = $('calSrc').value;
    if (src === 'landmark') {
      const b = parseFloat($('lmBearing').value);
      return isFinite(b) ? { az: b, alt: null, mode: S.mode } : { err: 'Enter the landmark bearing.' };
    }
    if (!loc) return { err: 'Need a location first.' };
    const p = bodyAzAlt(src, new Date(), loc.lat, loc.lon);
    if (src === 'sun') {
      if (p.alt < 3) return { err: 'The Sun is too low or below the horizon for the shadow method.' };
      return { az: wrap360(p.az + 180), alt: p.alt, mode: 'top', note: `Sun az ${p.az.toFixed(1)}°, shadow points ${wrap360(p.az + 180).toFixed(1)}°` };
    }
    if (src === 'polaris' && loc.lat < 5) return { err: 'Polaris is not usable from this latitude.' };
    if (p.alt < 2) return { err: `${src === 'moon' ? 'The Moon' : 'Polaris'} is below the horizon right now.`, az: p.az, alt: p.alt, mode: S.mode };
    return { az: p.az, alt: p.alt, mode: S.mode };
  }

  function phoneTrueAz(avg) {
    const dec = AC.declination(AC.location());
    return wrap360(avg.az + (dec ? dec.val : 0));
  }

  function tick() {
    const src = $('calSrc').value;
    $('lmRow').style.display = src === 'landmark' ? '' : 'none';
    $('sunWarn').style.display = src === 'sun' ? '' : 'none';
    $('calHow').textContent = HOW[src];
    const tg = target();
    $('calTgt').textContent = tg.az != null ? tg.az.toFixed(1) + '°' : '–';
    $('calTgtAlt').textContent = tg.alt != null ? tg.alt.toFixed(1) + '°' + (src === 'sun' ? ' (Sun)' : '') : '–';
    const avg = AC.average(Math.min(Math.max(S.avgWin || 3, 0.2), 10), tg.mode || S.mode);
    if (avg) {
      const raw = phoneTrueAz(avg), corr = wrap360(raw + (S.azOff || 0));
      $('calNow').textContent = `${corr.toFixed(1)}° (uncorrected ${raw.toFixed(1)}°)`;
      $('calErr').textContent = tg.az != null ? `${wrap180(corr - tg.az).toFixed(1)}°` : '–';
    } else { $('calNow').textContent = '–'; $('calErr').textContent = '–'; }
    if (!capturing) { if (tg.err) $('calMsg').textContent = tg.err; else if ($('calMsg').dataset.keep !== '1') $('calMsg').textContent = tg.note || ''; }

    if (capturing) {
      const left = (capturing.until - performance.now()) / 1000;
      if (left > 0) { $('calMsg').textContent = `Capturing… hold still (${left.toFixed(1)} s)`; return; }
      const a = AC.average(30, capturing.mode, capturing.t0);
      const t2 = target();
      capturing = null; $('calGo').disabled = false;
      if (!a || a.n < 10 || t2.az == null || t2.err) { msg(t2.err || 'Not enough sensor readings. Try again.'); return; }
      if (a.jitter > 3) { msg(`Readings were too unsteady (±${a.jitter.toFixed(1)}°). Brace the phone and try again.`); return; }
      const off = wrap180(t2.az - phoneTrueAz(a));
      S.azOff = +off.toFixed(2);
      S.cal = { src: $('calSrc').selectedOptions[0].textContent, at: Date.now(), off: S.azOff, jitter: +a.jitter.toFixed(2) };
      $('azOff').value = S.azOff; AC.save();
      msg(`Calibrated: heading correction ${S.azOff >= 0 ? '+' : ''}${S.azOff.toFixed(2)}° (steadiness ±${a.jitter.toFixed(2)}°, ${a.n} readings).` +
        (Math.abs(off) > 15 ? ' That is a large error: check for nearby steel or magnets.' : ''));
    }
  }
  function msg(t) { const el = $('calMsg'); el.textContent = t; el.dataset.keep = '1'; }

  $('calSrc').addEventListener('change', () => { S.calSrc = $('calSrc').value; AC.save(); $('calMsg').dataset.keep = ''; });
  $('lmBearing').addEventListener('input', () => { const v = parseFloat($('lmBearing').value); S.lmBearing = isFinite(v) ? v : null; AC.save(); });
  $('calGo').onclick = () => {
    const tg = target();
    if (tg.err || tg.az == null) { msg(tg.err || 'No target.'); return; }
    const secs = Math.max(S.avgWin || 3, 3);
    capturing = { t0: performance.now(), until: performance.now() + secs * 1000, mode: tg.mode };
    $('calGo').disabled = true; $('calMsg').dataset.keep = '';
  };
  $('calClear').onclick = () => { S.azOff = 0; S.cal = null; $('azOff').value = 0; AC.save(); msg('Calibration cleared.'); };
  $('resetCal').addEventListener('click', () => { S.cal = null; AC.save(); });
  setInterval(tick, 250);
})();
