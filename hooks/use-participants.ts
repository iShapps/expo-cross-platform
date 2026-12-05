import { getParticipants } from "@/api-queries/participants";
import { useQuery } from "@tanstack/react-query";

/**
 * The people this worker supports. Shared by the Clients tab and Home's
 * tile (same cache). Pass `enabled: false` when the organisation doesn't
 * show clients.
 */
export function useParticipants(enabled = true) {
  return useQuery({
    queryKey: ["participants"],
    queryFn: getParticipants,
    enabled,
    gcTime: 1000 * 60 * 60,
    staleTime: 1000 * 60 * 5,
    refetchInterval: 30 * 60 * 1000,
    retry: 1,
  });
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * "12 Mar 1958 · 68" from a YYYY-MM-DD date of birth. Parsed by hand: a
 * calendar date, never shifted by time zones.
 */
export function formatBirthDate(dob?: string | null): string | null {
  const match = dob?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (month < 1 || month > 12) return null;
  const today = new Date();
  let age = today.getFullYear() - year;
  const beforeBirthday =
    today.getMonth() + 1 < month || (today.getMonth() + 1 === month && today.getDate() < day);
  if (beforeBirthday) age -= 1;
  const date = `${day} ${MONTHS[month - 1]} ${year}`;
  return age >= 0 ? `${date} · ${age}` : date;
}

/** "Margaret (Peggy) Smith"-style: the name with the preferred name when it differs. */
export function displayName(name: string, preferred?: string | null): { name: string; preferred: string | null } {
  const p = preferred?.trim();
  return { name, preferred: p && p.toLowerCase() !== name.trim().toLowerCase() ? p : null };
}
