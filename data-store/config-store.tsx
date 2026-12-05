import { IConfigData, TenantConfig } from "@/data-types/config";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface AccountStoreType {
  clearDetails: () => void;
  configSettings: IConfigData | null;
  setConfigSettings: (configSettings: IConfigData | null) => void;
  /**
   * The organisation's set-up for the app (`tenant_config`), from
   * get-common-content or the login response. null: an older backend that
   * doesn't send it, or not loaded yet; the app then behaves as an agency.
   */
  tenantConfig: TenantConfig | null;
  setTenantConfig: (tenantConfig: TenantConfig | null) => void;
}

export const useConfigSettings = create<AccountStoreType>()(
  persist(
    (set) => ({
      configSettings: null,
      tenantConfig: null,
      // Common content carries tenant_config: keep the two in step.
      setConfigSettings: (configSettings) =>
        set({ configSettings, tenantConfig: configSettings?.tenant_config ?? null }),
      setTenantConfig: (tenantConfig) => set({ tenantConfig }),
      clearDetails: () => set({ configSettings: null, tenantConfig: null }),
    }),
    {
      name: "ishapps--config-settings",
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);
