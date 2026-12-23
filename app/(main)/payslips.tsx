import { AppText, Card, EmptyState, ListGroup, ListRow, ScreenHeader } from "@/components/design";
import { Space } from "@/constants/design";
import { useAppTheme } from "@/hooks/use-app-theme";
import { paidOn, payPeriod, usePayslips } from "@/hooks/use-payslips";
import { formatCurrency } from "@/utils/shifts";
import { router } from "expo-router";
import React from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

/**
 * Payslips: the worker's own, from the pay runs their agency has posted in its payroll system, newest first. Opening
 * one shows what makes it up. There's no pay run to choose: they only ever see theirs.
 */
export default function PayslipsScreen() {
  const { colors } = useAppTheme();
  const { data, isLoading, isError, error, refetch, isRefetching, failureMessage } = usePayslips();
  const payslips = data?.payslips ?? [];

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]} edges={["top"]}>
      <ScreenHeader title="Payslips" onBack={() => router.back()} />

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
        ) : !data ? (
          <EmptyState
            icon="alert-circle-outline"
            tone="warning"
            title="Payslips aren't available"
            message={
              failureMessage ??
              (isError && error instanceof Error ? error.message : "We couldn't load your payslips. Please try again.")
            }
            actionLabel="Try again"
            onAction={() => void refetch()}
          />
        ) : !data.show ? (
          <EmptyState
            icon="receipt-outline"
            title="Payslips aren't available yet"
            message="Your payslips will show here once the office has set them up for you."
          />
        ) : payslips.length === 0 ? (
          <EmptyState
            icon="receipt-outline"
            title="No payslips yet"
            message="Your payslips show here once you've been paid."
          />
        ) : (
          <>
            <AppText variant="callout" color="textSecondary">
              Your payslips from the last two years. Tap one to see your hours, tax and super.
            </AppText>
            <ListGroup>
              {payslips.map((p, i) => {
                const paid = paidOn(p.payment_date);
                return (
                  <ListRow
                    key={p.id}
                    icon="receipt-outline"
                    title={payPeriod(p.start, p.end)}
                    subtitle={paid ? `Paid ${paid}` : undefined}
                    value={formatCurrency(p.net)}
                    accessibilityLabel={`Payslip for ${payPeriod(p.start, p.end)}, net pay ${formatCurrency(p.net)}`}
                    onPress={() => router.push({ pathname: "/(main)/payslip", params: { id: String(p.id) } } as never)}
                    isLast={i === payslips.length - 1}
                  />
                );
              })}
            </ListGroup>
            <Card padding={Space.md}>
              <AppText variant="footnote" color="textSecondary">
                {"Something doesn't look right? Contact the office: they can check it with you."}
              </AppText>
            </Card>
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
});
