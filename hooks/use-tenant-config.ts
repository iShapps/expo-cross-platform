import { getGeneralAppConfigs } from "@/api-queries/configs";
import { useConfigSettings } from "@/data-store/config-store";
import type {
  TenantCapability,
  TenantConfig,
  TenantTerm,
  TenantTermKey,
} from "@/data-types/config";
import { error } from "@/utils/logger";
import { useMemo } from "react";

/**
 * The organisation's set-up for the app (`tenant_config`). null when the
 * backend doesn't send it (older backends): callers then behave exactly as
 * an agency app always has.
 */
export function useTenantConfig(): TenantConfig | null {
  return useConfigSettings((state) => state.tenantConfig);
}

/**
 * Whether the organisation has a capability. Without a config the answer is
 * the agency default (`fallback`, true unless given), so nothing changes for
 * older backends.
 */
export function useCapability(name: TenantCapability, fallback = true): boolean {
  return useConfigSettings((state) => {
    const value = state.tenantConfig?.capabilities?.[name];
    return typeof value === "boolean" ? value : fallback;
  });
}

/** Whether a module is switched on (false when there's no config). */
export function useModule(name: string): boolean {
  return useConfigSettings(
    (state) => state.tenantConfig?.modules?.includes(name) ?? false,
  );
}

const DEFAULT_TERMS: Record<TenantTermKey, TenantTerm> = {
  worker: { singular: "Worker", plural: "Workers" },
  participant: { singular: "Participant", plural: "Participants" },
  site: { singular: "Site", plural: "Sites" },
};

/** The organisation's words (e.g. participant → Client/Clients), with defaults when missing. */
export function useTerms(): Record<TenantTermKey, TenantTerm> {
  const terms = useConfigSettings((state) => state.tenantConfig?.terms);
  return useMemo(() => {
    const pick = (key: TenantTermKey): TenantTerm => ({
      singular: terms?.[key]?.singular?.trim() || DEFAULT_TERMS[key].singular,
      plural: terms?.[key]?.plural?.trim() || DEFAULT_TERMS[key].plural,
    });
    return {
      worker: pick("worker"),
      participant: pick("participant"),
      site: pick("site"),
    };
  }, [terms]);
}

/**
 * Providers (no broadcast) with the participants module: a Clients tab takes
 * the place of open Shifts. False without a config (today's agency layout).
 */
export function useShowsClients(): boolean {
  const broadcast = useCapability("broadcast");
  const participants = useModule("participants");
  return !broadcast && participants;
}

/**
 * Reloads common content (and with it tenant_config) for the organisation
 * that's active now. Used after switching organisation; failures keep what's
 * stored.
 */
export async function refreshTenantConfig(): Promise<void> {
  try {
    const response = await getGeneralAppConfigs();
    if (response?.status && response.data) {
      useConfigSettings.getState().setConfigSettings(response.data);
    }
  } catch (err) {
    error("[TenantConfig] refresh failed:", err);
  }
}
