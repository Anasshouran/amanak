/**
 * Enable cleartext (http://) traffic for test/self-hosted builds only.
 *
 * Release builds block cleartext by default (Android network security policy),
 * which makes the in-app "Server" override unusable with http:// hosts such as
 * 127.0.0.1 via `adb reverse`. Store builds must NOT enable this.
 *
 * Activated only when EXPO_PUBLIC_ALLOW_API_OVERRIDE=1 (i.e. ALLOW_API_OVERRIDE=1
 * in scripts/build-apk.sh).
 */
const { withAndroidManifest } = require("expo/config-plugins")

module.exports = (config) => {
  if (process.env.EXPO_PUBLIC_ALLOW_API_OVERRIDE !== "1") return config
  return withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application?.[0]
    if (app) {
      app.$ = app.$ || {}
      app.$["android:usesCleartextTraffic"] = "true"
    }
    return cfg
  })
}
