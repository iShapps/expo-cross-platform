/**
 * The worker's own payslips (backend Mobile\PayslipController; docs/integrations-design.md § Payslips): totals from the
 * payroll system's posted pay runs. Shown only when the agency turns payslips on in the app and the worker is linked.
 */

export interface IPayslipSummary {
  id: number;
  start: string | null;
  end: string | null;
  payment_date: string | null;
  gross: number;
  tax: number;
  super: number;
  deductions: number;
  reimbursements: number;
  net: number;
}

export interface IPayslipLine {
  name: string;
  /** Hours (earnings, leave). */
  units?: number | null;
  rate?: number | null;
  amount?: number | null;
}

export interface IPayslip extends IPayslipSummary {
  /** Null when the payroll system can't be read right now: only the totals show. */
  lines: {
    earnings: IPayslipLine[];
    deductions: IPayslipLine[];
    reimbursements: IPayslipLine[];
    tax: IPayslipLine[];
    super: IPayslipLine[];
    leave: IPayslipLine[];
  } | null;
}

export interface IPayslipsData {
  /** False: the agency doesn't show payslips in the app, or the worker isn't linked yet. Hide Payslips. */
  show: boolean;
  /** The payroll system's name (Xero). */
  label: string | null;
  has_lines: boolean;
  payslips: IPayslipSummary[];
}

export interface IPayslipsResponse {
  status: boolean;
  message: string;
  data?: IPayslipsData | null;
}

export interface IPayslipResponse {
  status: boolean;
  message: string;
  data?: IPayslip | null;
}
