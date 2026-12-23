/**
 * Preferences set on the Options page. The library (code views) and the
 * content script (new captures) read them from here; nothing else stores copies.
 */
import type { SnippetContext } from './types';

export interface KuraSettings {
  wrapLines: boolean;
  tabSize: number;
  lineNumbers: boolean;
  /** New captures keep the site name but not the page URL or title. */
  omitSourcePage: boolean;
}

export const SETTINGS_KEY = 'kuracode.settings.v1';

export const DEFAULT_SETTINGS: KuraSettings = {
  wrapLines: true,
  tabSize: 2,
  lineNumbers: false,
  omitSourcePage: false,
};

export async function getSettings(): Promise<KuraSettings> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return DEFAULT_SETTINGS;
  const data = (await chrome.storage.local.get(SETTINGS_KEY)) as Record<string, unknown>;
  return { ...DEFAULT_SETTINGS, ...(data[SETTINGS_KEY] as Partial<KuraSettings> | undefined) };
}

export async function saveSettings(patch: Partial<KuraSettings>): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
  await chrome.storage.local.set({ [SETTINGS_KEY]: { ...(await getSettings()), ...patch } });
}

/** The context a new capture is stored with, after the user's privacy settings. */
export function applyCaptureSettings(context: SnippetContext, settings: KuraSettings): SnippetContext {
  return settings.omitSourcePage ? { ...context, sourceUrl: '', pageTitle: '' } : context;
}
