# Sentry

Optional. With a Sentry address set, the API reports errors it didn't expect: what kind, the message without email addresses and tokens, the place in the code, and the route, such as `POST /api/sync/push`. Never the request, who sent it or what was in it. The web app and the extension report nothing to anybody.

1. In Sentry (organization `wefik-gx`) open or create a project for Node.js and copy its DSN.
2. Set it as `SENTRY_SERVER_DSN` in the Vercel project `kuracode-api` and deploy again.

Without it the same errors are in the project's log on Vercel. The code is `packages/api/src/errors.ts`.
