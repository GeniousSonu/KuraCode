/**
 * Google Tag Manager / GA4, switched on by environment variables at build time:
 *   PUBLIC_GTM_ID=GTM-XXXXXXX   and/or   PUBLIC_GA_ID=G-XXXXXXXXXX
 * With neither set, the site ships no analytics code at all.
 */
const GTM_ID = /^GTM-[A-Z0-9]{4,12}$/;
const GA_ID = /^G-[A-Z0-9]{4,16}$/;

export interface AnalyticsConfig {
  gtmId: string | null;
  gaId: string | null;
}

/** IDs are interpolated into an inline script, so anything that isn't a well-formed ID is dropped. */
export function analyticsConfig(env: Record<string, string | undefined>): AnalyticsConfig | null {
  const gtm = env.PUBLIC_GTM_ID?.trim() ?? "";
  const ga = env.PUBLIC_GA_ID?.trim() ?? "";
  const gtmId = GTM_ID.test(gtm) ? gtm : null;
  const gaId = GA_ID.test(ga) ? ga : null;
  if (gtm && !gtmId) console.warn(`[analytics] PUBLIC_GTM_ID "${gtm}" is not a GTM-XXXXXXX container ID; Tag Manager is off.`);
  if (ga && !gaId) console.warn(`[analytics] PUBLIC_GA_ID "${ga}" is not a G-XXXXXXXXXX measurement ID; GA4 is off.`);
  return gtmId || gaId ? { gtmId, gaId } : null;
}

/** Consent Mode v2: nothing is stored until the visitor accepts. */
export const CONSENT_DEFAULTS = {
  ad_storage: "denied",
  ad_user_data: "denied",
  ad_personalization: "denied",
  analytics_storage: "denied",
  functionality_storage: "granted",
  security_storage: "granted",
  wait_for_update: 500,
} as const;
