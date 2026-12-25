# EMFRW2 — Empire of the Rising Towers

**Developed by Dinkar**

A 3D isometric medieval kingdom strategy game inspired by Nepalese Himalayan architecture, featuring a 2048×2048 world map, articulated 3D Magar Infantry, Limbu Archers, and Thakuri Cavalry, interactive Kingdom dashboards, Firebase Google Sign-In/Sign-Off with cloud saves, and a 4-era animated 3D game-history login portal.

## Starter Kingdom Pack
Every new ruler account begins with:
- **10,000** Food, Wood, Stone, and Gold
- **100** Blue Crystals
- **100** each of Level 1 T1 **Magar Infantry**, **Limbu Archers**, and **Thakuri Cavalry**
- **Level 1** Royal Castle

## Building & Auto-Updating the Android APK (`EMFRW2-debug.apk`)

This repository includes a **Capacitor 9** setup (`capacitor.config.ts`) and an automated **GitHub Actions** workflow (`.github/workflows/build-android-apk.yml`) using GitHub's preinstalled Android SDK (Node 24 + Java 21):

1. Push this project to your GitHub repository **`EMFRW2`**.
2. Open the **Actions** tab and wait for **Build & Release Android APK (EMFRW2)** to finish (or trigger **Run workflow**).
3. Download **`EMFRW2-debug.apk`** directly from the repository's **Releases** page (or **Actions → EMFRW2-Android-APK** artifact).
4. Inside the game's **Profile** dashboard, **Game Updates & Android Release** automatically checks the latest GitHub Release (`version.json` / `EMFRW2-debug.apk`) so players can download updates directly.

### Local Android Build (Optional)
If you have Node.js 24+, Java 21+, and Android Studio installed locally:

```bash
npm install
npm run build
npx cap add android
npx cap sync android
npx cap open android
```

---

*Note: Before opening Firebase cloud saves to the public, review `firestore.rules` and ensure your APK/domain origins are configured in Firebase Authentication Authorized Domains.*

**© 2026 Dinkar — EMFRW2 (Empire of the Rising Towers)**
