# Cloudflare

Only the DNS records. In the zone `genioussonu.me` under *DNS → Records*:

| Type | Name | Content |
| :--- | :--- | :--- |
| CNAME | `app` | `cname.vercel-dns.com` |
| CNAME | `api` | `cname.vercel-dns.com` |
| TXT, twice | `_vercel` | what each Vercel project shows under *Settings → Domains* (`vc-domain-verify=…`) |

In the zone `wefik.world`:

| Type | Name | Content |
| :--- | :--- | :--- |
| CNAME | `kuracode` | `f10ca7c27e8272b7.vercel-dns-017.com` |
| TXT | `_vercel` | `vc-domain-verify=kuracode.wefik.world,7d976ef0e9f7b839b72c` (add alongside any other `_vercel` records already there) |

Leave the proxy off ("DNS only", the grey cloud). With it on, Vercel can't renew the certificates.
