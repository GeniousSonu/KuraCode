# KuraCode

[![CI](https://github.com/WEFIK-INTERNATIONAL/KuraCode/actions/workflows/ci.yml/badge.svg)](https://github.com/WEFIK-INTERNATIONAL/KuraCode/actions/workflows/ci.yml)
[![Latest release](https://img.shields.io/github/v/release/WEFIK-INTERNATIONAL/KuraCode?color=00b96c)](https://github.com/WEFIK-INTERNATIONAL/KuraCode/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Save code from any web page and find it again. KuraCode keeps each snippet with its source, its language and the heading it was under, in a library that is searchable, works offline and needs no account.

![The KuraCode library with a list of saved snippets and one of them open](packages/home/src/assets/product/library.webp)

- **Free**: everything on your device. Unlimited snippets, tags, workspaces, search, import and export, and links that carry the code themselves.
- **Pro**: your library live on every browser you sign in to, a backup, short links that expire, and team workspaces. Free during early access. [Free and Pro](docs/PRICING.md)

**[Open the web app](https://app.genioussonu.me)** or **[get the extension](https://app.genioussonu.me/download)** · [How to use it](docs/USER_GUIDE.md) · [Privacy](PRIVACY.md) · [What's new](docs/WHATS_NEW.md)

## Install the extension

There is no store listing yet, so the browser needs one extra step.

| Browser | File from the [latest release](https://github.com/WEFIK-INTERNATIONAL/KuraCode/releases/latest) | Then |
| :--- | :--- | :--- |
| Chrome, Brave, Opera, Arc | `kuracode-chrome-*.zip` | unzip, open `chrome://extensions`, switch on *Developer mode*, *Load unpacked* |
| Edge | `kuracode-edge-*.zip` | the same on `edge://extensions` |
| Firefox | `kuracode-firefox-*.zip` | open `about:debugging#/runtime/this-firefox`, *Load Temporary Add-on*. It stays until Firefox closes |

Developer mode has to stay on. To update, put the new files into the same folder and press *Reload*; loaded from another folder, it would be a second, empty KuraCode ([how to update](https://app.genioussonu.me/download#update)).

`SHA256SUMS.txt` in the release lets you check the files.

## Work on it

Node 22 and pnpm 12. The product site needs Node 24.

```bash
pnpm install --frozen-lockfile

pnpm build:chrome        # packages/extension/.output/chrome-mv3, to load as above
pnpm dev:chrome          # the same, rebuilt on every change
pnpm dev:web             # the web app
pnpm --filter @kuracode/ui dev     # the interface on its own, with sample snippets
pnpm dev:home            # the product site
pnpm --filter @kuracode/api start  # the API with a database in memory

pnpm verify              # every check there is
```

| Where | What |
| :--- | :--- |
| `packages/ui` | the interface and the engine behind it: storage, edits, sync, live updates |
| `packages/extension` | saving from pages, popup, side panel |
| `packages/web` | the web app |
| `packages/api` | the server, on Postgres |
| `packages/config` | plans, the sync protocol, language detection and other shared logic |
| `packages/home` | the product site |
| `supabase/migrations` | the database |

[Architecture](docs/ARCHITECTURE.md) · [How sync and plans work](docs/LIVE.md) · [Testing](docs/TESTING.md) · [Releasing](docs/RELEASING.md)

## Help

Questions and bugs: [SUPPORT.md](SUPPORT.md). Security: [SECURITY.md](SECURITY.md). Contributions: [CONTRIBUTING.md](CONTRIBUTING.md).
