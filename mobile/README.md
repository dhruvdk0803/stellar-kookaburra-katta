# Katta Interiors for Android

One app for customers and staff. It opens the live website, https://www.kattainterior.in, so anything changed there shows in the app at once. Staff sign in with their admin account and open the admin panel as they do on the website. A new version of the app is only needed when something in this folder changes.

What the app adds: its own icon, the phone's Back button, a page for when there is no internet, links that open in WhatsApp, the phone or a payment app, and saving the admin's CSV files.

## Building

Needs JDK 21 and the Android SDK (platform 36).

```bash
npm ci && npx cap sync android
cd android && ./gradlew testDebugUnitTest assembleDebug
```

The app for testing is then `android/app/build/outputs/apk/debug/app-debug.apk`.

### For Google Play

```bash
./gradlew bundleRelease -PkattaSigning=D:/Katta-signing/signing.properties
```

The file to upload is `android/app/build/outputs/bundle/release/app-release.aab`. Raise `versionCode` in `android/app/build.gradle` before every upload. The store texts, pictures and upload steps are in `store/PLAY-STORE.md`.

## Good to know

- **Google sign-in** opens in the phone's browser, because Google blocks it inside apps, and then returns to the app. It needs the `/api/auth/google/app` address on the live server, so the server must be updated before the app.
- **Online payment** is switched off on the live site. Before switching it on, make a test payment in the app with each of UPI, card and net banking.
- `com.kattainterior.app` is the app's permanent name on Google Play. It can't change after the first release.
- This repository is public. Never commit the signing key or its password.
