# Background artwork setup

The detail background uses existing IMDb media, TMDB addon, TVmaze images,
AniList banners and the existing Worker media sources. The configured TMDB
integration also supplies movie and TV backdrops.

For additional Fanart.tv backgrounds, configure the Worker secrets:

    npx wrangler secret put TMDB_API_KEY
    npx wrangler secret put FANART_API_KEY
    npx wrangler deploy

Fanart.tv lookup uses the resolved TMDB movie ID or TVDB ID for a TV show.
The key stays on the Worker. Without these keys the existing sources still
work. Follow the providers' attribution and usage terms. Artwork availability
depends on the title and provider.

Publish index.html, movie-requests.js and movie-requests.css together.
The slideshow keeps the current background visible while the next image loads.
It targets 1.5-second intervals while the page is visible. Slow networks,
browser throttling and unavailable images can delay a change.
