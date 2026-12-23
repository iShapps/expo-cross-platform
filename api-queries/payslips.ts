import { postResource } from "@/api-actions/mutations";
import type { IPayslipResponse, IPayslipsResponse } from "@/data-types/payslips";

/** POST hcp/payslips: their own payslips' totals, newest first, and whether to show Payslips at all. */
export async function postPayslips(): Promise<IPayslipsResponse> {
  return postResource<Record<string, never>, IPayslipsResponse>("/hcp/payslips", {});
}

/** POST hcp/payslips/{id}: one of theirs with what makes it up. */
export async function postPayslip(id: number): Promise<IPayslipResponse> {
  return postResource<Record<string, never>, IPayslipResponse>(`/hcp/payslips/${id}`, {});
}
