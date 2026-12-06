# Security notes

## Dependency vulnerability status (2026-12-06, SDK 52 baseline)

### What was fixed
- Upgraded `vitest` to `4.1.12` (root/web/mobile) to remove the critical dev-toolchain chain (`vitest`/`tinypool`/old `vite`).
- Tightened backend Python dependency floors for Python 3.10+ production images (`requests>=2.33.0`, `urllib3>=2.8.0`, existing `PyJWT/sqlparse/Pillow/python-dotenv` floors).
- Added npm overrides on the Expo SDK 52 / React Native 0.76 baseline:
  - `tar@8.1.3` (fixes tar advisories affecting expo toolchain transitive deps)
  - `image-size@2.3.0` (fixes image-size DoS advisories)
  - `ws@7.5.14` for `react-devtools-core` / `ws@7`
  - `cross-spawn@7.1.1` for 7.x consumers (kept `cross-spawn@6.0.10` for `execa@1.0.0`)
  - `undici` pinned safely for consumers (`@expo/cli -> 6.29.1`, `jsdom -> 7.30.1`)
  - `postcss@8.5.33`
  - `react`/`react-dom` pinned to `18.3.1` to keep a single React copy in the monorepo test/build install

### Current local audit result
- npm audit: **0 critical, 2 high, 37 moderate** (total 39)
  - Remaining high: `query-string` / `decode-uri-component` (see below)
- Backend tests: **755 passed**
- Web tests: **242 passed**
- Mobile tests: **137 passed**

### Remaining known issues (not fixed now)

1. **`query-string` / `decode-uri-component` (high in npm audit when not overridden)**
   - `query-string@9.5.1+` is the patched line, but it is **ESM-only** and breaks the current Expo SDK 52 / RN 0.76 / web test setup when forced globally.
   - `decode-uri-component` has no safe drop-in version in the vulnerable range reported by advisories.
   - Mitigation: keep dependency scoped to existing Expo 52-compatible `query-string@7.x`; revisit during Expo SDK upgrade.

2. **Expo SDK 52 transitive ecosystem vulnerabilities (historical source of critical/high chain)**
   - Many advisories came through Expo/RN/Metro toolchain transitive packages (`tar`, `image-size`, `@expo/cli`, `cacache`, etc.).
   - We applied overrides where safe, but full removal requires an Expo SDK upgrade (SDK 57 path was attempted on `upgrade/expo-57` branch and paused due to monorepo dependency alignment issues).

3. **Local Python 3.8 environment**
   - Production Docker uses Python 3.11 and can install the patched dependency floors.
   - Local Python 3.8 may still resolve older compatible packages; this is a dev-environment limitation, not the production target.

### Operational note
- Do not force-upgrade Expo 52 packages to ESM-only majors without validating Metro/web bundling and native build.
- Prefer a dedicated upgrade branch for Expo SDK migration with clean lockfile regeneration and full mobile/web regression testing.
