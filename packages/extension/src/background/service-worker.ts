/**
 * Service worker / background (AUTH-SESSION-SYNC-001)
 * 1. Background RFC 8628 Device Flow polling: persists across popup close and worker restart.
 * 2. Background Bidirectional Sync Engine: keeps snippets in sync with KuraCode Cloud.
 * 3. Context menus and keyboard shortcuts.
 */
import {
  MSG_CAPTURE_SELECTION,
  MSG_TOGGLE_SITE_INLINE,
  MSG_START_DEVICE_LOGIN,
  MSG_TRIGGER_SYNC,
  MSG_SIGN_OUT,
  type CaptureSelectionMessage,
} from '../shared/messages';
import {
  startDeviceCodeFlow,
  pollDeviceCodeStatus,
  getPendingLogin,
  savePendingLogin,
  clearPendingLogin,
  getAuthSession,
  saveAuthSession,
  clearAuthSession,
  type DeviceLoginInit,
} from '../shared/auth';
import { executeBidirectionalSync, saveSyncStatus } from '../shared/sync-client';

const MENU_ID = 'kuracode-capture-selection';
const MENU_TOGGLE_SITE = 'kuracode-toggle-site';
const STORAGE_KEY_VERSION = 'kuracode.last_seen_version';
const STORAGE_KEY_UPDATE_SEEN = 'kuracode.update_badge_dismissed';

let activePollingTimer: any = null;
let syncDebounceTimer: any = null;

async function sendCaptureToActiveTab(): Promise<void> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;
  try {
    const message: CaptureSelectionMessage = { kind: MSG_CAPTURE_SELECTION };
    await chrome.tabs.sendMessage(tab.id, message);
  } catch {
    // No content script on this page (e.g. chrome:// pages). Silently ignore.
  }
}

/**
 * Starts background polling for a device authorization session.
 * Polling lives in the background worker, so closing the popup will NOT cancel login.
 */
function startBackgroundPolling(login: DeviceLoginInit): void {
  if (activePollingTimer) {
    clearInterval(activePollingTimer);
    activePollingTimer = null;
  }

  const pollStartTime = Date.now();
  const maxDuration = (login.expiresIn || 600) * 1000;

  activePollingTimer = setInterval(async () => {
    // 1. Check expiration
    if (Date.now() - pollStartTime > maxDuration) {
      clearInterval(activePollingTimer);
      activePollingTimer = null;
      await clearPendingLogin();
      return;
    }

    try {
      const res = await pollDeviceCodeStatus(login.deviceSessionId, login.codeVerifier);
      if (res.status === 'success' && res.session) {
        clearInterval(activePollingTimer);
        activePollingTimer = null;
        await saveAuthSession(res.session);
        await clearPendingLogin();
        // Immediately sync cloud snippets into extension storage
        await executeBidirectionalSync();
      } else if (res.status === 'denied' || res.status === 'expired') {
        clearInterval(activePollingTimer);
        activePollingTimer = null;
        await clearPendingLogin();
      }
    } catch {
      // Continue polling on transient network error
    }
  }, Math.max((login.interval || 3) * 1000, 2000));
}

/**
 * Resumes polling if a login was in progress before worker suspended.
 */
async function resumePendingLoginIfAny(): Promise<void> {
  const pending = await getPendingLogin();
  if (pending && pending.deviceSessionId && pending.codeVerifier) {
    startBackgroundPolling(pending);
  }
}

// Top-level worker initialization
resumePendingLoginIfAny().catch(() => {});

// Background sync on startup if signed in
(async () => {
  const session = await getAuthSession();
  if (session?.accessToken) {
    await executeBidirectionalSync().catch(() => {});
  }
})();

// Periodic sync alarm (MV3 best practice: survives service worker suspension)
try {
  if (typeof chrome !== 'undefined' && chrome.alarms) {
    chrome.alarms.create('kuracode_periodic_sync', { periodInMinutes: 1 });
    chrome.alarms.onAlarm.addListener(async (alarm) => {
      if (alarm.name === 'kuracode_periodic_sync') {
        const session = await getAuthSession();
        if (session?.accessToken) {
          await executeBidirectionalSync().catch(() => {});
        }
      }
    });
  }
} catch {
  // fallback below
}

