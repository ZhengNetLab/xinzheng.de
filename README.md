# xinzheng.de

Personal website of Xin Zheng. Jekyll, deployed with GitHub Pages from the `main` branch.

- Settings: `_config.yml` (email, links, CV)
- Publications: `_data/publications.yml`
- New post: add a file to `_posts/` named `YYYY-MM-DD-title.md` with front matter
  `title`, `category` (Notebook / Research), `meta`, `summary`.
- Fonts are self-hosted in `assets/fonts/` (Inter Tight, SIL Open Font License).
- Follower and view growth charts (home page, Outside of Work): `_data/social_stats.json`, overwritten
  weekly by the `kanal-kompass` project. Shape: `{"updated": "YYYY-MM-DD", "history": [{"date": "YYYY-MM-DD",
  "followers": 0, "views": 0}]}`, sorted by date, plain integers. The last row supplies the headline numbers.
  The block is hidden without data; the charts appear from the second day on.
