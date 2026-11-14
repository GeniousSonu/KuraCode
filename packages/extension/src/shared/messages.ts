/**
 * Message protocol between the extension surfaces (content script, service
 * worker, popup, side panel). Keep message kinds here so both sides agree.
 */

export const MSG_CAPTURE_SELECTION = 'kuracode:capture-selection';
export const MSG_GET_PAGE_DIAGNOSTIC = 'kuracode:get-page-diagnostic';
export const MSG_TOGGLE_SITE_INLINE = 'kuracode:toggle-site-inline';
export const MSG_INLINE_SETTINGS_CHANGED = 'kuracode:inline-settings-changed';
export const MSG_GET_SITE_STATUS = 'kuracode:get-site-status';
export const MSG_START_DEVICE_LOGIN = 'kuracode:start-device-login';
export const MSG_TRIGGER_SYNC = 'kuracode:trigger-sync';
export const MSG_SIGN_OUT = 'kuracode:sign-out';

export interface CaptureSelectionMessage {
  kind: typeof MSG_CAPTURE_SELECTION;
}

export interface GetPageDiagnosticMessage {
  kind: typeof MSG_GET_PAGE_DIAGNOSTIC;
}

export interface ToggleSiteInlineMessage {
  kind: typeof MSG_TOGGLE_SITE_INLINE;
  hostname?: string;
}

export interface InlineSettingsChangedMessage {
  kind: typeof MSG_INLINE_SETTINGS_CHANGED;
}

export interface GetSiteStatusMessage {
  kind: typeof MSG_GET_SITE_STATUS;
}

export interface StartDeviceLoginMessage {
  kind: typeof MSG_START_DEVICE_LOGIN;
  clientName?: string;
}

export interface TriggerSyncMessage {
  kind: typeof MSG_TRIGGER_SYNC;
}

export interface SignOutMessage {
  kind: typeof MSG_SIGN_OUT;
}

export type ExtensionMessage =
  | CaptureSelectionMessage
  | GetPageDiagnosticMessage
  | ToggleSiteInlineMessage
  | InlineSettingsChangedMessage
  | GetSiteStatusMessage
  | StartDeviceLoginMessage
  | TriggerSyncMessage
  | SignOutMessage;
