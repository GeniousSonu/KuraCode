/**
 * Message protocol between the extension surfaces (content script, service
 * worker, popup, side panel). Keep message kinds here so both sides agree.
 */

export const MSG_CAPTURE_SELECTION = 'kuracode:capture-selection';
export const MSG_GET_PAGE_DIAGNOSTIC = 'kuracode:get-page-diagnostic';
export const MSG_TOGGLE_SITE_INLINE = 'kuracode:toggle-site-inline';
export const MSG_INLINE_SETTINGS_CHANGED = 'kuracode:inline-settings-changed';
export const MSG_GET_SITE_STATUS = 'kuracode:get-site-status';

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

export type ExtensionMessage =
  | CaptureSelectionMessage
  | GetPageDiagnosticMessage
  | ToggleSiteInlineMessage
  | InlineSettingsChangedMessage
  | GetSiteStatusMessage;
