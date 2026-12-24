import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { auth, beginSignIn, collectSignIn, pendingSignIn } from "../src/shared/session";
import { fakeChrome } from "./fake-chrome";

const HOUR = 3_600_000;
const SESSION = "kuracode.auth_session.v1";
const session = (over = {}) => ({ accessToken: "old", refreshToken: "kura_rt_1", expiresAt: Date.now() - 1, deviceId: "d1", user: { id: "u1", name: "Ana", email: "ana@example.com" }, ...over });
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

let store: Record<string, any>;
let api: ReturnType<typeof vi.fn>;
beforeEach(() => {
  const fake = fakeChrome();
  store = fake.data;
  api = vi.fn();
  vi.stubGlobal("chrome", fake.chrome);
  vi.stubGlobal("fetch", api);
});
afterEach(() => vi.unstubAllGlobals());

describe("the session", () => {
  it("is renewed once, however many pages ask at the same moment", async () => {
    store[SESSION] = session();
    api.mockImplementation(async () => json(200, { accessToken: "new", refreshToken: "kura_rt_2", expiresAt: Date.now() + HOUR }));
    expect(await Promise.all([auth.token(false), auth.token(false), auth.token(true)])).toEqual(["new", "new", "new"]);
    expect(api).toHaveBeenCalledOnce();
    expect(JSON.parse(api.mock.calls[0][1].body)).toEqual({ refreshToken: "kura_rt_1" });
    expect(store[SESSION]).toMatchObject({ accessToken: "new", refreshToken: "kura_rt_2", user: { id: "u1" } });
  });

  it("is used as it is while it lasts, and renewed when the server refuses it", async () => {
    store[SESSION] = session({ accessToken: "good", expiresAt: Date.now() + HOUR });
    expect(await auth.token(false)).toBe("good");
    expect(api).not.toHaveBeenCalled();
    api.mockImplementation(async () => json(200, { accessToken: "newer", refreshToken: "kura_rt_2", expiresAt: Date.now() + HOUR }));
    expect(await auth.token(true)).toBe("newer");
  });

  it("ends when the server says so, and only then", async () => {
    store[SESSION] = session();
    api.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(auth.token(false)).rejects.toThrow("Failed to fetch");
    api.mockResolvedValueOnce(json(503, { error: "Down" }));
    await expect(auth.token(false)).rejects.toMatchObject({ status: 503 });
    expect(await auth.user()).toMatchObject({ id: "u1" });
    api.mockResolvedValueOnce(json(401, { error: "Signed out", code: "refresh_failed" }));
    await expect(auth.token(false)).rejects.toMatchObject({ status: 401 });
    expect(await auth.user()).toBeNull();
  });

  it("belongs to whoever is signed in when an answer comes late", async () => {
    const late = () => { let answer!: (r: Response) => void; api.mockImplementationOnce(() => new Promise<Response>((r) => (answer = r))); return (r: Response) => answer(r); };
    // Ana signs out while her token is being renewed: that doesn't sign her in again.
    store[SESSION] = session();
    let answer = late();
    let token = auth.token(false);
    await vi.waitFor(() => expect(api).toHaveBeenCalledTimes(1));
    api.mockResolvedValueOnce(json(200, {}));
    await auth.signOut();
    answer(json(200, { accessToken: "new", refreshToken: "kura_rt_2", expiresAt: Date.now() + HOUR }));
    await token;
    expect(await auth.user()).toBeNull();
    // Ben signs in while the server refuses Ana's: he stays signed in.
    store[SESSION] = session();
    answer = late();
    token = auth.token(false);
    await vi.waitFor(() => expect(api).toHaveBeenCalledTimes(3));
    store[SESSION] = session({ refreshToken: "kura_rt_9", user: { id: "u2", name: "Ben", email: "ben@example.com" } });
    answer(json(401, { error: "Signed out" }));
    await expect(token).rejects.toMatchObject({ status: 401 });
    expect(await auth.user()).toMatchObject({ id: "u2" });
  });

  it("ends offline too when the person signs out", async () => {
    store[SESSION] = session();
    api.mockRejectedValue(new TypeError("Failed to fetch"));
    await auth.signOut();
    expect(store).toEqual({});
  });

  it("reports a different person, not every renewed token", async () => {
    const heard = vi.fn();
    auth.onChange(heard);
    await chrome.storage.local.set({ [SESSION]: session() });
    await chrome.storage.local.set({ [SESSION]: session({ accessToken: "renewed" }) });
    expect(heard).toHaveBeenCalledTimes(1);
    await chrome.storage.local.remove(SESSION);
    expect(heard).toHaveBeenCalledTimes(2);
  });

  it("isn't made up from broken data", async () => {
    for (const broken of [undefined, null, "x", {}, { accessToken: "a" }, { user: { id: "u1" } }, { accessToken: "", user: { id: "u1" } }]) {
      store[SESSION] = broken;
      expect(await auth.user()).toBeNull();
      await expect(auth.token(false)).rejects.toMatchObject({ status: 401 });
    }
  });
});

describe("signing in with a code", () => {
  const started = { deviceSessionId: "s1", userCode: "ABCD-2345", expiresIn: 600, interval: 3 };

  it("proves with the verifier that it is the one who asked", async () => {
    api.mockResolvedValueOnce(json(200, started));
    const pending = await beginSignIn();
    expect(pending.verificationUrl).toMatch(/\/device\?code=ABCD-2345$/);
    const { codeChallenge } = JSON.parse(api.mock.calls[0][1].body);
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(pending.codeVerifier)));
    expect(codeChallenge).toBe(Buffer.from(digest).toString("base64url"));

    api.mockResolvedValueOnce(json(202, { status: "pending" }));
    expect(await collectSignIn()).toBe("waiting");
    api.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    expect(await collectSignIn()).toBe("waiting");
    api.mockResolvedValueOnce(json(200, { status: "success", session: session({ expiresAt: Date.now() + HOUR }) }));
    expect(await collectSignIn()).toBe("done");
    expect(await auth.user()).toMatchObject({ email: "ana@example.com" });
    expect(await pendingSignIn()).toBeNull();
  });

  it("stops when it was denied or the code ran out", async () => {
    api.mockResolvedValueOnce(json(200, started));
    await beginSignIn();
    api.mockResolvedValueOnce(json(400, { status: "denied", error: "access_denied" }));
    expect(await collectSignIn()).toBe("over");
    expect(await pendingSignIn()).toBeNull();
    api.mockResolvedValueOnce(json(200, { ...started, expiresIn: -1 }));
    await beginSignIn();
    expect(await collectSignIn()).toBe("over");
    expect(await auth.user()).toBeNull();
  });
});
