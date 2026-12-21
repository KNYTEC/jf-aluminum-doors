# JF Aluminum Doors

Static bilingual site plus one Vercel function that emails quote requests to the shop. No build step. `index.html` is served at `/`.

## Quote form

The form asks for a name, a phone or email, the jobsite address, a rough width × height for each opening, optional notes, and optional photos or plans. `api/quote.js` sends that to the shop inbox with the files attached. A hidden honeypot and a short minimum fill time block simple spam.

Submissions need SMTP credentials in the environment. Nothing secret is stored in the repo. See `.env.example`.

| Variable | Purpose |
| --- | --- |
| `SMTP_HOST` | Mail server. Already set on Production. |
| `SMTP_PORT` | Optional. Defaults to `465`. |
| `SMTP_USER` | Mailbox login. Already set on Production. |
| `SMTP_PASS` | Mailbox password or Zoho app password. **Not set yet.** |
| `MAIL_FROM` | Optional. Defaults to `SMTP_USER`. |
| `MAIL_TO` | Optional. Defaults to `info@jfaluminumdoors.com`. Already set on Production. |

`SMTP_HOST`, `SMTP_USER`, and `MAIL_TO` are currently Production-only. Add `SMTP_PASS`, and make the host, user, and recipient available to Preview too, before a preview can deliver mail.

Vercel Web Analytics is included with `/_vercel/insights/script.js`. Enable it for this project in the Vercel dashboard (Analytics → Enable). Successful form submits send a `quote_submit` event. The phone number is not a call button and is not tracked.

## Check

```bash
npm install
npm test
```
