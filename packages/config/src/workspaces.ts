/**
 * The default workspace every account is given.
 *
 * `PERSONAL_WORKSPACE_NAME` is a *display* default only. A workspace's personal
 * status is an identity fact, carried by its `isPersonal` flag and its
 * server-assigned id - never inferred from this string.
 *
 * Several call sites used to do `isPersonal || name === "Personal Space"`, which
 * made the deletion guard answer to a name the user controls: a workspace a user
 * named "Personal Space" became permanently undeletable, and a renamed personal
 * workspace could lose its protection. The name is user data and it syncs
 * between devices, so it cannot carry authority.
 */
export const PERSONAL_WORKSPACE_NAME = "Personal Space";

/** True only for a workspace the server marked personal. */
export function isPersonalWorkspace(ws: { isPersonal?: boolean | null }): boolean {
  return ws.isPersonal === true;
}
