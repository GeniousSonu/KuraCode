# Setup Guide 03: Cloudflare (DNS, Edge Routing & ALTCHA Bot Protection)

*Verified Date: November 2026*

This guide sets up Cloudflare for DNS management on `genioussonu.me`, custom domain DNS records, and self-hosted ALTCHA proof-of-work bot protection for anonymous snippet sharing and auth endpoints.

---

## 1. Domain & DNS Configuration

1. Log in to the [Cloudflare Dashboard](https://dash.cloudflare.com/).
2. Select your domain `genioussonu.me` (or click **Add a Site** and follow nameserver migration).
3. Under **SSL/TLS**:
   - Set encryption mode to **Full (strict)**.
   - Under **Edge Certificates**, enable **Always Use HTTPS** and **Minimum TLS Version: TLS 1.2**.
4. Under **DNS** -> **Records**:
   - `app.genioussonu.me`: CNAME to `cname.vercel-dns.com` (DNS Only / Gray Cloud if managed directly, or Proxied if SSL managed through Cloudflare).
   - `status.genioussonu.me`: CNAME to `stats.uptimerobot.com` (DNS Only / Gray Cloud).
   - `genioussonu.me` / `www.genioussonu.me`: Host root marketing site (Untouched).
5. Under **Security** -> **WAF** -> **Rate limiting rules**:
   - Create a rate-limiting rule for API code claims: 10 requests per minute per IP on path `/api/share/*`.

---

## 2. ALTCHA Bot Protection (Self-Hosted Proof-of-Work)

KuraCode uses [ALTCHA](https://altcha.org), an open-source, privacy-preserving proof-of-work CAPTCHA alternative. It requires zero third-party tracking, zero cookies, and runs 100% self-hosted on your API server.

1. Generate a secure random HMAC secret (32+ bytes):
   ```bash
   openssl rand -hex 32
   ```
2. Store this key in your server environment:
   ```bash
   ALTCHA_HMAC_KEY="<your-generated-64-character-hex-string>"
   ```
3. How it works:
   - Client requests challenge from `GET /api/altcha/challenge`
   - Client solves cryptographic challenge via web worker in background
   - Client submits solution to protected endpoints (`POST /api/altcha/verify`, `/api/share/claim`, etc.)
   - Server verifies solution using SHA-256 HMAC and records challenge in Upstash Redis / Memory replay store with TTL to prevent replay attacks.

---

## 3. Environment Variables

Add to your server `.env.local` / deployment environment:
```bash
ALTCHA_HMAC_KEY="<your-generated-64-character-hex-string>"
```

### Testing the Integration
```bash
pnpm setup:test altcha
```

**Success output:**
```
✔ [PASS] ALTCHA adapter operational. Proof-of-work challenge and verification cycle succeeded.
```

---

## 4. Free-Tier Limits & Rotation

- **Cloudflare DNS:** Unlimited queries, free global Anycast DNS.
- **ALTCHA:** 100% self-hosted; unlimited challenge evaluations with zero external API fees.
- **Key Rotation:** Generate a new HMAC key and restart your API service. Challenge expiry (10 minutes) ensures rapid rotation without downtime.
