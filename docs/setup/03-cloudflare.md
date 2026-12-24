# Cloudflare

Only the DNS records. In the zone `genioussonu.me` under *DNS → Records*:

| Type | Name | Content |
| :--- | :--- | :--- |
| CNAME | `app` | `cname.vercel-dns.com` |
| CNAME | `api` | `cname.vercel-dns.com` |
| TXT | `_vercel` | `vc-domain-verify=app.genioussonu.me,d85e2cf9dac4c65b0868` |
| TXT | `_vercel` | `vc-domain-verify=api.genioussonu.me,18d307a9c6b48c054f7a` |

For the product site, in the zone `wefik.world`:

| Type | Name | Content |
| :--- | :--- | :--- |
| CNAME | `kuracode` | `cname.vercel-dns.com` |

Leave the proxy off ("DNS only", the grey cloud). With it on, Vercel can't renew the certificates.
