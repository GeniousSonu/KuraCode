# Cloudflare

Only the DNS records. In the zone `genioussonu.me` under *DNS → Records*:

| Type | Name | Content |
| :--- | :--- | :--- |
| CNAME | `app` | `cname.vercel-dns.com` |
| CNAME | `api` | `cname.vercel-dns.com` |
| TXT, twice | `_vercel` | what each Vercel project shows under *Settings → Domains* (`vc-domain-verify=…`) |

For the product site, in the zone `wefik.world`:

| Type | Name | Content |
| :--- | :--- | :--- |
| CNAME | `kuracode` | `cname.vercel-dns.com` |

Leave the proxy off ("DNS only", the grey cloud). With it on, Vercel can't renew the certificates.
