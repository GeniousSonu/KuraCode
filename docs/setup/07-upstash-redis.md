# Upstash

Optional, and set up. To stop abuse the API counts attempts per IP address, stored as a hash. With Upstash all server instances share one count. Without it, or when it doesn't answer, each counts for itself.

1. In the [Upstash console](https://console.upstash.com/) create a Redis database in Singapore (`ap-southeast-1`).
2. Copy its REST URL and token into `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` of the Vercel project `kuracode-api`, and deploy again.

A count is gone after ten minutes at most. The code is `packages/api/src/ratelimit.ts`.
