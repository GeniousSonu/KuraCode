/** What an account may do. The only place that decides (docs/LIVE.md, section 1). */
import { PLAN_LIMITS, PRO_TRIAL_DAYS, type Entitlements } from "@kuracode/config/plans";
import { SUPPORT_EMAIL } from "@kuracode/config/urls";
import { query } from "./db.ts";
import { HttpError, epochMs, num } from "./http.ts";

export type ProMode = "early_access" | "paid";

export const proMode = (): ProMode => (process.env.KURACODE_PRO_MODE?.trim() === "paid" ? "paid" : "early_access");

export const upgradeUrl = (): string => process.env.PRO_UPGRADE_URL?.trim() || `mailto:${SUPPORT_EMAIL}?subject=KuraCode%20Pro`;

const pro = (status: "early_access" | "trial" | "active", endsAt: number | null): Entitlements => ({
  plan: "pro",
  status,
  cloudSync: true,
  maxSyncedSnippets: PLAN_LIMITS.pro.maxSyncedSnippets,
  endsAt,
});

export async function getEntitlements(userId: string): Promise<Entitlements> {
  if (proMode() === "early_access") return pro("early_access", null);
  // The first request in paid mode starts the trial.
  const [row] = await query<{ status: "trial" | "active" | "ended"; endsAt: unknown }>(
    `WITH started AS (
       INSERT INTO public.subscriptions (user_id, status, current_period_end, source)
       VALUES ($1, 'trial', NOW() + $2::int * INTERVAL '1 day', 'trial')
       ON CONFLICT (user_id) DO NOTHING
       RETURNING status, current_period_end)
     SELECT status, ${epochMs("current_period_end")} AS "endsAt" FROM started
     UNION ALL
     SELECT status, ${epochMs("current_period_end")} FROM public.subscriptions WHERE user_id = $1
     LIMIT 1`,
    [userId, PRO_TRIAL_DAYS]
  );
  const endsAt = num(row?.endsAt);
  if (row && row.status !== "ended" && (endsAt === null || endsAt > Date.now())) return pro(row.status, endsAt);
  return { plan: "free", status: "ended", cloudSync: false, maxSyncedSnippets: PLAN_LIMITS.free.maxSyncedSnippets, endsAt };
}

export async function requirePro(userId: string): Promise<Entitlements> {
  const entitlements = await getEntitlements(userId);
  if (!entitlements.cloudSync) {
    throw new HttpError(402, "Live sync and sharing need KuraCode Pro. Everything on this device keeps working.", "plan_required");
  }
  return entitlements;
}
