# Android APK Build & Deployment Guide (AWF Store)

AWF Store is packaged with **Capacitor Android** (`com.amtashop.awfstore`) in `/android`.

Because the app relies on server-side PostgreSQL, payment verification, shipping calculation, and LiveKit tokens (`/api/*`), the Android APK routes all `/api/*` requests to your deployed HTTPS backend via `VITE_API_BASE_URL` (implemented in `src/utils/apiBase.ts`), while keeping web browser builds relative to same-origin.

---

## Option 1: Automatic APK Download via GitHub Actions (Recommended)

A ready-to-run CI workflow is included at `.github/workflows/build-android-apk.yml`.

1. Push this repository (including `/android`, `capacitor.config.ts`, and `.github/workflows/build-android-apk.yml`) to `amta786/amtashop`.
2. (Optional) In GitHub **Settings → Secrets and variables → Actions → Variables**, add `VITE_API_BASE_URL` pointing to your live deployed backend URL (defaults to your Cloud Run deployment URL if omitted).
3. Open **Actions → Build Android APK** in GitHub and download the **`awf-store-debug-apk`** artifact (`app-debug.apk`).
4. Install `app-debug.apk` directly on any Android device (enable *Install unknown apps* if prompted).

### Signed Release APK (Google Play / Production)
Add these four GitHub **Repository Secrets** to also build a signed `app-release.apk`:
- `ANDROID_KEYSTORE_BASE64` (`base64 -w0 release-keystore.jks`)
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

---

## Option 2: Build APK Locally with Android Studio or Gradle

Prerequisites: **Node.js 20/22**, **Java 21**, and **Android Studio / Android SDK (API 35)**.

```bash
# 1. Install dependencies
npm install

# 2. Build the React storefront pointing at your HTTPS backend & sync Android assets
VITE_API_BASE_URL="https://your-deployed-backend-url.example.com" npm run cap:sync

# 3a. Build debug APK from command line
cd android && ./gradlew assembleDebug
# Output: android/app/build/outputs/apk/debug/app-debug.apk

# 3b. Or open in Android Studio to run on emulator/device or generate a signed APK/AAB
npx cap open android
```

---

## Permissions Included in `AndroidManifest.xml`
- `INTERNET` & `ACCESS_NETWORK_STATE`: Storefront & API communication
- `CAMERA`, `RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS`: LiveKit 1-on-1 video consultations
- `usesCleartextTraffic="false"`: Enforces HTTPS-only connections
