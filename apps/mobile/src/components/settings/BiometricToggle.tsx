import { useEffect, useState } from "react"
import { Alert } from "react-native"
import {
  authenticateWithBiometrics,
  forgetVaultKey,
  getBiometricStatus,
  isBiometricEnabled,
  setBiometricEnabled,
} from "../../lib/biometrics"
import { useAuth } from "../../state/AuthContext"
import { useLocale } from "../../design/LocaleProvider"
import { SettingsRow } from "./SettingsRow"

/** Settings row that opts in/out of Face ID / fingerprint unlock. */
export function BiometricToggle() {
  const { t } = useLocale()
  const { user } = useAuth()
  const [enabled, setEnabled] = useState(false)

  useEffect(() => {
    let active = true
    void isBiometricEnabled().then((value) => {
      if (active) setEnabled(value)
    })
    return () => {
      active = false
    }
  }, [])

  async function toggle() {
    try {
      if (enabled) {
        await setBiometricEnabled(false)
        if (user) await forgetVaultKey(user.id)
        setEnabled(false)
        return
      }

      const status = await getBiometricStatus()
      if (!status.available) {
        Alert.alert(t("settings.biometric.unavailable_title"), t("settings.biometric.unavailable_body"))
        return
      }
      const ok = await authenticateWithBiometrics(t("biometric.prompt.confirm"))
      if (!ok) return
      await setBiometricEnabled(true)
      setEnabled(true)
      Alert.alert(t("settings.security.biometric"), t("settings.biometric.available"))
    } catch {
      Alert.alert(t("common.error"), t("settings.biometric.error"))
    }
  }

  return (
    <SettingsRow
      label={t("settings.security.biometric")}
      value={enabled ? t("settings.biometric.on") : t("settings.biometric.off")}
      onPress={() => void toggle()}
    />
  )
}
