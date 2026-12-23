import {
  AppButton,
  AppText,
  Card,
  EmptyState,
  Icon,
  ScreenHeader,
} from "@/components/design";
import { PayDetailsParts } from "@/components/pay-details-parts";
import { Radius, Space } from "@/constants/design";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useOpenPayDetails, usePayDetails } from "@/hooks/use-pay-details";
import { router } from "expo-router";
import React from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

/**
 * Pay details: bank account, super and tax declaration, masked. Update opens
 * the secure page (in the in-app browser, confirmed by an SMS code) through a
 * fresh link; the app never edits them itself.
 */
export default function PayDetailsScreen() {
  const { colors } = useAppTheme();
  const { details, failureMessage, isLoading, isError, error, refetch, isRefetching, missingParts } =
    usePayDetails();
  const { open, opening } = useOpenPayDetails();

  const complete = !!details?.complete;

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.background }]}
      edges={["top"]}
    >
      <ScreenHeader title="Pay details" onBack={() => router.back()} />

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => void refetch()}
            tintColor={colors.primary}
          />
        }
      >
        {isLoading ? (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : !details ? (
          <EmptyState
            icon="alert-circle-outline"
            tone="warning"
            title="Pay details aren't available"
            message={
              failureMessage ??
              (isError && error instanceof Error
                ? error.message
                : "We couldn't load your pay details. Please try again.")
            }
            actionLabel="Try again"
            onAction={() => void refetch()}
          />
        ) : (
          <>
            <AppText variant="callout" color="textSecondary">
              {complete
                ? "Your pay details are complete. Numbers are partly hidden to keep them safe."
                : "Add your bank account, super and tax declaration so you can be paid."}
            </AppText>

            <PayDetailsParts details={details} />

            {complete && details.can_change === false ? (
              // On file: changes go through the office (call, and they send the form by email).
              <Card radius={Radius.lg} padding={Space.md} style={styles.notice}>
                <Icon
                  name="call-outline"
                  size={20}
                  color={colors.textSecondary}
                />
                <AppText variant="callout" style={styles.flex}>
                  {details.change_message ??
                    "To change your pay details, call the office and ask them to send you the pay details form."}
                </AppText>
              </Card>
            ) : details.can_update ? (
              <>
                <AppButton
                  title={complete ? "Update" : "Fill in"}
                  icon={complete ? "create-outline" : "arrow-forward"}
                  iconPosition={complete ? "left" : "right"}
                  variant={complete ? "outline" : "primary"}
                  fullWidth
                  loading={opening}
                  disabled={opening}
                  onPress={() => void open(complete ? undefined : missingParts)}
                />
                <View style={styles.hintRow}>
                  <Icon
                    name="lock-closed-outline"
                    size={16}
                    color={colors.textTertiary}
                  />
                  <AppText
                    variant="footnote"
                    color="textTertiary"
                    style={styles.flex}
                  >
                    Opens a secure page. We'll text a code to
                    {details.mobile ? ` ${details.mobile}` : " your mobile"} to
                    confirm it's you.
                  </AppText>
                </View>
              </>
            ) : (
              <Card radius={Radius.lg} padding={Space.md} style={styles.notice}>
                <Icon
                  name="call-outline"
                  size={20}
                  color={colors.warning}
                />
                <AppText variant="callout" style={styles.flex}>
                  To change your pay details we need an Australian mobile
                  number on file to text you a code. Please contact the office.
                </AppText>
              </Card>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Space.gutter,
    paddingTop: Space.xs,
    paddingBottom: Space.xxl,
    gap: Space.md,
  },
  loading: {
    paddingVertical: Space.xxl,
    alignItems: "center",
  },
  hintRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Space.xs,
  },
  notice: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Space.sm,
  },
});
