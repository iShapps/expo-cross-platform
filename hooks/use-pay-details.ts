import { isAuthError } from "@/api-actions/error-utils";
import { postPayDetails, postPayDetailsLink } from "@/api-queries/pay-details";
import { useProfileData } from "@/data-store/use-account-store";
import type { IPayDetails, PayDetailsPart } from "@/data-types/pay-details";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useState } from "react";
import { Alert } from "react-native";

export const PAY_DETAILS_QUERY_KEY = ["pay-details"] as const;

export const PAY_DETAILS_PARTS: PayDetailsPart[] = ["bank", "super", "tax"];

/** The parts still to do (all three when nothing is known yet). */
export function missingPayParts(details?: IPayDetails | null): PayDetailsPart[] {
  if (!details) return PAY_DETAILS_PARTS;
  return PAY_DETAILS_PARTS.filter((part) => !details[part]?.complete);
}

/**
 * Where the worker's bank account, super and tax declaration are up to
 * (masked). Shared by the Pay details screen, the onboarding step and the
 * reminder banner. `enabled` overrides the default (signed in with a worker
 * profile), e.g. for onboarding.
 */
export function usePayDetails(options: { enabled?: boolean } = {}) {
  const hcpId = useProfileData((state) => state.userDetails?.hcp?.id);

  const query = useQuery({
    queryKey: PAY_DETAILS_QUERY_KEY,
    queryFn: postPayDetails,
    enabled: options.enabled ?? !!hcpId,
    staleTime: 5 * 60 * 1000,
    gcTime: 1000 * 60 * 60,
    refetchOnWindowFocus: "always",
    refetchOnReconnect: true,
    retry: 1,
  });

  const details = query.data?.status ? query.data.data ?? null : null;

  return {
    ...query,
    details,
    /** The server's message when it answered status:false. */
    failureMessage: query.data && !query.data.status ? query.data.message : null,
    missingParts: missingPayParts(details),
  };
}

/**
 * Opens the secure Pay details page in the in-app browser through a fresh
 * one-time link, then refetches the status when the browser closes (and again
 * when the app comes back to the foreground, via the query's focus refetch).
 */
export function useOpenPayDetails() {
  const queryClient = useQueryClient();
  const [opening, setOpening] = useState(false);

  const open = useCallback(
    async (parts?: PayDetailsPart[]) => {
      if (opening) return;
      setOpening(true);
      try {
        const response = await postPayDetailsLink(parts);
        if (!response.status || !response.data?.url) {
          Alert.alert(
            "Pay details",
            response.message || "We couldn't open the pay details page. Please try again.",
          );
          return;
        }
        await WebBrowser.openBrowserAsync(response.data.url, {
          presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
          dismissButtonStyle: "done",
        });
      } catch (error) {
        if (isAuthError(error)) return;
        Alert.alert(
          "Pay details",
          error instanceof Error
            ? error.message
            : "We couldn't open the pay details page. Please try again.",
        );
      } finally {
        setOpening(false);
        await queryClient.invalidateQueries({ queryKey: PAY_DETAILS_QUERY_KEY });
      }
    },
    [opening, queryClient],
  );

  return { open, opening };
}
