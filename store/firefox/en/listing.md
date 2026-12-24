# Firefox Add-ons listing (English)

Description and permissions are the same as in [the Chrome listing](../../chrome/en/listing.md). Upload `kuracode-firefox-<version>.zip` and, as source code, `kuracode-source-<version>.zip`.

| Field | Value |
| :--- | :--- |
| Name | KuraCode — Snippet Capture & Collaboration (from the manifest) |
| Summary (250 characters at most) | Save code from any web page and find it again, with its source. Works offline, no account needed. |
| Add-on ID | `kuracode@sahinur.islam` |
| License | MIT |
| Categories | Web Development |
| Support | https://kuracode.wefik.world/support, info@wefik.in |
| Privacy policy | https://kuracode.wefik.world/privacy |

## Notes to the reviewer

```text
The source archive has build instructions in SOURCE_BUILD_INSTRUCTIONS.md. The code is bundled with esbuild and not obfuscated. No remote code is loaded.

Without an account the add-on sends nothing. Its manifest declares no required data collection. When a person presses "Sign in", it first asks for the optional data permissions (authentication info, personally identifying info, website content) through Firefox's own prompt, and does nothing if they are refused. After that, saved snippets sync with https://kuracode.wefik.world.

To test:
1. Open a page with code, for example MDN, point at a code block and press Save.
2. Open the add-on from the toolbar. The snippet is in the list.
3. Optional: "On this device", then Sign in. It opens https://kuracode.wefik.world, where a GitHub or Google account approves this browser.
```
