# AstroCompass

**Polar alignment and tripod levelling for astrophotographers, using your phone's sensors.**

- 📱 **Android app:** [download the latest APK](https://github.com/unixuser101/AstroCompass/releases/latest/download/AstroCompass.apk)
- 🌐 **Web app:** https://unixuser101.github.io/AstroCompass/
- ℹ️ **Features page:** https://unixuser101.github.io/AstroCompass/features.html

Free and fully offline once installed. No account, no ads, and no data leaves your phone.

## Features

- **Polar alignment.** Lay the phone along the mount's RA axis. A bullseye and plain instructions ("turn LEFT 2.3°", "RAISE 1.1°") guide you to the celestial pole.
- **Automatic true north.** Magnetic north is corrected to true north or south offline, using the built-in World Magnetic Model 2025 (valid to 2030) and your GPS position.
- **Both hemispheres.** The target altitude is your latitude, and it aims for the north or south celestial pole automatically.
- **Night vision mode.** Everything turns dim red, with a brightness slider and no white flash on start-up.
- **Tripod spirit level.** A bubble level for 3- or 4-screw levelling bases. It shows which screw to turn, which way (↻ or ↺) and by how much, and has flip calibration for the camera bump.
- **Compass calibration.** Calibrate against the Moon, Polaris, the Sun's shadow (you never look at the Sun) or a landmark with a known bearing. Readings are averaged over a few seconds, with a steadiness indicator.
- **Polar scope helper.** Shows where Polaris or σ Octantis should sit in your polar scope reticle right now.
- **In-app updates.** The Android app shows its version and offers new releases with one tap, keeping your settings.

## Install

**Android app:** open the APK link above on your phone, open the downloaded file, and allow installing from your browser if Android asks. Later versions are offered inside the app under *About and updates*.

**Web app:** open the web link in Chrome on Android and choose *Install app* from the menu.

## Accuracy

A phone compass is good to roughly 1–3°, or better after *Calibrate heading*. Steel tripods and counterweights can disturb it. That is enough to put the pole star in your polar scope and for short exposures. For long unguided exposures, finish with a polar scope, drift alignment or plate solving.

## How it's built

Plain HTML and JavaScript with no build step. The Android app wraps the same files with Capacitor, so it works without the website. Every push to `main` builds a signed APK with GitHub Actions and publishes it as a release.
