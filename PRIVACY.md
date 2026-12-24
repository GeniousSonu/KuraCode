# Privacy

Last updated: December 24, 2026

KuraCode is made and run by Wefik (SK SAHINUR ISLAM, Kolkata, India). Write to [info@wefik.in](mailto:info@wefik.in) about anything on this page.

## The short version

- Without an account, nothing you save leaves your browser.
- With an account, your library is stored on our servers so your browsers can stay in sync. You can export or erase it yourself at any time.
- Snippets that look like they hold a password or key are never uploaded.
- There are no ads and no trackers, not in the extension, not in the web app and not on this site. Your data is never sold.

## On your device

The extension keeps your snippets, workspaces and settings in the browser's extension storage (`chrome.storage.local`). The web app keeps them in your browser's site storage (IndexedDB and local storage). Nobody but you can read them there.

The web app was at `app.genioussonu.me` before. If you kept a library there, that page offers to bring it along. Your browser then hands it over directly from the old address to the new one, including your sign-in. Nothing is uploaded, and the copy at the old address stays until you clear it.

For every snippet KuraCode stores the code, its title, language, tags and note, when you saved and changed it, and where it came from: the site, the page's address and title, and the nearest heading. The extension's settings can leave out the page's address and title.

KuraCode reads a page only to find code blocks and to save what you ask it to. It never records your browsing, and it reads your clipboard only when you press Paste.

## When you sign in

Signing in is optional. You sign in at GitHub or Google. They tell us your account's id, email address and name, never your password.

We then store:

- **Your library**: the snippets described above with your workspaces, including the trash.
- **Your account**: id, email address, name, and which plan you are on.
- **Browsers where the extension is signed in**: a name such as "Google Chrome", and when each was last used. Entries that haven't been used for 60 days are removed.

Some things only exist if you use them:

- **Short links**: a copy of the snippet as it was when you shared it, when the link ends, and how often it was opened. We don't record who opened it. Anyone who has the link can read the snippet.
- **Team workspaces**: everybody in a workspace sees its snippets and the names and email addresses of the other people in it.

Links that carry the code inside them, the ones with a `#`, are not stored and not sent to us.

**Snippets that look like credentials stay on your device.** Before anything is uploaded, KuraCode looks for the patterns of well-known keys, tokens and passwords. This is a safety net and can miss something, so don't rely on it alone.

To tell your other browsers that something changed, the server sends a signal through Supabase Realtime. The signal has no content: no code, no titles.

## Who processes it

| Service | What for | What it handles |
| :--- | :--- | :--- |
| Supabase | database, sign-in, live signals | everything listed under "When you sign in"; the database is in Singapore |
| Vercel | runs this site, the web app and the API | requests, including your IP address, in short-lived server logs |
| Upstash | stops abuse by counting requests | a scrambled form (hash) of your IP address, for up to ten minutes |
| Sentry | reports of server errors, if switched on | technical details of the error, not your snippets |
| GitHub or Google | sign-in, whichever you pick | that you signed in to KuraCode |

Nobody else gets your data, unless a law forces us to hand it over.

KuraCode sets no cookies, and nobody counts visits here: no analytics, and nothing on this site is loaded from another company. Only signing in and live updates connect your browser to Supabase.

## How long we keep it

- Your library and account: until you erase them. Of a deleted account only its random number and the time of the deletion remain, so that a browser that is still signed in can't fill it again.
- Trash: 30 days, or 7 or 90 if you choose so.
- Short links stop working when they end or you switch them off. The stored copy is erased 30 days later.
- Invite links work for 7 days and are erased 30 days later.
- When a paid plan ends, nothing is deleted. You can still download everything.

## Your choices

- **Get a copy**: *Export*, or *Download everything* under *Account and sync*. It works without asking us.
- **Correct it**: edit it.
- **Erase it**: *Account and sync*, then *Delete account*. This immediately erases your account and everything stored in it, including short links and the workspaces you own. If your name and email address can't be removed from the sign-in service at that moment, KuraCode says so, and we remove them when you write to us. Snippets on your device stay until you delete them there. The extension's settings page can erase everything in that browser.

If you can't do one of these yourself, write to us and we will do it for you. Depending on where you live, you can also complain to your data protection authority.

## Changes

If this page changes in a way that matters, the web app and [What's new](/changelog) will say so before it applies. Ask us if you want to see an earlier version.
