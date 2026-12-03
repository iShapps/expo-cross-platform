import { postResource } from "@/api-actions/mutations";
import type {
  IPayDetailsLinkResponse,
  IPayDetailsResponse,
  PayDetailsPart,
} from "@/data-types/pay-details";

/** POST hcp/pay-details: bank, super and tax declaration, masked. */
export async function postPayDetails(): Promise<IPayDetailsResponse> {
  return postResource<Record<string, never>, IPayDetailsResponse>(
    "/hcp/pay-details",
    {},
  );
}

/** POST hcp/pay-details/link: a one-time link to the secure page (default: all three parts). */
export async function postPayDetailsLink(
  parts?: PayDetailsPart[],
): Promise<IPayDetailsLinkResponse> {
  return postResource<{ parts?: PayDetailsPart[] }, IPayDetailsLinkResponse>(
    "/hcp/pay-details/link",
    parts && parts.length > 0 ? { parts } : {},
  );
}
