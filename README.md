# AstroCompass

An offline polar alignment helper for equatorial telescope mounts, built as a Progressive Web App.

It uses your phone's compass, tilt sensor and GPS to show how far the mount's RA axis is from the celestial pole, and which way to turn the azimuth and altitude bolts. It converts magnetic north to true north with the built-in World Magnetic Model (WMM2025, valid to 2030), so it needs no internet connection in the field. It also has a night-vision red mode and a polar-scope view showing where Polaris (or σ Octantis) sits around the pole.

## Install

Open https://unixuser101.github.io/AstroCompass/ in Chrome on Android, then choose **Install app** from the menu. After the first visit it works fully offline.

## Android app (APK)

Every push to `main` builds an Android app with GitHub Actions (`.github/workflows/android.yml`, using `tools/android/build.sh`) and publishes it as a release. On the phone, download **[AstroCompass.apk](https://github.com/unixuser101/AstroCompass/releases/latest/download/AstroCompass.apk)** and open it to install (Android will ask you to allow installs from your browser). It is the same app wrapped in an Android WebView (Capacitor), so it runs fully offline once installed; the first time, allow location access. New versions install over the old one. The signing key in `tools/android` is deliberately public so that every build can update the app; only install AstroCompass APKs from this repository's releases.

## Accuracy

A phone compass is good to roughly 1–3°. That is enough to get the pole star into your polar scope, or for short exposures. You can do better after using **Calibrate heading**, which measures the compass error against the Moon, Polaris, the Sun's shadow or a landmark. Finish with your polar scope, drift alignment or plate solving.

Everything runs on the phone; no data leaves it.
