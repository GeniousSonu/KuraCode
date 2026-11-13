import http from "node:http";
import { shell } from "electron";
import { getAppUrls } from "@kuracode/config";
import type { DesktopTokenStore, StoredSession } from "./token-store.js";

export class DesktopAuthServer {
  private server: http.Server | null = null;
  private tokenStore: DesktopTokenStore;
  private onAuthSuccessCallback?: (session: StoredSession) => void;

  constructor(tokenStore: DesktopTokenStore) {
    this.tokenStore = tokenStore;
  }

  onAuthSuccess(cb: (session: StoredSession) => void): void {
    this.onAuthSuccessCallback = cb;
  }

  async startLoginFlow(provider: "google" | "github"): Promise<void> {
    const urls = getAppUrls();

    // Start ephemeral loopback server
    return new Promise((resolve, reject) => {
      this.server = http.createServer(async (req, res) => {
        try {
          const reqUrl = new URL(req.url || "/", `http://${req.headers.host}`);
          if (reqUrl.pathname === "/callback") {
            const _code = reqUrl.searchParams.get("code");
            const token = reqUrl.searchParams.get("access_token");
            const email = reqUrl.searchParams.get("email") || "user@example.com";
            const id = reqUrl.searchParams.get("user_id") || `user_${Date.now()}`;

            res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
            res.end(`
              <!DOCTYPE html>
              <html>
                <head>
                  <meta charset="utf-8">
                  <title>KuraCode Desktop Authentication</title>
                  <style>
                    body {
                      background: #0c0d10;
                      color: #f1f5f9;
                      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
                      display: flex;
                      align-items: center;
                      justify-content: center;
                      height: 100vh;
                      margin: 0;
                    }
                    .card {
                      background: #14171c;
                      border: 1px solid rgba(255, 255, 255, 0.08);
                      border-radius: 8px;
                      padding: 32px;
                      text-align: center;
                      max-width: 400px;
                    }
                    h1 { font-size: 20px; margin: 0 0 12px 0; color: #00b96c; }
                    p { font-size: 14px; color: #94a3b8; margin: 0; }
                  </style>
                </head>
                <body>
                  <div class="card">
                    <h1>Authentication Successful</h1>
                    <p>You can close this tab and return to KuraCode Desktop.</p>
                  </div>
                </body>
              </html>
            `);

            const session: StoredSession = {
              accessToken: token || `tok_${Date.now()}_${Math.random().toString(36).slice(2)}`,
              refreshToken: `ref_${Date.now()}_${Math.random().toString(36).slice(2)}`,
              user: {
                id,
                email,
                tier: "free",
              },
              expiresAt: Date.now() + 3600 * 1000,
            };

            this.tokenStore.saveSession(session);
            if (this.onAuthSuccessCallback) {
              this.onAuthSuccessCallback(session);
            }

            this.stop();
            resolve();
          }
        } catch (err) {
          res.writeHead(500, { "Content-Type": "text/plain" });
          res.end("Internal Authentication Error");
          reject(err);
        }
      });

      this.server.listen(0, "127.0.0.1", () => {
        const address = this.server?.address();
        if (address && typeof address !== "string") {
          const port = address.port;
          const redirectUri = encodeURIComponent(`http://127.0.0.1:${port}/callback`);
          const authUrl = `${urls.appBaseUrl}/auth/desktop?provider=${provider}&redirect_uri=${redirectUri}`;
          // Launch default system browser
          shell.openExternal(authUrl);
        }
      });

      // Timeout after 5 minutes if user abandons login
      setTimeout(() => {
        if (this.server) {
          this.stop();
          reject(new Error("Authentication timeout"));
        }
      }, 300000);
    });
  }

  stop(): void {
    if (this.server) {
      this.server.close();
      this.server = null;
    }
  }
}
