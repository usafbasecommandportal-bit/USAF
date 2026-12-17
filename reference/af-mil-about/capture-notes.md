# Capture notes — U.S. Air Force About Us

- **URL:** https://www.af.mil/About-Us/
- **Title:** About Us
- **Captured:** 2026-12-17 (Pacific) during the website reconstruction
- **Auth:** none — public page
- **Viewport:** 1470x746; `page.png` is a 2x viewport capture (2940x1492)
- **Full page:** 1250x4751; `page-full.png`

## Captured

- `page.html` — full DOM of the live page
- `page.txt` — extracted visible text
- `links.json` — 77 links with text and resolved absolute URLs
- `page.png` — viewport screenshot
- `page-full.png` — full-page screenshot
- `portal.css`, `af3.css` — direct CSS fetches that returned Akamai "Access Denied" (not used)

## Assets and media

The page references 18 images: site logos, three leader portraits, news photographs, and a DVIDS video thumbnail. Photographs were captured through the browser; `media.defense.gov` returns HTTP 403 to non-browser clients (curl) but loads images in a browser.

The page links a DVIDS HLS stream (`video:791123`). The stream was not downloaded as a file; the rebuild embeds the HLS manifest with hls.js.

## Limitations

- No authenticated areas were captured or inferred.
- No other browser tabs were available on the session used for the capture.
- The page's CSS bundle could not be fetched directly (WAF), so the reconstruction uses a clean design system rather than copying the site's compiled CSS.
- Content that exists only in the linked video is represented by a player/link, not transcribed.
