// App version and update check. The Android app compares itself with the latest GitHub
// release and offers the new APK; the web version always loads the latest files anyway.
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const isApp = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  const ver = typeof APP_VERSION !== 'undefined' ? APP_VERSION : 'web';
  const API = 'https://api.github.com/repos/unixuser101/AstroCompass/releases/latest';
  const APK = 'https://github.com/unixuser101/AstroCompass/releases/latest/download/AstroCompass.apk';
  $('appVer').textContent = isApp ? `v${ver} (Android app)` : 'web version (always up to date when online)';
  $('updCheck').textContent = isApp ? 'Check for updates' : 'Reload latest version';

  const parts = (v) => String(v).replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
  function newer(a, b) {
    const x = parts(a), y = parts(b);
    for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
    return false;
  }
  const msg = (t) => { $('updMsg').textContent = t; };

  async function check(manual) {
    if (!isApp) {
      if (manual) {
        msg('Reloading…');
        try { const r = navigator.serviceWorker && await navigator.serviceWorker.getRegistration(); if (r) await r.update(); } catch (e) {}
        location.reload();
      }
      return;
    }
    if (!navigator.onLine) { if (manual) msg('You are offline. Connect to the internet to check for updates.'); return; }
    if (manual) msg('Checking…');
    try {
      const r = await fetch(API, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' });
      if (!r.ok) throw new Error('GitHub answered ' + r.status);
      const latest = (await r.json()).tag_name;
      if (newer(latest, ver)) {
        $('updBanner').hidden = false; $('updText').textContent = `Update ${latest} available`; $('updGo2').hidden = false;
        msg(`Update ${latest} is available. Tap Download, then open the downloaded file and tap Update. Your settings and calibration are kept.`);
      } else if (manual) msg(`You have the latest version (${latest}).`);
    } catch (e) { if (manual) msg('Could not check for updates: ' + e.message); }
  }
  const download = () => { location.href = APK; };
  $('updGo').onclick = download;
  $('updGo2').onclick = download;
  $('updLater').onclick = () => { $('updBanner').hidden = true; };
  $('updCheck').onclick = () => check(true);
  setTimeout(() => check(false), 3000);
})();
