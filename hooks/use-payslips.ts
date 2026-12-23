import { postPayslip, postPayslips } from "@/api-queries/payslips";
import { useProfileData } from "@/data-store/use-account-store";
import { useQuery } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";

export const PAYSLIPS_QUERY_KEY = ["payslips"] as const;

/** The worker's payslips. `show` false hides Payslips on More (agency hasn't turned it on, or not linked). */
export function usePayslips() {
  const hcpId = useProfileData((state) => state.userDetails?.hcp?.id);

  const query = useQuery({
    queryKey: PAYSLIPS_QUERY_KEY,
    queryFn: postPayslips,
    enabled: !!hcpId,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: "always",
    retry: 1,
  });

  const data = query.data?.status ? query.data.data ?? null : null;

  return {
    ...query,
    data,
    show: !!data?.show,
    failureMessage: query.data && !query.data.status ? query.data.message : null,
  };
}

/** One payslip with its lines (read from the payroll system when opened). */
export function usePayslip(id: number | null) {
  const query = useQuery({
    queryKey: ["payslip", id],
    queryFn: () => postPayslip(id as number),
    enabled: !!id,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });

  return {
    ...query,
    payslip: query.data?.status ? query.data.data ?? null : null,
    failureMessage: query.data && !query.data.status ? query.data.message : null,
  };
}

const day = (value: string | null, pattern: string) => {
  if (!value) return null;
  try {
    return format(parseISO(value.slice(0, 10)), pattern);
  } catch {
    return null;
  }
};

/** "1 Dec – 14 Dec 2026". */
export function payPeriod(start: string | null, end: string | null): string {
  const from = day(start, "d MMM");
  const to = day(end, "d MMM yyyy");
  return from && to ? `${from} – ${to}` : to ?? from ?? "Pay period";
}

/** "16 Dec 2026". */
export const paidOn = (date: string | null): string | null => day(date, "d MMM yyyy");
