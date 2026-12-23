/**
 * The worker's pay details (backend PayDetailsController; docs/pay-details-design.md § The worker app).
 * Numbers arrive masked; the app never edits them itself (the secure web page does).
 */

export type PayDetailsPart = "bank" | "super" | "tax";

export interface IPayDetails {
  complete: boolean;
  bank: {
    complete: boolean;
    account_name: string | null;
    bsb: string | null;
    bank_name: string | null;
    account_number: string | null;
  };
  super: {
    complete: boolean;
    fund_name: string | null;
    member_number: string | null;
    is_default: boolean;
  };
  tax: {
    complete: boolean;
    tfn: string | null;
    exemption: string | null;
  };
  mobile: string | null;
  /** False when there's no Australian mobile on file for the SMS code. */
  can_update: boolean;
  /** False: details already on file are changed through the office, not here (older servers send nothing: true). */
  can_change?: boolean;
  /** What to tell them when they can't change them here (call the office, who send the form). */
  change_message?: string | null;}

export interface IPayDetailsResponse {
  status: boolean;
  message: string;
  data?: IPayDetails | null;
}

export interface IPayDetailsLinkResponse {
  status: boolean;
  message: string;
  data?: { url: string; expires_at: string | null; parts: PayDetailsPart[] } | null;
}
