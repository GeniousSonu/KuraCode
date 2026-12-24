# What's new

The parts of each version that you will notice.

## 0.11

The web app runs this version already. The extension follows with its next release.

### New

- **One address for everything.** [kuracode.wefik.world](https://kuracode.wefik.world) has the web app, the
  guide, the downloads and shared links. Old links lead there by themselves.
- **Try it before you install it.** On the home page you can save from sample pages, search a small library,
  and watch a change travel between two browsers.
- **Cleaner code.** Line numbers also go from code with empty lines in it. Before, they were saved along.
- **Deleting your account is final.** It also removes your name and email address from the sign-in service and
  signs you out in every browser. In 0.10 a browser with changes still waiting could fill the account again. If
  you deleted yours with that version, sign in once more and delete it again.

### If you used app.genioussonu.me

- Open it once more in the browser that has your snippets and press *Take everything along*. Your browser
  hands them over directly. Nothing is uploaded, and the copy there stays.
- If you had installed the web app or bookmarked it, do that again at the new address.
- The extension keeps its own library, so there is nothing to do. Versions up to 0.10 go on working.
  [Update](/download#update) when it suits you.

## 0.10

December 24, 2026

If you have the extension already, put the new version into the same folder, so your snippets stay.
[How to update](/download#update)

### New

- **One library everywhere.** The web app, the popup and the side panel are rebuilt around one new
  interface: list and snippet side by side, full keyboard control, light and dark, down to phone size.
- **Live sync.** A change shows up on your other browsers within a second or two instead of after a
  minute. Offline work waits on the device and goes up later.
- **Teams.** Invite people into a workspace with a link, give them a role, and work on the same
  snippets live.
- **Links.** Share a snippet in a link that carries the code itself, free and without an account. With
  Pro, also as a short link that expires and can be switched off.
- **Pictures.** Turn a snippet into a clean picture for slides, chats and posts.
- **Two edits, nothing lost.** When the same code was changed in two places, the newer version wins and
  the other one is kept next to it.
- **The web app installs and opens offline**, and keeps your library in a real database instead of the
  few megabytes it had before.
- **From the extension**: insert a pinned snippet into any text field from the right-click menu, search
  from the address bar with `kura`, open the library in a tab or with a shortcut, and go back to the
  exact spot on the page a snippet came from.
- **Better guesses.** Languages are recognized far more often, and titles say what the code is
  (`debounce(fn, ms)`) instead of repeating its language.
- **Your account**: see where the extension is signed in, sign it out from afar, download everything, or
  erase the account yourself.
- **Import** from VS Code snippet files, Markdown and code files.

### Free and Pro

- Everything on your device is free and unlimited, without an account. Live sync, short links and teams
  are Pro, and Pro is free during early access. See [Free and Pro](/pricing).

### Changed

- Groups became tags.
- Signing out asks whether to keep your snippets in that browser. Whatever was never uploaded always stays.
- Sign-in with Google goes to Google's own page. Nothing from Google is loaded into KuraCode any more.

### Fixed

- "Continue with Google" could do nothing at all.
- Deleting a workspace came back after the next sync.
- Changes made in two tabs or windows at once could overwrite each other.
- An edit or a new snippet that was open when the popup closed was lost.
- An expired sign-in looked like being signed out. The library now stays, and sync resumes after signing
  in again.

## 0.9.1

December 15, 2026

- Signing in from the extension could fail with "Can't reach KuraCode servers" when the service had been quiet for a while. It now waits long enough.

## 0.9

December 14, 2026

- The Save button works on sites that build their pages from web components, such as MDN.
- Sync keeps tags, source and page titles, and permanent deletes stay deleted.
- The extension stays signed in. Before, sync could stop after an hour.
- Snippets that look like credentials never leave the device.
- Snippets can be edited and pinned in the web app.
- Several ways to get at other people's data through the sync service were closed.

## 0.8

November 21, 2026

- Synced libraries moved to a proper database, so nothing is lost when the service restarts.

## 0.7

November 15, 2026

- Workspaces stay strictly apart, in the extension and in the web app.
- New workspaces, names, tags, pins and moves sync both ways.

## 0.3

November 5 to 11, 2026

- The first versions: saving from pages, cleaning up line numbers and prompts, workspaces, Markdown export, and Firefox support.
