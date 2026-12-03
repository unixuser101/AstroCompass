// Spirit level for a 3- or 4-screw tripod levelling base.
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const AC = window.AC, S = AC.S;
  if (S.screwA == null) S.screwA = 0;           // screw A angle, clockwise from the phone's top edge
  if (S.screwCount == null) S.screwCount = 4;  // 3-screw or 4-screw levelling base
  if (S.cwRaises == null) S.cwRaises = true;   // turning a screw clockwise (seen from above) raises that side
  if (S.levelTol == null) S.levelTol = 0.2;
  if (!S.levelOff) S.levelOff = { x: 0, y: 0 };
  let view = 'pole', wasLevel = false, cal1 = null;

  // ---------- tabs ----------
  function setView(v) {
    view = v;
    $('poleView').hidden = v !== 'pole';
    $('levelView').hidden = v !== 'level';
    $('tabPole').classList.toggle('on', v === 'pole');
    $('tabLevel').classList.toggle('on', v === 'level');
  }
  $('tabPole').onclick = () => setView('pole');
  $('tabLevel').onclick = () => setView('level');

  // ---------- settings ----------
  $('screwA').value = S.screwA; $('screwAVal').textContent = S.screwA + '°';
  $('screwA').addEventListener('input', () => { S.screwA = +$('screwA').value; $('screwAVal').textContent = S.screwA + '°'; AC.save(); });
  $('screwCount').value = String(S.screwCount);
  $('screwCount').addEventListener('change', () => { S.screwCount = +$('screwCount').value; AC.save(); });
  $('cwRaises').checked = S.cwRaises;
  $('cwRaises').addEventListener('change', () => { S.cwRaises = $('cwRaises').checked; AC.save(); });
  $('levelTol').value = S.levelTol;
  $('levelTol').addEventListener('input', () => { const v = parseFloat($('levelTol').value); S.levelTol = isFinite(v) && v > 0 ? v : 0.2; AC.save(); });

  // Mean "up" direction in the phone's frame over the last `sec` seconds.
  // x = towards the phone's right edge, y = towards its top edge, z = out of the screen.
  function up(sec) {
    const now = performance.now(), s = AC.samples;
    let x = 0, y = 0, z = 0, n = 0;
    for (let i = s.length - 1; i >= 0 && now - s[i].t <= sec * 1000; i--) {
      const cB = Math.cos(s[i].beta * D2R), sB = Math.sin(s[i].beta * D2R), sG = Math.sin(s[i].gamma * D2R), cG = Math.cos(s[i].gamma * D2R);
      x += -cB * sG; y += sB; z += cB * cG; n++;
    }
    return n ? { x: x / n, y: y / n, z: z / n, n } : null;
  }

  // ---------- flip calibration: reading, turn the phone 180° in place, reading ----------
  $('lvlCal1').onclick = () => {
    const u = up(2); if (!u) return calMsg('No sensor readings yet. Tap Start sensors first.');
    cal1 = u; calMsg('Step 1 saved. Now turn the phone 180° on the same spot (top edge where the bottom was) and tap step 2.');
  };
  $('lvlCal2').onclick = () => {
    const u = up(2); if (!u || !cal1) return calMsg('Do step 1 first.');
    S.levelOff = { x: (cal1.x + u.x) / 2, y: (cal1.y + u.y) / 2 }; cal1 = null; AC.save();
    calMsg(`Calibrated. Phone offset ${(Math.asin(Math.hypot(S.levelOff.x, S.levelOff.y)) * R2D).toFixed(2)}° removed.`);
  };
  $('lvlCalReset').onclick = () => { S.levelOff = { x: 0, y: 0 }; cal1 = null; AC.save(); calMsg('Level calibration cleared.'); };
  function calMsg(t) { $('lvlCalMsg').textContent = t; }

  // ---------- drawing ----------
  const cv = $('level'), g = cv.getContext('2d');
  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const EDGE = 3; // degrees of tilt at the edge of the vial
  const rad = (t, R) => R * Math.min(1, Math.sqrt(Math.max(t, 0) / EDGE));

  function frame() {
    requestAnimationFrame(frame);
    if (view !== 'level') return;
    const W = cv.width, cx = W / 2, cy = W / 2, R = W / 2 - 84;
    const fg = css('--fg'), muted = css('--muted'), line = css('--line'), good = css('--good'), warn = css('--warn'), bad = css('--bad'), accent = css('--accent');
    g.clearRect(0, 0, W, W);
    g.lineWidth = 2; g.strokeStyle = line; g.fillStyle = muted;
    g.font = '18px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.beginPath(); g.arc(cx, cy, R, 0, 2 * Math.PI); g.stroke();
    for (const t of [0.5, 1, 2]) { g.beginPath(); g.arc(cx, cy, rad(t, R), 0, 2 * Math.PI); g.stroke(); g.fillText(t + '°', cx + rad(t, R) * 0.71 + 14, cy - rad(t, R) * 0.71 - 6); }
    const tol = S.levelTol || 0.2;
    g.strokeStyle = good; g.setLineDash([6, 6]); g.beginPath(); g.arc(cx, cy, Math.max(rad(tol, R), 6), 0, 2 * Math.PI); g.stroke(); g.setLineDash([]);
    g.strokeStyle = fg; g.beginPath(); g.moveTo(cx - 10, cy); g.lineTo(cx + 10, cy); g.moveTo(cx, cy - 10); g.lineTo(cx, cy + 10); g.stroke();
    g.fillStyle = muted; g.beginPath(); g.moveTo(cx, cy - R - 2); g.lineTo(cx - 9, cy - R + 14); g.lineTo(cx + 9, cy - R + 14); g.fill();
    g.textAlign = 'left'; g.fillText('▲ = top edge of phone', 8, 16); g.textAlign = 'center';

    const u = up(0.6);
    if (!u) { status('Tap Start sensors, then lay the phone flat on the levelling base.', 'near'); drawScrews(null); return; }
    if (u.z < 0.7) { status('Lay the phone flat on the levelling base.', 'far'); drawScrews(null); return; }
    const vx = u.x - S.levelOff.x, vy = u.y - S.levelOff.y;          // high-side direction, phone frame
    const mag = Math.hypot(vx, vy), tilt = Math.asin(Math.min(1, mag)) * R2D;
    const level = tilt <= tol;

    // bubble floats to the high side
    const k = mag > 1e-9 ? rad(tilt, R) / mag : 0;
    const bx = cx + vx * k, by = cy - vy * k;
    g.fillStyle = level ? good : tilt <= tol * 5 ? warn : bad;
    g.globalAlpha = 0.85; g.beginPath(); g.arc(bx, by, level ? 30 : 26, 0, 2 * Math.PI); g.fill(); g.globalAlpha = 1;
    g.strokeStyle = fg; g.lineWidth = 2; g.beginPath(); g.arc(bx, by, level ? 30 : 26, 0, 2 * Math.PI); g.stroke();

    // screw corrections: height of each screw relative to the plate's mean, in degrees of tilt
    const screws = drawScrews({ vx, vy, tol });
    $('lvlTilt').textContent = tilt.toFixed(2) + '°';
    $('lvlTilt').className = 'val ' + (level ? 'ok' : tilt <= tol * 5 ? 'near' : 'far');
    if (level) {
      status('LEVEL ✓', 'ok');
      $('lvlDir').textContent = '✓ within ' + tol + '°';
      $('lvlNext').textContent = '–'; $('lvlNext').className = 'val ok'; $('lvlNextDir').textContent = 'no adjustment needed';
    } else {
      const hi = screws.reduce((a, b) => (b.h > a.h ? b : a));
      status(`Tilted ${tilt.toFixed(2)}°, high side towards screw ${hi.name}`, tilt <= tol * 5 ? 'near' : 'far');
      $('lvlDir').textContent = 'bubble shows the high side';
      const next = screws.reduce((a, b) => (Math.abs(b.h) > Math.abs(a.h) ? b : a));
      $('lvlNext').textContent = next.name; $('lvlNext').className = 'val';
      $('lvlNextDir').textContent = turnText(next.h) + (S.screwCount === 3 ? '' : ', or the opposite screw the other way');
    }
    if (level && !wasLevel && S.vibrate && navigator.vibrate) navigator.vibrate([40, 40, 40]);
    wasLevel = level;

    function drawScrews(t) {
      const out = [];
      const N = S.screwCount === 3 ? 3 : 4;
      ['A', 'B', 'C', 'D'].slice(0, N).forEach((name, i) => {
        const th = (S.screwA + i * 360 / N) * D2R, sx = Math.sin(th), sy = Math.cos(th);
        const px = cx + sx * (R + 44), py = cy - sy * (R + 44);
        let h = 0;
        if (t) h = Math.asin(Math.max(-1, Math.min(1, t.vx * sx + t.vy * sy))) * R2D; // + = this screw sits high
        out.push({ name, h });
        const act = t && Math.abs(h) > t.tol / 2;
        g.fillStyle = css('--panel'); g.strokeStyle = act ? accent : line; g.lineWidth = act ? 4 : 2;
        g.beginPath(); g.arc(px, py, 26, 0, 2 * Math.PI); g.fill(); g.stroke();
        g.fillStyle = fg; g.font = 'bold 24px system-ui, sans-serif'; g.fillText(name, px, py + 1);
        if (act) {
          g.font = '20px system-ui, sans-serif'; g.fillStyle = h > 0 ? warn : accent;
          const ty = py + (py > cy + 1 ? -44 : 44), tx = Math.min(Math.max(px, 90), W - 90);
          g.fillText(`${(S.cwRaises ? h < 0 : h > 0) ? '↻' : '↺'} ${h > 0 ? 'lower' : 'raise'} ${Math.abs(h).toFixed(1)}°`, tx, ty);
        }
      });
      g.font = '18px system-ui, sans-serif';
      return out;
    }
  }
  function turnText(h) {
    const cw = S.cwRaises ? h < 0 : h > 0;
    return `${cw ? '↻ clockwise' : '↺ anticlockwise'} to ${h > 0 ? 'lower' : 'raise'} it`;
  }
  function status(t, c) { const el = $('lvlStatus'); el.textContent = t; el.className = c || ''; }
  requestAnimationFrame(frame);
})();
