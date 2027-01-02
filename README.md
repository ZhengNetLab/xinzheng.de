# xinzheng.de

Personal website of Xin Zheng. Jekyll, deployed with GitHub Pages from the `main` branch.

- Settings: `_config.yml` (email, links, CV)
- Publications: `_data/publications.yml`
- Knowledge Base (`/links/`): a star atlas with the same entries as a plain list below it. Content
  (galaxies, clusters, stars, lanes) is in `_data/atlas.yml`, positions are in `_data/atlas_layout.yml`;
  both files explain their fields at the top. The atlas is drawn by `assets/js/atlas.js` and styled by
  `assets/css/atlas.css`, loaded on that page only (front matter `css`, `js`; `bleed` lets the page use
  the full width). It stores nothing on the visitor's device and loads nothing from other servers.
- New post: add a file to `_posts/` named `YYYY-MM-DD-title.md` with front matter
  `title`, `category` (Notebook / Research), `meta`, `summary`.
- Fonts are self-hosted in `assets/fonts/` (Inter Tight, SIL Open Font License).
- Follower and view growth charts (home page, Outside of Work): `_data/social_stats.json`, overwritten
  weekly by the `kanal-kompass` project. Shape: `{"updated": "YYYY-MM-DD", "history": [{"date": "YYYY-MM-DD",
  "followers": 0, "views": 0}]}`, sorted by date, plain integers. The last row supplies the headline numbers.
  The block is hidden without data; the charts appear from the second day on.
