# Cloudflare Stream setup

The player has an on-demand Cloudflare Stream path for Google Drive files and public HTTPS media links. Container formats such as MKV that browsers commonly cannot decode are sent to Stream before playback, then played as browser-compatible HLS. Stream keeps a transcoded copy per Drive ID or source URL so later playback can reuse it.

Cloudflare Stream accepts many source containers, including MKV, and has a default 30 GB upload limit. The sample 20.5 GB MKV link is within that file-size limit. Its source host must allow Cloudflare to fetch the public HTTPS URL. Conversion can take several minutes for a large high-bitrate file; the player keeps showing conversion status and can resume polling if the player is reopened.

Column G may contain a video URL plus a separate SRT/VTT Google Drive URL in this format: `video URL :, subtitle URL`. The player sends only the video URL to playback and loads the linked subtitle file through the Worker, so both links do not need public browser CORS access.

Stream produces browser-compatible video and audio and mixes audio with more than two channels down to stereo. Its separate multilingual audio-track API requires one separately accessible audio URL per track; importing a single MKV URL does not provide a reliable way to extract and attach every embedded language track automatically. The player lists embedded track names when the source exposes them and switches tracks exposed by the browser/HLS manifest.

Before this fallback can run, add these secrets to the Worker deployment. Use a Cloudflare API token with Stream edit access:

```powershell
npx wrangler secret put STREAM_ACCOUNT_ID
npx wrangler secret put STREAM_API_TOKEN
```

Then deploy the updated Worker:

```powershell
npx wrangler deploy
```

The Worker uses its existing Durable Object binding to remember the Stream video ID for each Drive file or source URL. The player loads HLS.js only when Cloudflare playback is selected. It also exposes AI subtitle generation after the video is available in Stream. Embedded text subtitles may be read from a range-enabled source by the player; Cloudflare Stream's upload-by-link route does not itself import every embedded subtitle track.

AI captions are currently offered for Czech, Dutch, English, French, German, Hindi, Italian, Japanese, Korean, Polish, Portuguese, Russian, and Spanish. Cloudflare Stream must have captions enabled for the account.
