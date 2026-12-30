import { apiFetch } from "@/lib/client";

export const USAGE_EVENT = "leo:usage";

export type Plan = "free" | "pro";
export type Feature = "assistant" | "transcription" | "storage";

export interface Meter {
  used: number;
  limit: number;
  remaining: number;
}

export interface CoinEntry {
  id: string;
  amount: number;
  balance_after: number;
  reason: string;
  note: string | null;
  created_at: string;
}

export interface PlanState {
  balance: number;
  plan: Plan;
  pro_until: string | null;
  unlimited_pro: boolean;
  usage: Record<Feature, Meter> & { resets_at: string };
  history: CoinEntry[];
}

export interface CoinsState extends PlanState {
  plans: Record<Plan, Record<Feature, number>>;
  rules: {
    signup: number;
    referral: number;
    referral_days: number;
    redeem_cost: number;
    redeem_days: number;
    redeem_per_month: number;
  };
  redeemed_this_month: number;
  referral_code: string;
  links: { web: string; telegram: string | null };
  referrals: { pending: number; rewarded: number };
}

export interface AdminReferral {
  id: string;
  inviter_email: string;
  invitee_email: string;
  source: string;
  status: string;
  reject_reason: string | null;
  active_days: number;
  created_at: string;
  rewarded_at: string | null;
}

export interface AdminCoins extends PlanState {
  referrals: AdminReferral[];
}

export interface AdminCoinsOverview {
  total_balance: number;
  holders: Array<{ id: string; email: string | null; full_name: string; balance: number }>;
  referrals: AdminReferral[];
}

export function loadCoins(quiet = false): Promise<CoinsState> {
  return apiFetch<CoinsState>("/api/coins", { timeoutHandling: quiet ? "silent" : "local" });
}

export function redeemPro(requestId: string, expected: number): Promise<CoinsState> {
  return apiFetch<CoinsState>("/api/coins/redeem", {
    method: "POST",
    timeoutHandling: "local",
    body: JSON.stringify({ request_id: requestId, expected_redeemed: expected }),
  });
}

export function formatSize(bytes: number): string {
  const mb = bytes / 1024 ** 2;
  const short = (value: number) => String(Math.round(value * 10) / 10);
  if (mb >= 1024) return `${short(mb / 1024)} GB`;
  if (bytes > 0 && mb < 0.1) return "<0.1 MB";
  return `${short(mb)} MB`;
}

export function signed(amount: number): string {
  return amount > 0 ? `+${amount}` : String(amount);
}
