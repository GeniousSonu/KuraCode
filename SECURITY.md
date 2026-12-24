# Security

## Report a problem

Write to [info@wefik.in](mailto:info@wefik.in) with "Security" in the subject. Please don't open a public issue. Tell us what you found, how to reproduce it, and which version and browser you used. We will get back to you and tell you when it is fixed.

Test only with your own accounts and data, and give us time to fix the problem before you publish it. If you like, we credit you.

Fixes go into the latest version. Older versions don't get separate updates.

## How KuraCode protects your code

- **It stays with you.** Without an account nothing is uploaded.
- **Credentials don't travel.** Snippets that match the patterns of keys, tokens and passwords are never uploaded.
- **Sign-in is GitHub's or Google's.** KuraCode never sees a password. The extension signs in with a code you approve in the web app (RFC 8628 with PKCE). Its access tokens last one hour, its refresh tokens change every time they are used, and using an old one ends the session.
- **You can sign out the extension in any browser** from *Account and sync*. It takes effect at once.
- **Every request is checked** against the account it belongs to and its role in the workspace. The database refuses direct access from the internet.
- **Links can't be guessed.** Short links and invites have 12 random characters, and attempts are limited.
- **No remote code.** Everything the extension runs is in its package. The web app and the site around it only run scripts from their own address, and your browser enforces that.

In transit everything is encrypted with TLS. The database is encrypted at rest by Supabase. KuraCode is not end-to-end encrypted: synced snippets can technically be read by whoever runs the servers. Keep anything too sensitive for that on your device.
