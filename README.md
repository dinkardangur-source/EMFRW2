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

### Procedural visual polish

The mainland now uses organically shaded terrain swatches and stable tile variants, plus shared procedural albedo and height textures for wood, foliage, masonry, stone and metal. Oak and alpine tree silhouettes are refined with curved branches and layered crowns. These assets are generated locally, with no additional external downloads. Resource geometry is shared by kind across streamed chunks.

Calibrated sun, sky and environment lighting preserves surface color, and camera-distance haze keeps the foreground courtyard readable. Combat, mining, construction and kingdom rewards use bounded instanced sparks and expanding color pulses. Low graphics uses fewer sparks and skips extra surface bump sampling; switching orientation no longer resets the chosen resolution cap. Game balance, map coordinates, building footprints and save formats are unchanged.

Verification from the project root:

```bash
npm run lint
node --import tsx --test src/game/*.test.ts
npm run build
```

Before publishing an Android update, verify play-on-device mode, world/kingdom navigation, mining and combat feedback, summoning, and save persistence on a physical Android device. Compare performance at Low, Medium and High graphics settings.

### Himalayan realism pass

A continuous, vertex-colored Himalayan height field now surrounds the courtyard, with layered ridges, slope-dependent rock and snow, and instanced conifers. The entire playable fortress plateau and gate approach remain flat. The mainland castle has weathered Newar-style brick, timber bracing, slate-colored swept roofs and muted bronze details. Forest resources use irregular canopies and denser pine branch whorls. The fire dragon now has a curved body, tapered animated tail, horns, finger bones and flapping membrane wings. Ground contact shadows are instanced and remain visible when dynamic shadows are disabled. The default grid is hidden; existing saved grid preferences and the G toggle remain supported. No world positions, combat values, progression or save schema changed.

### Monster encounter and terrain pass

Six ground monsters now have separate, articulated procedural rigs with material-batched geometry and shared templates. The dragon retains its articulated wings and gains scale relief. Fur, leather, scale, bone and stone surfaces provide distinct material detail, and deterministic terrain tinting adds meadow and forest color variation without changing tile types or spawn rules. Monster levels and committed attack warnings are visible on the mainland; heavier monsters have longer windups. A strike can miss if its original target moves out of range or disappears, while the original damage formula, attack cycle, troop rewards and hospital routing remain in place. The inspector explains each windup. Verify these changes on a physical Android device before publishing.

### Terrain clarity and troop action pass

The local ground atlas is now 1920×1920 with reduced high-frequency grain, cleaner masonry joints and deterministic wind-animated meadow clumps. Decorative foliage avoids occupied tiles, roads and resource nodes. Darker skin relief and gentler material bump heights keep the close-up view readable. Squads use distance-based stride timing; infantry and cavalry strike markers and archer releases share timing with their rig animations, while their attack cooldowns and damage values are unchanged. Mining escorts park the cart, move infantry and archers to face the actual node, and put mounted escorts on guard. Visible pickaxe contact triggers one coordinated impact, while simultaneous squad damage labels, redundant arrow flashes and repetitive combat sounds are reduced. Hidden logical units no longer render ghost shadows or run unnecessary rig poses. The physical Android performance check is still required before a release.

### Attack/contact synchronization

A single attack timeline advances each troop's windup, contact/release marker and recovery. The exact marker pose and one-shot gameplay event share the same simulation frame, including for invisible formation members. Targets are revalidated at the marker; attacks cannot land on removed, already captured, or out-of-range targets. Visible archer arrows originate from the posed bow, then fly on a ballistic trajectory and apply damage only when their swept segment contacts the target's three-dimensional hit volume. Shrine and Congress melee strikes and arrow arrivals likewise apply damage only after contact; capture is idempotent. Actual HP loss is shown with immediate health readouts, a small directional recoil and bounded collapse animations; the defender's strike lunge reaches its contact pose on the damage frame. Stat values and attack cooldowns are retained. Automated timeline/contact tests cover skipped frames, collision height, stale targets, and ownership changes. Test on physical Android before publication.

### Cohesive Nepal-inspired world asset polish

