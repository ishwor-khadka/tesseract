# Hyperlane — software development studio website

Static, single-page site with a retro-modern look: paper and ink colours, one orange accent, and a Three.js hero (an endless wireframe highway rendered at low resolution through a 2-tone ordered dither).

**Live:** https://ishwor-khadka.github.io/tesseract/

## Structure

| Path | What it is |
| --- | --- |
| `index.html` | Page markup, SEO meta tags, Open Graph, JSON-LD (Organization + FAQ) |
| `assets/style.css` | All styles |
| `assets/main.js` | Scroll reveal, HUD clock, footer year |
| `src/hero.js` | Three.js hero scene (source) |
| `assets/hero.js` | Bundled, minified hero (built from `src/hero.js`, committed so Pages needs no build) |
| `robots.txt`, `sitemap.xml` | Crawler hints |

## Develop

```bash
npm install
npm run build   # rebuild assets/hero.js after editing src/hero.js
npm run serve   # http://localhost:8080
```

The hero respects `prefers-reduced-motion`, pauses when off screen, and falls back to a CSS sun-and-grid if WebGL is unavailable.

## Before going live for real

- Replace `hello@hyperlane.dev` (in `index.html`, twice) with a real inbox.
- If you move to a custom domain, update the canonical URL, `og:*` URLs, JSON-LD `url`, `robots.txt` and `sitemap.xml`.
