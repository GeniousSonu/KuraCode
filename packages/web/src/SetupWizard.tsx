import { useEffect, useState } from "react";

export interface CapabilityItem {
  name: string;
  status: "ENABLED" | "DISABLED_MISSING_CONFIG" | "DISABLED_BY_OWNER" | "DEGRADED";
  description: string;
  requiredVars: string[];
  missingVars: string[];
  fallbackStrategy?: string;
  guideLink: string;
}

const DEFAULT_CAPABILITIES: Record<string, CapabilityItem> = {
  "auth.google": {
    name: "auth.google",
    status: "DISABLED_MISSING_CONFIG",
    description: "Google OAuth 2.0 / OIDC Sign-In",
    requiredVars: ["VITE_PUBLIC_GOOGLE_CLIENT_ID"],
    missingVars: ["VITE_PUBLIC_GOOGLE_CLIENT_ID"],
    fallbackStrategy: "Offline local mode",
    guideLink: "docs/setup/02-google-cloud.md",
  },
  "auth.github": {
    name: "auth.github",
    status: "DISABLED_MISSING_CONFIG",
    description: "GitHub OAuth App Sign-In",
    requiredVars: ["VITE_PUBLIC_GITHUB_CLIENT_ID"],
    missingVars: ["VITE_PUBLIC_GITHUB_CLIENT_ID"],
    fallbackStrategy: "Offline local mode",
    guideLink: "docs/setup/01-github.md",
  },
  "db.cloud": {
    name: "db.cloud",
    status: "DEGRADED",
    description: "Cloud PostgreSQL Storage (Supabase)",
    requiredVars: ["VITE_PUBLIC_SUPABASE_URL", "VITE_PUBLIC_SUPABASE_ANON_KEY"],
    missingVars: ["VITE_PUBLIC_SUPABASE_URL", "VITE_PUBLIC_SUPABASE_ANON_KEY"],
    fallbackStrategy: "Local browser storage / IndexedDB with JSON export",
    guideLink: "docs/setup/04-supabase.md",
  },
  "realtime": {
    name: "realtime",
    status: "DEGRADED",
    description: "Real-time WebSocket Sync across devices",
    requiredVars: ["VITE_PUBLIC_SUPABASE_URL", "VITE_PUBLIC_SUPABASE_ANON_KEY"],
    missingVars: ["VITE_PUBLIC_SUPABASE_URL", "VITE_PUBLIC_SUPABASE_ANON_KEY"],
    fallbackStrategy: "Offline mutation queue and local polling",
    guideLink: "docs/setup/04-supabase.md",
  },
  "email.send": {
    name: "email.send",
    status: "DEGRADED",
    description: "Transactional Email via Resend",
    requiredVars: ["Configured on server/API backend"],
    missingVars: ["Configured on server/API backend"],
    fallbackStrategy: "Direct invite link copying",
    guideLink: "docs/setup/05-resend.md",
  },
  "ratelimit.redis": {
    name: "ratelimit.redis",
    status: "DEGRADED",
    description: "Atomic Rate Limiting & Ephemeral Cache (Upstash)",
    requiredVars: ["Configured on server/API backend"],
    missingVars: ["Configured on server/API backend"],
    fallbackStrategy: "In-memory sliding window rate limiter",
    guideLink: "docs/setup/07-upstash-redis.md",
  },
  "captcha": {
    name: "captcha",
    status: "ENABLED",
    description: "Self-hosted ALTCHA Proof-of-Work Bot Protection",
    requiredVars: ["Configured on server/API backend"],
    missingVars: [],
    fallbackStrategy: "Local sliding-window IP rate limiting",
    guideLink: "docs/setup/03-cloudflare.md",
  },
  "errors.sentry": {
    name: "errors.sentry",
    status: "DEGRADED",
    description: "Error Tracking with Content Scrubbing (Sentry)",
    requiredVars: ["VITE_PUBLIC_SENTRY_DSN"],
    missingVars: ["VITE_PUBLIC_SENTRY_DSN"],
    fallbackStrategy: "Local structured logging and diagnostic bundle export",
    guideLink: "docs/setup/06-sentry.md",
  },
  "uptime.status": {
    name: "uptime.status",
    status: "DEGRADED",
    description: "UptimeRobot Monitoring & Status Page",
    requiredVars: ["Configured on monitoring backend"],
    missingVars: ["Configured on monitoring backend"],
    fallbackStrategy: "Built-in /healthz & /readyz probes",
    guideLink: "docs/setup/08-uptimerobot.md",
  },
  "analytics.firebase": {
    name: "analytics.firebase",
    status: "DISABLED_MISSING_CONFIG",
    description: "Firebase Web SDK & Google Analytics (Web App only)",
    requiredVars: ["VITE_PUBLIC_FIREBASE_API_KEY", "VITE_PUBLIC_FIREBASE_PROJECT_ID"],
    missingVars: ["VITE_PUBLIC_FIREBASE_API_KEY", "VITE_PUBLIC_FIREBASE_PROJECT_ID"],
    fallbackStrategy: "Zero-telemetry local mode",
    guideLink: "https://firebase.google.com/docs/web/setup",
  },
};

