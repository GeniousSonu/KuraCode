/**
 * Inline Save Button Configuration & Known Host Registry.
 *
 * Provides safe defaults, user settings, known host rules, and content-free diagnostics.
 * Rule: Host controls ALWAYS win; never cover them or intercept their events.
 */

export type InlineButtonMode = 'off' | 'hover' | 'always';

export interface InlineSettings {
  mode: InlineButtonMode;
  disabledHosts: string[];
  /** New snippets keep the site's name but not the page's address or title. */
  omitSourcePage: boolean;
}

export const SETTINGS_KEY_INLINE = 'kuracode.inline_settings.v1';

export const DEFAULT_INLINE_SETTINGS: InlineSettings = {
  mode: 'hover',
  disabledHosts: [],
  omitSourcePage: false,
};

export interface KnownHostRule {
  domain: string;
  preferredSlot: 'toolbar' | 'bottom-right' | 'none';
  forbiddenSlots: ('top-right' | 'toolbar')[];
  description: string;
}

/**
 * Bundled, versioned list of known hosts with tuned safe placements.
 * Strictly data-only (no remote code, no executable script).
 */
export const KNOWN_HOST_RULES: Record<string, KnownHostRule> = {
  'claude.ai': {
    domain: 'claude.ai',
    preferredSlot: 'toolbar',
    forbiddenSlots: ['top-right'],
    description: 'Claude chat code blocks (native copy in header)',
  },
  'chatgpt.com': {
    domain: 'chatgpt.com',
    preferredSlot: 'toolbar',
    forbiddenSlots: ['top-right'],
    description: 'ChatGPT code blocks (native copy in header toolbar)',
  },
  'chat.openai.com': {
    domain: 'chat.openai.com',
    preferredSlot: 'toolbar',
    forbiddenSlots: ['top-right'],
    description: 'ChatGPT legacy domain (native copy in header toolbar)',
  },
  'github.com': {
    domain: 'github.com',
    preferredSlot: 'toolbar',
    forbiddenSlots: ['top-right'],
    description: 'GitHub blob and README blocks',
  },
  'stackoverflow.com': {
    domain: 'stackoverflow.com',
    preferredSlot: 'bottom-right',
    forbiddenSlots: ['top-right'],
    description: 'Stack Overflow Q&A code blocks',
  },
  'developer.mozilla.org': {
    domain: 'developer.mozilla.org',
    preferredSlot: 'bottom-right',
    forbiddenSlots: ['top-right'],
    description: 'MDN Web Docs interactive examples',
  },
  'reddit.com': {
    domain: 'reddit.com',
    preferredSlot: 'bottom-right',
    forbiddenSlots: ['top-right'],
    description: 'Reddit markdown code blocks',
  },
  'dev.to': {
    domain: 'dev.to',
    preferredSlot: 'bottom-right',
    forbiddenSlots: ['top-right'],
    description: 'DEV Community articles',
  },
};

/**
 * Checks if inline injection is permitted for the given hostname.
 */
export function isInlineEnabledForHost(
  settings: InlineSettings,
  hostname: string,
): boolean {
  if (settings.mode === 'off') return false;
  const normalized = hostname.toLowerCase();
  return !settings.disabledHosts.some(
    (dh) => normalized === dh.toLowerCase() || normalized.endsWith(`.${dh.toLowerCase()}`),
  );
}

/**
 * Retrieves the current inline settings from chrome.storage.local or defaults.
 */
export async function getInlineSettings(): Promise<InlineSettings> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) {
    return DEFAULT_INLINE_SETTINGS;
  }
  try {
    const data = (await chrome.storage.local.get(SETTINGS_KEY_INLINE)) as Record<string, unknown>;
    const raw = data[SETTINGS_KEY_INLINE] as Partial<InlineSettings> | undefined;
    if (!raw) return DEFAULT_INLINE_SETTINGS;
    return {
      mode: raw.mode === 'off' || raw.mode === 'hover' || raw.mode === 'always' ? raw.mode : 'hover',
      disabledHosts: Array.isArray(raw.disabledHosts) ? raw.disabledHosts : [],
      omitSourcePage: raw.omitSourcePage === true,
    };
  } catch {
    return DEFAULT_INLINE_SETTINGS;
  }
}

/**
 * Persists inline settings to chrome.storage.local.
 */
export async function saveInlineSettings(settings: Partial<InlineSettings>): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
  await chrome.storage.local.set({ [SETTINGS_KEY_INLINE]: { ...(await getInlineSettings()), ...settings } });
}

/**
 * Toggles disabled state for a specific hostname.
 */
export async function toggleHostDisabled(hostname: string): Promise<boolean> {
  const settings = await getInlineSettings();
  const normalized = hostname.toLowerCase();
  const exists = settings.disabledHosts.some((h) => h.toLowerCase() === normalized);
  let nextHosts: string[];
  if (exists) {
    nextHosts = settings.disabledHosts.filter((h) => h.toLowerCase() !== normalized);
  } else {
    nextHosts = [...settings.disabledHosts, normalized];
  }
  await saveInlineSettings({ disabledHosts: nextHosts });
  return !exists; // returns true if now disabled
}
