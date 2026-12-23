import { describe, it, expect } from "vitest";
import { WorkspaceManager } from "../src/shared/workspaces";

/**
 * A workspace's personal status is an identity fact, decided by the server when
 * the account is created. It must never be inferred from the display name: a
 * user is free to call a workspace anything, and the name is user data that
 * also travels between devices.
 *
 * Deriving `isPersonal` from the name makes the deletion guard answer to a
 * string the user controls.
 */
describe("the workspace display name is not an identity", () => {
  const owner = { id: "user-1", email: "owner@example.com", name: "Owner" };

  it("a workspace a user names 'Personal Space' is still an ordinary workspace", () => {
    const mgr = new WorkspaceManager();
    const ws = mgr.createWorkspace("Personal Space", owner);

    expect(
      ws.isPersonal,
      "naming a workspace 'Personal Space' must not grant it personal status",
    ).toBe(false);
  });

  it("and its owner can delete it", () => {
    const mgr = new WorkspaceManager();
    const ws = mgr.createWorkspace("Personal Space", owner);

    expect(() => mgr.deleteWorkspace(ws.id, owner.id)).not.toThrow();
    expect(mgr.getWorkspace(ws.id)?.deletedAt).toBeTruthy();
  });

  it("the real personal workspace is still protected", () => {
    const mgr = new WorkspaceManager();
    const personal = mgr.createWorkspace("Anything At All", owner, undefined, true);

    expect(personal.isPersonal).toBe(true);
    expect(() => mgr.deleteWorkspace(personal.id, owner.id)).toThrow(/cannot be deleted/i);
  });

  it("renaming the personal workspace does not remove its protection", () => {
    const mgr = new WorkspaceManager();
    const personal = mgr.createWorkspace("Personal Space", owner, undefined, true);
    personal.name = "My Stuff";

    expect(() => mgr.deleteWorkspace(personal.id, owner.id)).toThrow(/cannot be deleted/i);
  });
});
