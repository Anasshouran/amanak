import { Text, View } from "react-native"
import { useNetworkState } from "expo-network"
import { useLocale } from "../design/LocaleProvider"
import { useTokens } from "../design/tokens"

/**
 * Always-visible connectivity indicator. Shown at the top of every screen via
 * `Header`, so the user knows when the vault is serving locally cached data.
 */
export function OfflineBadge() {
  const { isConnected, isInternetReachable } = useNetworkState()
  const { t } = useLocale()
  const tokens = useTokens()
  const offline = isConnected === false || isInternetReachable === false
  if (!offline) return null
  return (
    <View
      accessibilityRole="alert"
      style={{
        backgroundColor: tokens.c.warning,
        paddingHorizontal: tokens.space[3],
        paddingVertical: tokens.space[1],
        alignItems: "center",
      }}
    >
      <Text style={{ color: "#0B1E3A", fontSize: tokens.size.xs, fontWeight: "700" }}>
        {t("offline.badge")}
      </Text>
    </View>
  )
}
