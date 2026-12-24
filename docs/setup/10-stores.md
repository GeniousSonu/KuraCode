# Extension stores

KuraCode isn't in a store yet. Each store wants the first version sent in by hand. Texts, reasons for the permissions and answers about privacy are in `store/`. The files are those of the newest [release](https://github.com/WEFIK-INTERNATIONAL/KuraCode/releases/latest), the pictures are in `brand/generated/store/`.

## Chrome Web Store

5 dollars once. The Google account needs two-step verification.

1. In the [Developer Dashboard](https://chrome.google.com/webstore/devconsole) press *New item* and upload `kuracode-chrome-<version>.zip`.
2. Fill in the listing and the privacy page from `store/chrome/en/listing.md`. Pictures: `chrome-web-store-128.png`, `promo-440x280.png`, `marquee-1400x560.png`.
3. Submit it for review.

After that, releases can upload themselves. In the GitHub environment `chrome-web-store` set `CHROME_EXTENSION_ID` (from the dashboard), `CHROME_CLIENT_ID`, `CHROME_CLIENT_SECRET` and `CHROME_REFRESH_TOKEN`; `npx chrome-webstore-upload-keys` leads you to the last three. You still press *Submit for review* in the dashboard.

## Firefox

Free.

1. In the [Developer Hub](https://addons.mozilla.org/developers/) choose *Submit a New Add-on*, then *On this site*, and upload `kuracode-firefox-<version>.zip`.
2. When asked about generated code, say yes and upload `kuracode-source-<version>.zip`. Paste `SOURCE_BUILD_INSTRUCTIONS.md` into the notes for the reviewer.
3. Fill in the listing from `store/firefox/en/listing.md`.

After that, releases submit themselves once `FIREFOX_API_KEY` and `FIREFOX_API_SECRET` (*Tools → Manage API Keys*) are in the GitHub environment `firefox-amo`. The add-on's ID is `kuracode@sahinur.islam`.

## Edge

Free. The product exists already in [Partner Center](https://partner.microsoft.com/dashboard/microsoftedge): product ID `d6ed537b-0c92-4fec-a913-85e2146b2b0f`, store ID `0RDCKDW32D90`, extension ID `fagdlcciolamdbbfndgjibihkgoicink`.

Upload `kuracode-edge-<version>.zip`, use the texts from `store/edge/en/listing.md` and the logo `edge-300.png`. Later versions go up by hand as well.

## When a listing is online

Its status and address go into `scripts/generate-release-json.ts`, and the install steps on the download pages (`packages/web/src/docs.ts`, `packages/home/src/pages/download.astro`) can become one button.
