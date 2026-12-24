# Using KuraCode

KuraCode keeps the code you will need again. It has two parts that share one library design: a browser extension that saves code from any page, and a [web app](https://kuracode.wefik.world/app) in the browser. Both work on their own, offline, without an account.

## Start

1. [Get the extension](/download) for Chrome, Edge, Brave, Opera, Arc or Firefox, or open the web app and install it from your browser's address bar.
2. Open a page with code on it. Point at a code block and press **Save**.
3. Open KuraCode from the toolbar. Your snippet is there, with a title, its language and a link back to the page.

## Save code

- **The Save button** appears when you point at a code block. It never covers a page's own copy button.
- **The shortcut** saves whatever you selected: `Ctrl+Shift+S`, or `⌘⇧S` on a Mac.
- **The right-click menu** has *Save selection to KuraCode*.
- **New** in the library takes anything you type or paste. The language and the title fill themselves in, and you can change both.

KuraCode cleans what it saves from pages. Line numbers and shell prompts such as `$` go; indentation stays exactly as it was. It also notes the site, the page's address and title, and the heading the code was under. The link in a snippet takes you back to that spot on the page.

If you already have the same code in the same workspace, KuraCode doesn't save it twice. You can change that in Settings.

To hide the button on one site, open the popup there, go to Settings and switch off *Save button on this site*. The extension's own settings page lists every site you turned off, and can leave page addresses out of new snippets.

## Find it again

Type in the search box. Every word has to match somewhere: title, code, tags, note or source. You can narrow it down:

| Type | To see |
| :--- | :--- |
| `debounce ui` | snippets with both words |
| `"exact words"` | that phrase |
| `tag:deploy` | one tag |
| `lang:sql` | one language |
| `from:github` | one site |

Pinned snippets stay at the top of every list. `Ctrl+K` (or `⌘K`) finds a snippet or a command from anywhere in the library.

From version 0.10 the extension has three shortcuts to your snippets:

- Press `Alt+Shift+K`, or `⌃⇧K` on a Mac, to open KuraCode.
- Type `kura`, a space and a few words in the browser's address bar.
- Right-click in any text field and choose *Insert a pinned snippet*.

## Organize

- **Tags** are the quickest way. A snippet can have several.
- **Workspaces** keep things apart, for example one per client. Your Personal Space is always there. A deleted workspace can be restored from the workspace menu.
- **Notes** remind you why you kept something.
- **Trash** holds deleted snippets for 30 days. Settings has 7 and 90 days too. Deleting forever can't be undone.

## Share

**A link that carries the code** is free and needs no account. The snippet is packed into the part of the link after `#`, which browsers never send to a server. It works for snippets up to about 8,000 characters once packed, and it never expires.

**A short link** is part of Pro. KuraCode stores a copy of the snippet, the link works for 1, 7 or 30 days or until you switch it off, and you can see how often it was opened. Editing the snippet later doesn't change what you shared.

**A picture** of the snippet, in the colors of your theme, is ready to copy or download in the same place. It is made on your device.

## Sync

Sign in with GitHub or Google and your library is live on every browser you sign in to. A change shows up on the others within a second or two. This is part of [Pro](/pricing), which is free during early access.

- **Offline** everything keeps working. Changes wait on the device and go up when you are back.
- **Two edits to the same snippet**: the newer one wins, and if the code differs the other one is kept next to it, marked *(my version)*.
- **Snippets that look like they hold a password or key are never uploaded.** They are marked *Kept on this device*. The check looks for well-known patterns, so treat it as a safety net and not as a guarantee.
- One snippet can be up to 256 KB. An account holds up to 10,000 snippets and 50 MB.

In the extension, *Sign in* opens the web app, where you approve a code that the extension shows you.

**Signing out** asks whether to keep a copy in that browser. Whatever was never uploaded stays there either way. *Account and sync* lists every browser where the extension is signed in, and you can sign out any of them from there.

## Work as a team

Teams are part of Pro. Create a workspace, open its menu and choose *Invite people*. An invite link works for 7 days and up to 25 people.

| Role | Can do |
| :--- | :--- |
| Owner | everything, including deleting the workspace |
| Admin | invite and remove people, change roles, rename |
| Editor | add and change snippets |
| Viewer | read and copy |

Everybody in a workspace sees the names and email addresses of the others. Moving a snippet into or out of a shared workspace makes a copy, so nobody loses theirs by surprise. When someone leaves, what they added stays with the team.

## Import and export

Drop files anywhere on the library, or use *Import*. It reads KuraCode exports, VS Code snippet files, Markdown with code blocks, and code files.

*Export* gives you JSON, which holds everything and can be imported again, or one Markdown document for reading. Exporting is always free, also after Pro ends.

## Keyboard

| Key | Does |
| :--- | :--- |
| `/` | search |
| `Ctrl+K` | find a snippet or command |
| `N` | new snippet |
| `↑` `↓` | move through the list |
| `Enter` | open |
| `C` | copy |
| `E` | edit the code |
| `S` | share |
| `P` | pin or unpin |
| `X` | select several |
| `Delete` | move to trash |
| `Esc` | clear the search, close what is open |
| `Ctrl+,` | settings |
| `Ctrl+Enter` | save while editing |
| `?` | show this list |

On a Mac, use `⌘` instead of `Ctrl`.

## Something is wrong

- **No Save button?** Reload pages that were open before you installed or updated the extension. Browsers don't let extensions run on their own pages and stores. Check that the site isn't switched off in Settings.
- **An empty library after an update?** The new version was loaded from another folder, so your browser treats it as a second extension. The old one still has your snippets, so don't remove it yet. [How to update](/download#update) says how to bring them over.
- **Your snippets were at app.genioussonu.me?** That was the web app's address before. Open it in the same browser and press *Take everything along*. If you were signed in, signing in here brings everything back as well.
- **The shortcut does nothing?** Another extension may use the same keys. You can change them in your browser's extension shortcut settings.
- **Not syncing?** Open *Account and sync*. It says what is going on and has a *Sync now* button.
- **Anything else:** see [Support](/support).
