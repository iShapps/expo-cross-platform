import { AppText, Card, Chip, IconBadge, type IconName } from "@/components/design";
import { Radius, Space } from "@/constants/design";
import type { IPayDetails, PayDetailsPart } from "@/data-types/pay-details";
import { useAppTheme } from "@/hooks/use-app-theme";
import { StyleSheet, View } from "react-native";

const PART_META: Record<PayDetailsPart, { title: string; icon: IconName }> = {
  bank: { title: "Bank account", icon: "card-outline" },
  super: { title: "Super", icon: "wallet-outline" },
  tax: { title: "Tax declaration", icon: "document-text-outline" },
};

/** The masked lines shown under each part. */
function partLines(details: IPayDetails | null, part: PayDetailsPart): string[] {
  if (!details) return [];
  if (part === "bank") {
    const b = details.bank;
    return [
      b.account_name,
      [b.bank_name, b.bsb ? `BSB ${b.bsb}` : null].filter(Boolean).join(" · "),
      b.account_number ? `Account ${b.account_number}` : null,
    ].filter((line): line is string => !!line);
  }
  if (part === "super") {
    const s = details.super;
    return [
      s.fund_name,
      s.member_number ? `Member ${s.member_number}` : null,
      s.is_default ? "The organisation's default fund" : null,
    ].filter((line): line is string => !!line);
  }
  const t = details.tax;
  return [
    t.tfn ? `TFN ${t.tfn}` : null,
    t.exemption ? `Exemption: ${t.exemption}` : null,
  ].filter((line): line is string => !!line);
}

const PART_TODO: Record<PayDetailsPart, string> = {
  bank: "Where your pay goes",
  super: "Your super fund, or the default fund",
  tax: "Your tax file number declaration",
};

/** Bank account, super and tax declaration, each done or to do, with masked values. */
export function PayDetailsParts({ details }: { details: IPayDetails | null }) {
  const { colors } = useAppTheme();
  const parts: PayDetailsPart[] = ["bank", "super", "tax"];

  return (
    <Card radius={Radius.xl} padding={0}>
      {parts.map((part, index) => {
        const meta = PART_META[part];
        const done = !!details?.[part]?.complete;
        const lines = done ? partLines(details, part) : [PART_TODO[part]];
        return (
          <View
            key={part}
            style={[
              styles.row,
              index < parts.length - 1 && {
                borderBottomWidth: StyleSheet.hairlineWidth,
                borderBottomColor: colors.border,
              },
            ]}
            accessible
            accessibilityLabel={`${meta.title}: ${done ? "done" : "to do"}`}
          >
            <IconBadge icon={meta.icon} tone={done ? "success" : "neutral"} size={40} />
            <View style={styles.text}>
              <AppText variant="bodyMedium">{meta.title}</AppText>
              {lines.map((line) => (
                <AppText key={line} variant="footnote" color="textSecondary">
                  {line}
                </AppText>
              ))}
            </View>
            <Chip
              label={done ? "Done" : "To do"}
              tone={done ? "success" : "warning"}
              icon={done ? "checkmark-circle" : "time-outline"}
            />
          </View>
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: Space.sm,
    paddingHorizontal: Space.md,
    paddingVertical: Space.sm,
    minHeight: 64,
  },
  text: {
    flex: 1,
    gap: 2,
  },
});
