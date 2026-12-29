# Cloudflare Stream setup

The player tries the original source first. If a public non-Drive source uses a container the browser cannot decode, it can request an on-demand Cloudflare Stream conversion and play the result as HLS. Stream keeps a transcoded copy per source URL so later playback can reuse it. Google Drive playback tries the native player first and falls back to Google Drive Viewer on a native playback failure.

Cloudflare Stream accepts many source containers, including MKV, and has a default 30 GB upload limit. The sample 20.5 GB MKV link is within that file-size limit. Its source host must allow Cloudflare to fetch the public HTTPS URL. Conversion can take several minutes for a large high-bitrate file; the player keeps showing conversion status and can resume polling if the player is reopened.

Use one media or streaming URL per Column G entry. Subtitle links and paired `video URL :, subtitle URL` entries are no longer used by the player.

Stream produces browser-compatible video and audio and mixes audio with more than two channels down to stereo. The player uses the source's default audio track; audio switching is not offered.

Before this fallback can run, add these secrets to the Worker deployment. Use a Cloudflare API token with Stream edit access:

```powershell
npx wrangler secret put STREAM_ACCOUNT_ID
npx wrangler secret put STREAM_API_TOKEN
```

Then deploy the updated Worker:

```powershell
npx wrangler deploy
```

The Worker uses its existing Durable Object binding to remember the Stream video ID for each Drive file or source URL. The player loads HLS.js only when Cloudflare playback is selected. Subtitle loading and AI caption generation are not part of the player.
