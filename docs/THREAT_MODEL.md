# Threat model

What could go wrong, and what stands against it. Reports: [SECURITY.md](../SECURITY.md).

## What is worth protecting

Saved code with its sources and notes, the sessions of signed-in people, and the borders between accounts and teams.

## Who might attack, and how

| Attack | What stops it |
| :--- | :--- |
| **A web page** tries to read the library or save things into it | The script in the page never touches the library. It can only ask the extension's worker to save, and it does that after a real click on the button, the shortcut or the menu. It has no message for reading. |
| **A saved snippet, title, link or file** carries a script | React writes text, never HTML. Links are opened only when they are `http` or `https`. The site's content security policy runs only its own scripts (`script-src 'self'`, no inline, no third-party); the site and the app share one origin so this covers both. Documents are rendered from files in this repository. |
| **Hand-over from the old address** | The page at the old address checks the receiver's exact origin and that the message comes from the window it opened before posting the library. The receiver checks the sender's exact origin and that it is window.opener before reading. Nothing is uploaded; the data moves from one browser store to another. The session is removed from the old address because two places cannot use one refresh token. The old copy of the library stays at the old address. |
| **A stranger with an account** asks for somebody else's data | Every statement in the API is limited to what the caller can reach, and the tests try to get around it. The database refuses everybody but the API. |
| **A member of a team** does more than the role allows | Roles are checked on the server for every write. Someone who leaves loses access with the next request, and the team's snippets leave their devices with the next sync. |
| **A copied session** | The extension's access tokens last one hour. Renewal tokens change on every use, and using an old one signs the device out. Every request checks that the device is still signed in. |
| **Guessing links** | Share links and invites have about 57 random bits, answers are limited per address, and wrong, expired and revoked look the same. |
| **Guessing sign-in codes** | They last ten minutes, attempts are limited, and only the extension that asked can collect the session (PKCE). The approving page shows who asks. |
| **A leaked credential inside a snippet** | Text that looks like a key or password is marked and never uploaded. Sharing it asks first. This knows common patterns, not every secret. |
| **Somebody listening to live updates** | The messages say only that something changed. |
| **Flooding the service** | Limits per address on everything that works without an account, 2 MB per request, 500 records per push, 10,000 snippets and 50 MB per account. |

## What it doesn't protect against

- Someone who uses your unlocked computer, or another extension that may read all pages.
- The people who run the server. Synced snippets are stored readable, encrypted only on the way and on disk. Keep what must stay secret on the device.