// Periodic sync every 60 seconds while worker is active
setInterval(async () => {
  const session = await getAuthSession();
  if (session?.accessToken) {
    await executeBidirectionalSync().catch(() => {});
  }
}, 60_000);

// Storage listener: push to cloud when local snippets or workspaces are created/updated
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local') return;

  if (changes['kuracode.snippets.v1'] || changes['kuracode.workspaces.v1']) {
    if (syncDebounceTimer) clearTimeout(syncDebounceTimer);
    syncDebounceTimer = setTimeout(async () => {
      const session = await getAuthSession();
      if (session?.accessToken) {
        await executeBidirectionalSync().catch(() => {});
      }
    }, 1200);
  }
});

// Extension message listener
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message !== 'object') return false;

  if (message.kind === MSG_START_DEVICE_LOGIN) {
    (async () => {
      try {
        const login = await startDeviceCodeFlow(message.clientName);
        await savePendingLogin(login);
        startBackgroundPolling(login);

        if (chrome.tabs?.create) {
          chrome.tabs.create({ url: login.verificationUrl });
        }
        sendResponse({ ok: true, login });
      } catch (err: any) {
        sendResponse({
          ok: false,
          error: err?.message || String(err),
          diagnostics: err?.diagnostics,
          isConnErr: err?.name === 'AuthConnectivityError' || err?.message?.includes('fetch') || err?.message?.includes('NetworkError'),
        });
      }
    })();
    return true; // Keep sendResponse open for async
  }

  if (message.kind === MSG_TRIGGER_SYNC) {
    (async () => {
      try {
        const res = await executeBidirectionalSync();
        sendResponse(res);
      } catch (err: any) {
        sendResponse({ success: false, error: err.message });
      }
    })();
    return true;
  }

  if (message.kind === MSG_SIGN_OUT) {
    (async () => {
      if (activePollingTimer) {
        clearInterval(activePollingTimer);
        activePollingTimer = null;
      }
      await clearAuthSession();
      await clearPendingLogin();
      await saveSyncStatus({
        state: 'local_only',
        lastSyncedAt: null,
        syncedSnippetCount: 0,
        errorMessage: null,
      });
      sendResponse({ ok: true });
    })();
    return true;
  }

  return false;
});

// Installation & Updates
chrome.runtime.onInstalled.addListener(async (details) => {
  try {
    chrome.contextMenus.create({
      id: MENU_ID,
      title: 'Save selection to KuraCode',
      contexts: ['selection'],
    });
    chrome.contextMenus.create({
      id: MENU_TOGGLE_SITE,
      title: 'Toggle KuraCode on this site',
      contexts: ['page', 'action'],
    });
  } catch {
    // Menu may already exist
  }

  const currentVersion = chrome.runtime.getManifest().version;

  if (details.reason === 'install') {
    await chrome.storage.local.set({
      [STORAGE_KEY_VERSION]: currentVersion,
      [STORAGE_KEY_UPDATE_SEEN]: true,
    });
    const welcomeUrl = chrome.runtime.getURL('popup.html');
    void chrome.tabs.create({ url: welcomeUrl });
  } else if (details.reason === 'update') {
    const previousVersion = details.previousVersion || 'unknown';
    if (previousVersion !== currentVersion) {
      await chrome.storage.local.set({
        [STORAGE_KEY_VERSION]: currentVersion,
        [STORAGE_KEY_UPDATE_SEEN]: false,
      });
      if (chrome.action?.setBadgeText) {
        chrome.action.setBadgeText({ text: 'NEW' });
        chrome.action.setBadgeBackgroundColor({ color: '#00b96c' });
      }
    }
  }
});

chrome.contextMenus.onClicked.addListener((info) => {
  if (info.menuItemId === MENU_ID) void sendCaptureToActiveTab();
  if (info.menuItemId === MENU_TOGGLE_SITE) {
    void (async () => {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab?.id && tab.url) {
        try {
          const hostname = new URL(tab.url).hostname;
          await chrome.tabs.sendMessage(tab.id, {
            kind: MSG_TOGGLE_SITE_INLINE,
            hostname,
          });
        } catch {
          // ignore
        }
      }
    })();
  }
});

chrome.commands.onCommand.addListener((command) => {
  if (command === 'capture-selection') void sendCaptureToActiveTab();
});
