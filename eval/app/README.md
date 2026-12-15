# Notes Desk

A small notes service: accounts, notes with attachments, a paid plan, and exports.

- `server/` is the API. It has no dependencies beyond Node.js 22.
- `client/api.js` is the browser-side module the web app uses to call the API.
- `test/` holds the tests: `npm test`.

## Running it

```
npm start
```

The server listens on `PORT` (default 3000). In production it runs as two instances behind a load balancer, and `server/store.js` is replaced by the database adapter with the same interface: `update` and `insertIfAbsent` are atomic there too, and every other call is a plain read or write.

## Configuration

| Variable | Purpose |
|---|---|
| `PORT` | Port to listen on |
| `NODE_ENV` | `production` in production |
| `MAIL_WEBHOOK_SECRET` | Shared secret for the mail provider's delivery webhook |
| `PAYMENTS_WEBHOOK_SECRET` | Shared secret for the payment provider's webhook |

## Plans

Free accounts get 3 export credits. The payment provider tells us about plan changes through a webhook, and a paid plan adds 50 credits.
