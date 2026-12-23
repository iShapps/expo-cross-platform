import { AppText, Card, EmptyState, Icon, InfoRow, ScreenHeader, SectionHeader } from "@/components/design";
import { Radius, Space } from "@/constants/design";
import type { IPayslip, IPayslipLine } from "@/data-types/payslips";
import { useAppTheme } from "@/hooks/use-app-theme";
import { paidOn, payPeriod, usePayslip } from "@/hooks/use-payslips";
import { formatCurrency } from "@/utils/shifts";
import { router, useLocalSearchParams } from "expo-router";
import React from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const hours = (n: number) => `${Number(n.toFixed(2))} h`;

/** "7.6 h × $35.50", or just the hours or rate when that's all there is. */
function detail(line: IPayslipLine): string | null {
  const units = line.units ?? null;
  const rate = line.rate ?? null;
  if (units !== null && rate !== null) return `${hours(units)} × ${formatCurrency(rate)}`;
  if (units !== null) return hours(units);
  return rate !== null ? `${formatCurrency(rate)} each` : null;
}

function Lines({ title, lines, kind }: { title: string; lines: IPayslipLine[]; kind: "money" | "hours" }) {
  if (lines.length === 0) return null;
  return (
    <View style={styles.section}>
      <SectionHeader title={title} />
      <Card padding={Space.md} radius={Radius.lg}>
        {lines.map((line, i) => {
          const sub = kind === "money" ? detail(line) : null;
          const value = kind === "hours"
            ? (line.units !== null && line.units !== undefined ? hours(line.units) : "—")
            : (line.amount !== null && line.amount !== undefined ? formatCurrency(line.amount) : "—");
          return (
            <View key={`${title}-${i}`} style={[styles.line, i < lines.length - 1 && styles.lineGap]}>
              <View style={styles.flex}>
                <AppText variant="subhead">{line.name}</AppText>
                {!!sub && <AppText variant="footnote" color="textSecondary">{sub}</AppText>}
              </View>
              <AppText variant="bodyMedium">{value}</AppText>
            </View>
          );
        })}
      </Card>
    </View>
  );
}

function Totals({ p }: { p: IPayslip }) {
  const rows: [string, number][] = [
    ["Gross pay", p.gross],
    ["Tax", p.tax],
    ...(p.deductions ? ([["Deductions", p.deductions]] as [string, number][]) : []),
    ...(p.reimbursements ? ([["Reimbursements", p.reimbursements]] as [string, number][]) : []),
    ["Net pay", p.net],
  ];
  return (
    <Card padding={Space.md} radius={Radius.lg}>
      {rows.map(([label, amount], i) => (
        <InfoRow key={label} label={label} value={formatCurrency(amount)} isLast={i === rows.length - 1} />
      ))}
    </Card>
  );
}

/** One payslip: net pay up top, the totals, then what makes it up (read from the payroll system when opened). */
export default function PayslipScreen() {
  const { colors } = useAppTheme();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const payslipId = id ? Number(id) : null;
  const { payslip: p, isLoading, isError, error, refetch, isRefetching, failureMessage } = usePayslip(payslipId);
  const paid = p ? paidOn(p.payment_date) : null;

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]} edges={["top"]}>
      <ScreenHeader title="Payslip" onBack={() => router.back()} />

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor={colors.primary} />
        }
      >
        {isLoading ? (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : !p ? (
          <EmptyState
            icon="alert-circle-outline"
            tone="warning"
            title="This payslip isn't available"
            message={
              failureMessage ??
              (isError && error instanceof Error ? error.message : "We couldn't load this payslip. Please try again.")
            }
            actionLabel="Try again"
            onAction={() => void refetch()}
          />
        ) : (
          <>
            <Card padding={Space.lg} radius={Radius.xl} raised>
              <AppText variant="subhead" color="textSecondary">{payPeriod(p.start, p.end)}</AppText>
              <AppText variant="display">{formatCurrency(p.net)}</AppText>
              <AppText variant="footnote" color="textSecondary">
                Net pay{paid ? `, paid ${paid}` : ""}
              </AppText>
            </Card>

            <Totals p={p} />

            <Card padding={Space.md} radius={Radius.lg}>
              <InfoRow label="Super paid into your fund" value={formatCurrency(p.super)} isLast />
            </Card>

            {p.lines ? (
              <>
                <Lines title="Earnings" lines={p.lines.earnings} kind="money" />
                <Lines title="Deductions" lines={p.lines.deductions} kind="money" />
                <Lines title="Reimbursements" lines={p.lines.reimbursements} kind="money" />
                <Lines title="Tax" lines={p.lines.tax} kind="money" />
                <Lines title="Super" lines={p.lines.super} kind="money" />
                <Lines title="Leave added" lines={p.lines.leave} kind="hours" />
              </>
            ) : (
              <View style={styles.hintRow}>
                <Icon name="information-circle-outline" size={16} color={colors.textTertiary} />
                <AppText variant="footnote" color="textTertiary" style={styles.flex}>
                  Only the totals can be shown right now. Pull down to try again for your hours and rates.
                </AppText>
              </View>
            )}

            <AppText variant="footnote" color="textSecondary">
              {"Something doesn't look right? Contact the office: they can check it with you."}
            </AppText>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  content: { paddingHorizontal: Space.gutter, paddingTop: Space.xs, paddingBottom: Space.xxl, gap: Space.md },
  loading: { paddingVertical: Space.xxl, alignItems: "center" },
  section: { gap: Space.xs },
  line: { flexDirection: "row", alignItems: "center", gap: Space.sm },
  lineGap: { marginBottom: Space.sm },
  flex: { flex: 1 },
  hintRow: { flexDirection: "row", alignItems: "center", gap: Space.xs },
});
