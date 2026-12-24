# Chrome Web Store listing (English)

| Field | Value |
| :--- | :--- |
| Name | KuraCode — Snippet Capture & Collaboration (from the manifest) |
| Summary (132 characters at most) | Save code from any web page and find it again, with its source. Works offline, no account needed. |
| Category | Developer Tools |
| Language | English |
| Support | https://app.genioussonu.me/support, info@wefik.in |
| Privacy policy | https://app.genioussonu.me/privacy |

Once the product site is online, use its addresses: https://kuracode.wefik.world/support and /privacy.

## Description

```text
Save the code you will need again, and find it when you do.

Point at a code block on any page and press Save. KuraCode removes line numbers and shell prompts, keeps the indentation, recognizes the language, and remembers the page, its title and the heading the code was under.

SAVE
• A Save button on code blocks that stays clear of the page's own copy button
• Ctrl+Shift+S (Cmd+Shift+S on a Mac) or the right-click menu for anything you select
• The same code isn't saved twice

FIND AND USE
• Search in titles, code, tags, notes and sources
• Tags, pins and workspaces
• Copy with one click, or put a pinned snippet into any text field
• Go back to the exact spot on the page it came from
• The whole library works from the keyboard, in the popup, the side panel or a tab

FREE, ON YOUR DEVICE
Unlimited snippets, offline, without an account. Import from VS Code, Markdown and code files. Export everything at any time.

PRO, FREE DURING EARLY ACCESS
Sign in with GitHub or Google and your library is live on every browser you use. Share short links that expire, and work on snippets with your team.

PRIVATE
Nothing leaves your browser unless you sign in. Snippets that look like they hold a password or key are never uploaded. No analytics, no ads.
```

## Privacy practices

**Single purpose:** Save code from web pages and keep it in a searchable library.

| Permission | Justification |
| :--- | :--- |
| `<all_urls>` | Code can be on any website. The content script finds code blocks, shows a Save button on them and reads the code when it is pressed. |
| `activeTab` | Saves the selection from the current tab when the shortcut or the menu item is used. |
| `contextMenus` | "Save selection to KuraCode" and "Insert a pinned snippet". |
| `clipboardWrite` | Copies a snippet when the person presses Copy. |
| `storage`, `unlimitedStorage` | Keeps the library in the browser. |
| `alarms` | Syncs every five minutes while signed in. |
| `sidePanel` | Shows the library beside the page. |

**Remote code:** none.

**Data:** with an account, the saved snippets, name and email address are stored on KuraCode's server to sync them. Without one, nothing is sent. Not sold, not used for anything else.
