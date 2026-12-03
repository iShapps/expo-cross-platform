import { AppText, Icon, IconBadge, PressableCard } from "@/components/design";
import { Radius, Space } from "@/constants/design";
import { useAppTheme } from "@/hooks/use-app-theme";
import { usePayDetails } from "@/hooks/use-pay-details";
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";

/**
 * Reminder for a registered worker whose pay details aren't complete: tapping
 * opens the Pay details screen. Renders nothing while loading, when they're
 * complete, or when the backend doesn't know pay details (older servers).
 */
export function PayDetailsBanner() {
  const { colors } = useAppTheme();
  const { details } = usePayDetails();

  if (!details || details.complete) return null;

  return (
    <PressableCard
      onPress={() => router.push("/(main)/pay-details")}
      accessibilityRole="button"
      accessibilityLabel="Add your pay details so you can be paid"
      accessibilityHint="Opens Pay details"
      radius={Radius.xl}
      padding={Space.md}
      style={[styles.card, { borderColor: colors.warning }]}
    >
      <View style={styles.row}>
        <IconBadge icon="wallet-outline" tone="warning" size={40} />
        <View style={styles.text}>
          <AppText variant="headline">Add your pay details</AppText>
          <AppText variant="footnote" color="textSecondary">
            Add your pay details so you can be paid.
          </AppText>
        </View>
        <Icon name="chevron-forward" size={18} color={colors.textTertiary} />
      </View>
    </PressableCard>
  );
}

export default PayDetailsBanner;

const styles = StyleSheet.create({
  card: {
    minHeight: 64,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: Space.sm,
  },
  text: {
    flex: 1,
    gap: 2,
  },
});
