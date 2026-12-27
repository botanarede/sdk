# Two-page background evidence

Synthetic `botanarede dev` check for per-page backgrounds. The scratch project was scaffolded with
`botanarede init` and given two pages, `home` (`/`) and `about` (`/about`), each with its own
`site.theme.pageBackgrounds` entry using a public placeholder image.

| Page  | URL                           | Body page id | Computed `background-image`                                  | Sampled background pixel |
| ----- | ----------------------------- | ------------ | ------------------------------------------------------------ | ------------------------ |
| Home  | `http://127.0.0.1:4173/`      | `home`       | `https://placehold.co/1200x800/f4a261/1f2933/png?text=HOME`  | `rgb(244, 162, 97)`      |
| About | `http://127.0.0.1:4173/about` | `about`      | `https://placehold.co/1200x800/2a9d8f/ffffff/png?text=ABOUT` | `rgb(42, 157, 143)`      |

`home.png` and `about.png` are full-page screenshots of those two dev-server pages. The centre and bottom pixels
were read back from each screenshot to confirm the amber and teal images were painted, not only present in CSS.
`evidence.json` records the browser state captured with the screenshots.

Reproduce:

1. Build this SDK (`pnpm build`).
2. In an empty directory run `botanarede init . --name background-demo`.
3. Add pages with ids `home` (`/`) and `about` (`/about`) and the two `pageBackgrounds` entries above to
   `site.json`.
4. Run `botanarede dev --port 4173` and open the two URLs in a browser.
5. Confirm that each `<body>` carries its `data-cms-page` id and that the shared `/_cms/theme.css` has a
   `body[data-cms-page="<id>"]` rule for each page.
