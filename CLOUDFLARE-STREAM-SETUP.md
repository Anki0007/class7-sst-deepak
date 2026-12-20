# Cloudflare Stream setup

The player has an on-demand Cloudflare Stream fallback. Stream keeps a transcoded copy per Google Drive file ID, so later playback can use HLS instead of requesting the same media bytes from Drive again.

Before this fallback can run, add these secrets to the Worker deployment. Use a Cloudflare API token with Stream edit access:

```powershell
npx wrangler secret put STREAM_ACCOUNT_ID
npx wrangler secret put STREAM_API_TOKEN
```

Then deploy the updated Worker:

```powershell
npx wrangler deploy
```

The Worker uses its existing Durable Object binding to remember the Stream video ID for each Drive file. The player loads HLS.js only when the Cloudflare Stream fallback is selected. It also exposes AI subtitle generation after the video is available in Stream.

AI captions are currently offered for Czech, Dutch, English, French, German, Italian, Japanese, Korean, Polish, Portuguese, Russian, and Spanish. Cloudflare Stream must have captions enabled for the account. Hindi is not available through this generation endpoint.
