# UptimeRobot

Optional: an email when something is down. In [UptimeRobot](https://dashboard.uptimerobot.com/) add two monitors of the type *HTTP(s)*:

| Address | Works means |
| :--- | :--- |
| `https://app.genioussonu.me` | the web app opens |
| `https://api.genioussonu.me/readyz` | the API, its database and sign-in work. It answers 503 when one of them doesn't |

A public status page is there too (*Status pages*). For an address of your own such as `status.genioussonu.me`, add a CNAME record to `stats.uptimerobot.com` at Cloudflare. It isn't set up.