export function SetupWizard() {
  const [capabilities, setCapabilities] = useState<Record<string, CapabilityItem>>(() => {
    const caps = { ...DEFAULT_CAPABILITIES };
    const env = typeof import.meta !== "undefined" && import.meta.env ? import.meta.env : ({} as Record<string, string | undefined>);
    if (env.VITE_PUBLIC_GOOGLE_CLIENT_ID) {
      caps["auth.google"] = {
        ...caps["auth.google"],
        status: "ENABLED",
        missingVars: [],
      };
    }
    if (env.VITE_PUBLIC_GITHUB_CLIENT_ID) {
      caps["auth.github"] = {
        ...caps["auth.github"],
        status: "ENABLED",
        missingVars: [],
      };
    }
    if (env.VITE_PUBLIC_SUPABASE_URL && env.VITE_PUBLIC_SUPABASE_ANON_KEY) {
      caps["db.cloud"] = {
        ...caps["db.cloud"],
        status: "ENABLED",
        missingVars: [],
      };
      caps["realtime"] = {
        ...caps["realtime"],
        status: "ENABLED",
        missingVars: [],
      };
    }
    if (env.VITE_PUBLIC_FIREBASE_API_KEY && env.VITE_PUBLIC_FIREBASE_PROJECT_ID) {
      caps["analytics.firebase"] = {
        ...caps["analytics.firebase"],
        status: "ENABLED",
        missingVars: [],
      };
    }
    return caps;
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Attempt to fetch live capability status from API if running
    const apiUrl = import.meta.env.VITE_PUBLIC_API_URL ? `${import.meta.env.VITE_PUBLIC_API_URL}/api/capabilities` : "/api/capabilities";
    fetch(apiUrl)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.capabilities) {
          setCapabilities(data.capabilities);
        }
      })
      .catch(() => {
        // Fall back cleanly to default client capabilities
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div style={{ padding: "20px", background: "#111418", borderRadius: "8px", color: "#e6edf3", marginTop: "24px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
        <div>
          <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 600 }}>First-Run Service Setup & Capability Health</h2>
          <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#8b949e" }}>
            KuraCode runs 100% offline in Zero-Account mode. Connect services one by one; each feature activates automatically.
          </p>
        </div>
        <span style={{ fontSize: "12px", background: "#00b96c22", color: "#00b96c", padding: "4px 8px", borderRadius: "4px", border: "1px solid #00b96c44" }}>
          Zero Secrets Exposed
        </span>
      </div>

      {loading ? (
        <p>Checking service capabilities...</p>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px", textAlign: "left" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid #30363d", color: "#8b949e" }}>
                <th style={{ padding: "8px 12px" }}>Capability</th>
                <th style={{ padding: "8px 12px" }}>Status</th>
                <th style={{ padding: "8px 12px" }}>Active Strategy / Fallback</th>
                <th style={{ padding: "8px 12px" }}>Guide</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(capabilities).map(([key, cap]) => {
                let badgeColor = "#f85149";
                let badgeBg = "#f8514922";
                if (cap.status === "ENABLED") {
                  badgeColor = "#3fb950";
                  badgeBg = "#3fb95022";
                } else if (cap.status === "DEGRADED") {
                  badgeColor = "#d29922";
                  badgeBg = "#d2992222";
                }

                return (
                  <tr key={key} style={{ borderBottom: "1px solid #21262d" }}>
                    <td style={{ padding: "10px 12px", fontWeight: 500 }}>
                      <div>{cap.name}</div>
                      <div style={{ fontSize: "11px", color: "#8b949e" }}>{cap.description}</div>
                    </td>
                    <td style={{ padding: "10px 12px" }}>
                      <span style={{ color: badgeColor, background: badgeBg, padding: "2px 6px", borderRadius: "4px", fontSize: "11px", fontWeight: 600 }}>
                        {cap.status}
                      </span>
                    </td>
                    <td style={{ padding: "10px 12px", color: "#c9d1d9" }}>
                      {cap.missingVars.length === 0 ? (
                        <span style={{ color: "#3fb950" }}>Connected & Active</span>
                      ) : (
                        <span>
                          <strong style={{ color: "#8b949e" }}>Fallback:</strong> {cap.fallbackStrategy || "Disabled"}
                        </span>
                      )}
                    </td>
                    <td style={{ padding: "10px 12px" }}>
                      <code style={{ fontSize: "11px", color: "#58a6ff" }}>{cap.guideLink}</code>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

