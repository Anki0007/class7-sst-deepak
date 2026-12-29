# Free rating setup

## What is available

- IMDb official datasets are for personal, non-commercial use under their terms. The official API is licensed through AWS. This project does not require a paid IMDb subscription. OMDb can return IMDb scores where available.
- Rotten Tomatoes and Metacritic do not have a verified unrestricted free official API for this use. Their scores are used only when returned by OMDb; availability and rights to third-party data are subject to the provider's terms.
- Letterboxd integration was removed because public access is restricted and no free access was guaranteed.
- TVmaze's public API needs no key. Credit TVmaze and comply with CC BY-SA, including the ShareAlike conditions.

## Configure OMDb

1. Open https://www.omdbapi.com/apikey.aspx, select FREE, enter your email and requested details, and submit.
2. Check your email for the key. From the project folder run the command below and paste the key into the terminal prompt. Do not put the key in HTML or share it in chat.
3. Deploy the Worker and publish the updated frontend files.

    npx wrangler secret put OMDB_API_KEY
    npx wrangler deploy

The free plan currently lists 1,000 requests per day. The Worker caches successful responses for six hours. Without the key, OMDb is skipped and other sources continue working. The key is shared across your site's users, so monitor usage. Use only an account and content permitted by the provider's terms; do not use the free non-commercial option for a commercial site without the necessary rights.

## References

- https://www.omdbapi.com/apikey.aspx
- https://data.imdb.com/non-commercial-datasets/
- https://data.imdb.com/documentation/api-documentation/getting-access
- https://www.rottentomatoes.com/help_desk
- https://www.postman.com/postman-atlas/metacritic/overview
- https://letterboxd.com/api-beta/access/
- https://www.tvmaze.com/api