The nine harvestable resource families now use purpose-built, material-batched 3D meshes: branched oak and alpine crowns, cactus, layered weathered stone, embedded gold ore, hexagonal crystal prisms, berry shrubs and planted wheat rows. Ten one-tile production/defense buildings use compatible weathered stone footings, timber frames, curved tiled roof geometry, recessed doors, windows and functional props such as mill blades, saws and mine railings. Geometry is cached and shared by static templates; each settlement's moving blades, flags and crystal pivots remain independent. These models are also used for constructed kingdom plots. World shrines and Congress now use textured brick/stone and stepped pagoda roof silhouettes, with less overexposed crystal effects and maintained tier colors and ownership markers. The citadel's retaining plinth and road stones use more subdued natural tones. Rounded, UV-preserving troop head and garment meshes and the horse's facial details retain the existing historically inspired rig identity and animation joints. This is a stylized three-dimensional strategy-game polish, not a photorealistic remake. Resource counts, terrain types, coordinates, placement footprints, capture rules and progression remain unchanged. Asset tests verify draw-call limits, mesh attributes, bounds and animation hooks; verify final Android performance physically before publication.

### Royal court dashboard art

The profile, HUD and courtyard dashboards share an enamel-and-brass visual language.
`src/components/kingdomBuildingArtData.ts` contains small WebP previews rendered from
the original `KingdomScene` landmark models and `ModelLibrary.createBuildingMesh('barracks')`,
rather than external screenshots or extra live WebGL canvases. They are keyed by
the existing landmark IDs and the art integrity test checks distinct images and a
100 KB decoded size budget. The Court button inside the kingdom opens the existing
building functions, compass, timers and quests dashboard. All gameplay mutations
continue to go through the existing engine and dashboard handlers.


---

## Permanent Conflict-Free Android APK Auto-Updates (GitHub Actions)

To prevent Android `"App not installed as package conflicts with an existing package"` errors permanently, GitHub Actions must sign every release APK with the **same permanent release keystore** and increment `versionCode` automatically (`github.run_number`).

### One-Time Keystore Setup
1. Generate a permanent keystore on your computer (keep a safe backup!):
   ```bash
   keytool -genkeypair -v -keystore emfrw2-release.keystore -alias emfrw2 -keyalg RSA -keysize 2048 -validity 10000
   ```
2. Base64-encode the keystore:
   - Linux/macOS: `base64 -w 0 emfrw2-release.keystore`
   - Windows PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("emfrw2-release.keystore"))`
3. Add these **4 repository secrets** in **GitHub → Settings → Secrets and variables → Actions**:
   - `ANDROID_KEYSTORE_BASE64`: The base64 string from Step 2.
   - `ANDROID_KEYSTORE_PASSWORD`: Your keystore password.
   - `ANDROID_KEY_ALIAS`: `emfrw2`
   - `ANDROID_KEY_PASSWORD`: Your key password.
4. **One-time switch**: Back up your kingdom in **Profile → Backup Now**, uninstall the old randomly-signed debug APK **once**, and install the new signed `EMFRW2-release.apk`. Every future push to GitHub will download inside the app and update in place cleanly with all data preserved.

---

## Royal Admin Control Panel Setup (Firebase Auth)

The Admin Control Panel uses real **Firebase Authentication (Email/Password)** verified against Firestore `/admins/{uid}` rules — no admin passwords are ever hardcoded in client code.

1. Open **Firebase Console → Authentication → Sign-in method** and enable **Email/Password**.
2. Create your admin user account under **Authentication → Users** (using `dinkardangur@gmail.com` or any email + strong password).
3. If using a different email than `dinkardangur@gmail.com`, add a document in Firestore at `/admins/<YOUR_ADMIN_UID>` with fields `{ uid: "<YOUR_ADMIN_UID>", role: "superadmin", label: "Owner", createdAt: <Timestamp>, updatedAt: <Timestamp> }`.
4. Open the **Admin Portal** link on the sign-in screen (or **Admin** button inside **Profile**) and log in with your email and password to manage **Players & Bans**, **Alliances**, **Events & Tasks**, and **Announcements & Gift Mail**.
