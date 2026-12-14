import { useState, useEffect } from "react";
import { getAccessToken, signInWithGitHub, type User } from "./lib/supabase";
import { triggerGoogleGisSignIn } from "./lib/google-gis";
import { getAppUrls } from "@kuracode/config/urls";

interface DeviceApproveProps {
  user: User | null;
  authReady: boolean;
  onNavigateHome: () => void;
}

export function DeviceApprove({ user, authReady, onNavigateHome }: DeviceApproveProps) {
  const [userCode, setUserCode] = useState<string>("");
  const [clientName, setClientName] = useState<string>("KuraCode Extension");
  const [sessionStatus, setSessionStatus] = useState<"loading" | "valid" | "expired" | "not_found" | "approved" | "denied" | "unreachable">("loading");
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code") || "";
    setUserCode(code.trim().toUpperCase());

    if (!code) {
      setSessionStatus("not_found");
      return;
    }

    // Inspect session from API
    const apiUrl = getAppUrls().apiBaseUrl;
    fetch(`${apiUrl}/api/auth/device/session?code=${encodeURIComponent(code.trim().toUpperCase())}`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (data.valid) {
          setSessionStatus("valid");
          if (data.clientName) setClientName(data.clientName);
        } else if (data.expired) {
          setSessionStatus("expired");
        } else {
          setSessionStatus("not_found");
        }
      })
      .catch(() => setSessionStatus("unreachable"));
  }, []);

  // The server takes the approving identity from this verified token, never from the request body.
  const decide = async (approve: boolean) => {
    setActionLoading(true);
    setErrorMessage(null);
    try {
      const token = await getAccessToken();
      if (!token) {
        setErrorMessage("Your session expired. Sign in again to approve this device.");
        return;
      }
      const res = await fetch(`${getAppUrls().apiBaseUrl}/api/auth/device/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ userCode, approve }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setSessionStatus(approve ? "approved" : "denied");
      } else {
        setErrorMessage(data.error || "Could not complete the request. Try again.");
      }
    } catch (err: any) {
      const isNet = /NetworkError|fetch/i.test(err?.message || "");
      setErrorMessage(isNet ? "Can't reach KuraCode servers. Check your connection or content blocker, then try again." : err?.message || "Request failed.");
    } finally {
      setActionLoading(false);
    }
  };
  const handleApprove = () => decide(true);
  const handleDeny = () => decide(false);

  return (
    <div style={{ maxWidth: 540, margin: "48px auto", padding: "0 20px" }}>
      <div
        style={{
          background: "var(--bg-secondary, #12161c)",
          border: "1px solid var(--border-subtle, #1e2632)",
          borderRadius: 12,
          padding: 32,
          boxShadow: "0 8px 32px rgba(0,0,0,0.4)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 24 }}>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 8,
              background: "var(--brand-primary, #0ea5e9)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontWeight: 700,
              color: "#fff",
            }}
          >
            K
          </div>
          <div>
            <h1 style={{ fontSize: 18, margin: 0, fontWeight: 600, color: "var(--text-primary, #f1f5f9)" }}>
              KuraCode Device Approval
            </h1>
            <p style={{ margin: "2px 0 0", fontSize: 12, color: "var(--text-secondary, #94a3b8)" }}>
              Secure authorization grant
            </p>
          </div>
        </div>

        {sessionStatus === "loading" && (
          <div style={{ textAlign: "center", padding: "24px 0", color: "var(--text-secondary, #94a3b8)" }}>
            Checking verification code...
          </div>
        )}

        {sessionStatus === "expired" && (
          <div style={{ textAlign: "center", padding: "16px 0" }}>
            <div style={{ color: "#ef4444", fontWeight: 600, marginBottom: 8 }}>Authorization Code Expired</div>
            <p style={{ fontSize: 13, color: "var(--text-secondary, #94a3b8)", lineHeight: 1.5 }}>
              This 8-character device code has expired. Please return to your extension and click "Sign in" to generate a fresh code.
            </p>
            <button
              onClick={onNavigateHome}
              style={{
                marginTop: 16,
                padding: "8px 16px",
                background: "var(--bg-tertiary, #1e293b)",
                color: "#fff",
                border: "none",
                borderRadius: 6,
                cursor: "pointer",
              }}
            >
              Go to Web App
            </button>
          </div>
        )}

        {sessionStatus === "unreachable" && (
          <div role="alert" style={{ textAlign: "center", padding: "16px 0" }}>
            <div style={{ color: "#f59e0b", fontWeight: 600, marginBottom: 8 }}>Can&apos;t reach KuraCode</div>
            <p style={{ fontSize: 13, color: "var(--kura-text-secondary, #8b949e)", lineHeight: 1.5 }}>
              We couldn&apos;t check this code. Check your connection or content blocker, then reload this page.
            </p>
            <button
              onClick={() => window.location.reload()}
              style={{ marginTop: 16, padding: "8px 16px", background: "var(--kura-bg-subtle, #21262d)", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer" }}
            >
              Try again
            </button>
          </div>
        )}

        {sessionStatus === "not_found" && (
          <div style={{ textAlign: "center", padding: "16px 0" }}>
            <div style={{ color: "#ef4444", fontWeight: 600, marginBottom: 8 }}>Invalid Code</div>
            <p style={{ fontSize: 13, color: "var(--text-secondary, #94a3b8)", lineHeight: 1.5 }}>
              No active device authorization was found for this code. Please check that you clicked the sign-in link from your extension.
            </p>
            <button
              onClick={onNavigateHome}
              style={{
                marginTop: 16,
                padding: "8px 16px",
                background: "var(--bg-tertiary, #1e293b)",
                color: "#fff",
                border: "none",
                borderRadius: 6,
                cursor: "pointer",
              }}
            >
              Go to Web App
            </button>
          </div>
        )}

        {sessionStatus === "approved" && (
          <div style={{ textAlign: "center", padding: "24px 0" }}>
            <div style={{ fontSize: 32, marginBottom: 12 }}>✓</div>
            <div style={{ color: "#10b981", fontSize: 18, fontWeight: 600, marginBottom: 8 }}>
              Device Approved Successfully!
            </div>
            <p style={{ fontSize: 14, color: "var(--text-secondary, #94a3b8)", lineHeight: 1.5 }}>
              Your {clientName} extension is now securely connected to your KuraCode account.
            </p>
            <p style={{ fontSize: 13, color: "var(--text-muted, #64748b)", marginTop: 12 }}>
              You may close this browser tab and return to KuraCode.
            </p>
          </div>
        )}

        {sessionStatus === "denied" && (
          <div style={{ textAlign: "center", padding: "24px 0" }}>
            <div style={{ color: "#f59e0b", fontSize: 18, fontWeight: 600, marginBottom: 8 }}>
              Authorization Request Denied
            </div>
            <p style={{ fontSize: 14, color: "var(--text-secondary, #94a3b8)", lineHeight: 1.5 }}>
              The device authorization request was denied. The extension remains in local-only mode.
            </p>
            <button
              onClick={onNavigateHome}
              style={{
                marginTop: 16,
                padding: "8px 16px",
                background: "var(--bg-tertiary, #1e293b)",
                color: "#fff",
                border: "none",
                borderRadius: 6,
                cursor: "pointer",
              }}
            >
              Go to Web App
            </button>
          </div>
        )}

        {sessionStatus === "valid" && (
          <div>
            <p style={{ fontSize: 14, color: "var(--text-secondary, #94a3b8)", margin: "0 0 16px" }}>
              A browser extension is requesting access to your KuraCode account:
            </p>

            <div
              style={{
                background: "var(--bg-tertiary, #090d12)",
                padding: 16,
                borderRadius: 8,
                textAlign: "center",
                marginBottom: 20,
              }}
            >
              <div style={{ fontSize: 12, color: "var(--text-secondary, #94a3b8)", marginBottom: 6 }}>
                DEVICE CONFIRMATION CODE
              </div>
              <div
                style={{
                  fontSize: 26,
                  fontFamily: "monospace",
                  letterSpacing: "0.15em",
                  fontWeight: 700,
                  color: "var(--brand-primary, #38bdf8)",
                }}
              >
                {userCode}
              </div>
              <div style={{ fontSize: 11, color: "var(--text-muted, #64748b)", marginTop: 6 }}>
                App: {clientName}
              </div>
            </div>

            {!authReady ? (
              <p role="status" style={{ textAlign: "center", fontSize: 13, color: "var(--kura-text-secondary, #8b949e)" }}>Checking your sign-in…</p>
            ) : !user ? (
              <div style={{ textAlign: "center" }}>
                <p style={{ fontSize: 13, color: "var(--text-secondary, #94a3b8)", marginBottom: 16 }}>
                  Sign in to your KuraCode account to approve this device:
                </p>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <button
                    onClick={() => triggerGoogleGisSignIn()}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 8,
                      padding: "10px 16px",
                      background: "#fff",
                      color: "#1f2937",
                      fontWeight: 500,
                      borderRadius: 6,
                      border: "none",
                      cursor: "pointer",
                    }}
                  >
                    Continue with Google
                  </button>
                  <button
                    onClick={() => signInWithGitHub()}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 8,
                      padding: "10px 16px",
                      background: "#24292f",
                      color: "#fff",
                      fontWeight: 500,
                      borderRadius: 6,
                      border: "1px solid #4b5563",
                      cursor: "pointer",
                    }}
                  >
                    Continue with GitHub
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <div
                  style={{
                    background: "rgba(14, 165, 233, 0.08)",
                    border: "1px solid rgba(14, 165, 233, 0.2)",
                    borderRadius: 8,
                    padding: "10px 14px",
                    marginBottom: 20,
                    fontSize: 13,
                    color: "var(--text-primary, #f1f5f9)",
                  }}
                >
                  Signed in as <strong>{user.email}</strong>
                </div>

                {errorMessage && (
                  <div style={{ color: "#ef4444", fontSize: 13, marginBottom: 12 }}>
                    {errorMessage}
                  </div>
                )}

                <div style={{ display: "flex", gap: 12 }}>
                  <button
                    onClick={handleApprove}
                    disabled={actionLoading}
                    style={{
                      flex: 1,
                      padding: "10px 16px",
                      background: "var(--brand-primary, #0ea5e9)",
                      color: "#fff",
                      fontWeight: 600,
                      border: "none",
                      borderRadius: 6,
                      cursor: actionLoading ? "default" : "pointer",
                      opacity: actionLoading ? 0.7 : 1,
                    }}
                  >
                    {actionLoading ? "Approving..." : "Approve Device"}
                  </button>
                  <button
                    onClick={handleDeny}
                    disabled={actionLoading}
                    style={{
                      padding: "10px 16px",
                      background: "transparent",
                      color: "var(--text-secondary, #94a3b8)",
                      border: "1px solid var(--border-subtle, #334155)",
                      borderRadius: 6,
                      cursor: "pointer",
                    }}
                  >
                    Deny
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

