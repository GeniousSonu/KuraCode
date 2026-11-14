import { supabase, signInWithGoogle } from "./supabase";

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: any) => void;
          prompt: (listener?: (notification: any) => void) => void;
          renderButton: (parent: HTMLElement, options: any) => void;
          disableAutoSelect: () => void;
        };
      };
    };
  }
}

const env = typeof import.meta !== "undefined" && import.meta.env ? import.meta.env : ({} as Record<string, string | undefined>);
const GOOGLE_CLIENT_ID = env.VITE_PUBLIC_GOOGLE_CLIENT_ID || "606145653297-cuppiufpeh2h977h5csd3vbofdlqlgj7.apps.googleusercontent.com";
const IS_GIS_ENABLED = env.VITE_ENABLE_GOOGLE_GIS !== "false";

let gisScriptLoadingPromise: Promise<boolean> | null = null;
let currentRawNonce: string | null = null;

/**
 * Dynamically loads the official Google Identity Services script.
 * Only loaded on the sign-in / authentication view, zero tracking scripts attached.
 */
export async function loadGisScript(): Promise<boolean> {
  if (!IS_GIS_ENABLED || typeof window === "undefined") return false;
  if (window.google?.accounts?.id) return true;

  if (gisScriptLoadingPromise) {
    return gisScriptLoadingPromise;
  }

  gisScriptLoadingPromise = new Promise<boolean>((resolve) => {
    try {
      const existingScript = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
      if (existingScript) {
        existingScript.addEventListener("load", () => resolve(true), { once: true });
        existingScript.addEventListener("error", () => resolve(false), { once: true });
        return;
      }

      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.onload = () => resolve(true);
      script.onerror = () => {
        console.warn("[KuraCode Auth] Google Identity Services script failed to load (adblocker or network). Falling back to OAuth redirect.");
        resolve(false);
      };
      document.head.appendChild(script);

      // Safety timeout: if script is stalled by privacy blocker, resolve false after 3.5s
      setTimeout(() => resolve(Boolean(window.google?.accounts?.id)), 3500);
    } catch {
      resolve(false);
    }
  });

  return gisScriptLoadingPromise;
}

/**
 * Generates a cryptographically secure raw nonce and its SHA-256 hex digest for GIS.
 */
async function generateNonce(): Promise<{ raw: string; hashed: string }> {
  const raw = crypto.randomUUID();
  const utf8 = new TextEncoder().encode(raw);
  const digest = await crypto.subtle.digest("SHA-256", utf8);
  const hashed = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return { raw, hashed };
}

export interface GisSignInOptions {
  onSuccess?: () => void;
  onError?: (err: Error) => void;
  onFallback?: () => void;
}

/**
 * Initializes and triggers Google Identity Services Sign-In, or falls back to redirect.
 */
export async function triggerGoogleGisSignIn(options: GisSignInOptions = {}): Promise<void> {
  if (!supabase) {
    options.onError?.(new Error("Cloud authentication is not configured."));
    return;
  }

  const loaded = await loadGisScript();
  if (!loaded || !window.google?.accounts?.id) {
    // Graceful fallback to Supabase OAuth redirect flow
    console.info("[KuraCode Auth] Falling back to standard Supabase OAuth redirect flow.");
    options.onFallback?.();
    const { error } = await signInWithGoogle();
    if (error) options.onError?.(error);
    return;
  }

  try {
    const { raw, hashed } = await generateNonce();
    currentRawNonce = raw;

    window.google.accounts.id.initialize({
      client_id: GOOGLE_CLIENT_ID,
      nonce: hashed,
      auto_select: false,
      cancel_on_tap_outside: true,
      callback: async (response: { credential?: string }) => {
        if (!response.credential) {
          options.onError?.(new Error("No ID token returned by Google Identity Services."));
          return;
        }

        try {
          const { error } = await supabase!.auth.signInWithIdToken({
            provider: "google",
            token: response.credential,
            nonce: currentRawNonce || undefined,
          });

          if (error) {
            options.onError?.(error);
          } else {
            options.onSuccess?.();
          }
        } catch (err: any) {
          options.onError?.(err instanceof Error ? err : new Error(String(err)));
        }
      },
    });

    // Prompt user with Google Identity dialog
    window.google.accounts.id.prompt((notification: any) => {
      if (notification.isNotDisplayed() || notification.isSkippedMoment()) {
        const reason = notification.getNotDisplayedReason() || notification.getSkippedReason?.() || "suppressed";
        console.warn(`[KuraCode Auth] GIS prompt not displayed (${reason}). Triggering OAuth fallback.`);
        options.onFallback?.();
        signInWithGoogle().then(({ error }) => {
          if (error) options.onError?.(error);
        });
      }
    });
  } catch (err: any) {
    console.warn("[KuraCode Auth] Error in GIS initialization. Falling back to OAuth redirect:", err);
    options.onFallback?.();
    const { error } = await signInWithGoogle();
    if (error) options.onError?.(error);
  }
}

/**
 * Renders an official Google Sign-In button into a DOM container element.
 */
export async function renderGoogleGisButton(
  container: HTMLElement,
  options: GisSignInOptions = {}
): Promise<boolean> {
  if (!IS_GIS_ENABLED) return false;
  const loaded = await loadGisScript();
  if (!loaded || !window.google?.accounts?.id) return false;

  try {
    const { raw, hashed } = await generateNonce();
    currentRawNonce = raw;

    window.google.accounts.id.initialize({
      client_id: GOOGLE_CLIENT_ID,
      nonce: hashed,
      auto_select: false,
      callback: async (response: { credential?: string }) => {
        if (!response.credential) {
          options.onError?.(new Error("No credential returned by Google."));
          return;
        }
        try {
          const { error } = await supabase!.auth.signInWithIdToken({
            provider: "google",
            token: response.credential,
            nonce: currentRawNonce || undefined,
          });
          if (error) {
            options.onError?.(error);
          } else {
            options.onSuccess?.();
          }
        } catch (err: any) {
          options.onError?.(err instanceof Error ? err : new Error(String(err)));
        }
      },
    });

    window.google.accounts.id.renderButton(container, {
      type: "standard",
      theme: "outline",
      size: "large",
      text: "continue_with",
      shape: "rectangular",
      width: container.offsetWidth || 280,
    });
    return true;
  } catch (e) {
    console.warn("[KuraCode Auth] Failed to render GIS button:", e);
    return false;
  }
}
