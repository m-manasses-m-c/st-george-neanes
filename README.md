# St. George Neane's - A Byzantine Chant Scorewriter

St. George Neane's is a modified version of [Neanes](https://github.com/neanes/neanes),
the free and open source Byzantine chant scorewriter by
[danielgarthur](https://github.com/danielgarthur) and the Neanes contributors.
All credit for the original application goes to them. Like the original,
this version is licensed under the [GNU GPL v3](LICENSE).

## Changes in this version

- Use **Import PDF Score** in the toolbar to import EZ-font PDFs with lyrics,
  martyria and the mode key. Drag and drop and the File menu remain available.
- Toggle **Neume Selector** and **Lyrics** directly in the toolbar. Use the
  export icon for PDF output through native export or the system print dialog.
- Choose both tracks, melody alone or ison alone. Playback Settings lets you
  tune from any note (Ni at 220 Hz by default) and adjust both track
  levels. Scores with a custom tuning keep their pitch. Scores with a former
  default (Vou at 440 Hz or Di at 196 Hz) follow your playback preferences.
- The red light and dark themes share the vector mark in `icons/icon.svg`.
- The web, Android and iOS versions open on a home page with a score library:
  folders and subfolders, search, sorting, and import of `.byz`, `.byzx`
  and PDF scores. Library scores save themselves as you edit; Save puts the
  open score in the library and Save As downloads a file. The library lives
  in the browser's storage on each device, so download scores you want to
  keep elsewhere.

## iPhone and iPad

Open the website in Safari, tap Share, then Add to Home Screen. It then opens
full screen like an app, works offline and updates itself. A native App Store
app is not part of this repository: it would need an Apple Developer account
and a Mac (or a macOS build service) to build and sign.

## Android

The app bundles the web build in Android System WebView. Use an up-to-date
WebView on Android 8.0 or newer. Open and Save use the system document picker.
Choose a destination each time you save. The PDF button opens a PDF picker.
On touch screens, swipe across the toolbar for more commands and switch tools
using the tabs below or beside the score. Tap Play to start audio.

The app updates itself without a new APK. Each push to `master` publishes
`app-bundle.zip` and `app-bundle.json` next to the website
(`android/publishBundle.mjs`). On launch the app downloads a newer bundle in
the background, checks its SHA-256, and offers to restart into it; otherwise it
is used from the next launch. If a downloaded version fails to start, the app
falls back to the editor built into the APK. Only bundles with `minShell` at
or below the app's `SHELL_VERSION` are installed, so raise both when the
editor starts to need new native features, then ship a new APK.

### Debug APK on Windows

Install Node 22.22.2+ or 24.15+, a JDK and Android SDK Platform 35 with
Build Tools 35.0.0 (Android Studio SDK Manager). The build uses the SDK tools
directly, without Gradle or the Android Gradle Plugin. JDK 21 was used for
the verified build. To install it, run `winget install Microsoft.OpenJDK.21`
and set JAVA_HOME to its installation folder, or use a JDK on PATH.

From the repository root in PowerShell, run

```powershell
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:npm_config_cache = "$PWD\.cache\npm"
$env:COREPACK_HOME = "$PWD\.cache\corepack"
corepack enable npm
npm install
node android/build.mjs
```

The build generates the web assets at the root URL, compiles the activity,
aligns the APK and verifies its debug signature. The output is
`android/out/app-debug.apk`. Install with
`adb install -r android/out/app-debug.apk`. The debug key lives in
`.cache/debug.keystore`. ANDROID_BUILD_TOOLS and ANDROID_JAR override the
default SDK paths. If javac cannot close android.jar on a restricted Windows
filesystem, set ECJ_JAR to the Eclipse Java compiler JAR (tested with 3.40.0).

### Signed release APK

Increment versionCode and set versionName in `android/AndroidManifest.xml`.
Generate the release key once, store it outside the repository, and back it up
securely. Reuse it for updates. The tools prompt for passwords.

```powershell
$key = "$HOME\st-george-release.jks"
keytool -genkeypair -keystore $key -alias stgeorge -keyalg RSA -keysize 3072 -validity 10000
node android/build.mjs --release
$signer = "$env:ANDROID_HOME\build-tools\35.0.0\apksigner.bat"
& $signer sign --ks $key --ks-key-alias stgeorge --out android/out/app-release.apk android/out/app-release-unsigned.apk
& $signer verify --verbose android/out/app-release.apk
```

Keep APKs, credentials and keys out of Git. A debug install and a release
signed with another key cannot update one another. Save any local work
before uninstalling.

The rest of this README is from the original project.

---

[![CI](https://github.com/neanes/neanes/actions/workflows/ci.yml/badge.svg)](https://github.com/neanes/neanes/actions/workflows/ci.yml)

Neanes (pronounced neh-ah-ness) is a free and open source scorewriter for notating Byzantine Chant.

![Demo Screen](images/demo.png?raw=true)

## Features

- WYSIWYG design
- Rapid entry of neumes and lyrics
- Automatic alignment of supporting neumes (i.e. fthoræ, accidentals, klasmas, gorgons, et al)
- Automatic calculation of martyriæ
- Multilingual lyric entry and user interface
- [Optimal line breaking](notes/knuth_plass.md) for beautifully even spacing across every line, just like TeX and Adobe InDesign
- Print or export to PDF
- Export to HTML using [ByzHtml](https://neanes.github.io/byzhtml) web components
- Export to PNG
- Export to MusicXML
- Scores can be embedded into LaTeX documents using [neanestex](https://github.com/neanes/neanestex)

## Purpose

This software is intended to create simple scores that contain:

- A title
- An initial martyria
- Neumes and lyrics

It is not intended to be a fully-featured word processor.

## Examples

Example files can be found in the [examples](examples/) folder.

## How to Download

Download the latest release on the [releases page](https://github.com/neanes/neanes/releases). The latest release can also be found on the [download page](https://neanes.github.io/neanes/download/).

A web version of the app with reduced functionality can be found on the [web app page](https://neanes.github.io/neanes/web-app/).

## How-to Guide

To learn how to use the software, read the [guide](https://neanes.github.io/neanes/guide/).

## Contributing

We encourage you to contribute to Neanes! Please check out the [Contributing to Neanes](./CONTRIBUTING.md) guide for guidelines about how to proceed. [Join us!](https://github.com/neanes/neanes/graphs/contributors)

## License

This project is licensed under the [GNU General Public License, version 3](./LICENSE).

The following bundled fonts are licensed under the [SIL Open Font License (OFL), version 1.1](https://scripts.sil.org/OFL):

- [GFS Didot](https://www.greekfontsociety-gfs.gr/)
- [Noto Naskh Arabic](https://github.com/notofonts/arabic)
- [Old Standard](https://sr.ht/~ralessi/oldstandard/)
- [Source Serif](https://github.com/adobe-fonts/source-serif)

## Acknowledgements

This software uses the "EZ" Byzantine Music Font Package created at St. Anthony's Greek Orthodox Monastery. See [the monastery's website](https://stanthonysmonastery.org/pages/writing-with-byzantine-notation) for more details. Thank you for your work on these fonts, without which this program would not be possible.

The choir comes from [epic-choir](https://github.com/thepok/epic-choir) by thepok, derived from [VocalSet](https://doi.org/10.5281/zenodo.1442513) (Wilkins, Seetharaman, Wahl, Pardo 2018), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and adapted for this app. The other recorded instrument sounds come from the [FluidR3 GM soundfont](https://github.com/gleitz/midi-js-soundfonts) by Frank Wen, licensed under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). See [the sample notes](./src/assets/samples/README.md).
