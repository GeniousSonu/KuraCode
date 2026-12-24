# Permissions

What the browser extension asks for, and what it does with it. All of its code is in the package; it loads nothing from elsewhere.

| Permission | Why |
| :--- | :--- |
| Read and change data on all websites | To put the Save button on code blocks and to read the code you save, on whatever site you find it. It looks for code blocks and does nothing else with the page. |
| `activeTab` | To save the selection from the tab you are looking at. |
| `storage`, `unlimitedStorage` | To keep your library in the browser, without a size limit. |
| `contextMenus` | For *Save selection to KuraCode* and *Insert a pinned snippet* in the right-click menu. |
| `clipboardWrite` | So that *Copy* works. |
| `alarms` | To sync every few minutes while you are signed in. Without an account it has nothing to do. |
| `sidePanel` (Chrome and Edge) | To show your library beside the page. |

Firefox asks one more question when you sign in: whether KuraCode may upload your snippets, your name and your email address. Without a sign-in nothing is uploaded, so it doesn't ask before.

## What it doesn't do

- It doesn't record which pages you visit.
- It doesn't watch your clipboard. It reads it once, when you press *Paste*.
- It doesn't send anything anywhere unless you sign in. What happens then is described under [Privacy](/privacy).

## If you want less

- Turn the button off for one site, or everywhere, in the extension's settings. The shortcut keeps working.
- Your browser can limit an extension to certain sites or to when you click it: right-click the KuraCode icon, then *This can read and change site data*.
