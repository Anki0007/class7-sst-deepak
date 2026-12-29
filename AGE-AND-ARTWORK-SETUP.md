# Age certificates and artwork moderation

The movie portal compares country-specific certificates from IMDb, TMDB (when
TMDB_API_KEY is configured), JustWatch and Wikidata. Indian certificates take
precedence. Conflicting certificates within the same country use the stricter
available value. Different countries have different rating systems. A missing
certificate stays unlisted. Source availability and accuracy can vary.

## Artwork moderation

The Worker can classify movie posters, episode thumbnails, cast artwork and
backdrops using Workers AI. Uncertain, rejected, unsupported or failed images
show a neutral placeholder to regular users. Admin views retain original art.
No image model runs on the user's device. Classification adds a request and
may incur Workers AI charges. Safe results are cached at the edge for one day.

Before deployment, review the Meta license and acceptable use policy for
@cf/meta/llama-3.2-11b-vision-instruct and accept them in your Cloudflare account
only if you agree. Cloudflare documents the required initial agreement request
at https://developers.cloudflare.com/workers-ai/models/llama-3.2-11b-vision-instruct/

The wrangler configuration includes the AI binding and enables moderation.
If the binding or model is unavailable, artwork is hidden for regular users.
Set TMDB_API_KEY as a Worker secret if you have a TMDB API key. Deploy the Worker
and publish the updated frontend together. Use Cloudflare rate limiting on the
moderate_artwork route to control public inference costs.

Automated vision can miss subtle exposure or kissing and can hide harmless
artwork. Review flagged titles and images manually. The proxy accepts only
listed HTTPS artwork hosts and rejects redirects. Extend ART_HOSTS only for
trusted CDN domains after review.
