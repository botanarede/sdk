# Hosting the static folder

`botanarede build` renders `site.json` into `out/`, a plain static folder. The CLI does not deploy: you upload `out/` to the
static host of your choice with that host's own tool.

What the host needs to do, all listed in `out/cms-release.json`:

- **Clean URLs:** serve `/about` from `about.html` and `/` from `index.html`, with no trailing slash (`urlStyle`).
- **Not found:** answer unknown paths with `404.html` and status 404 (`notFound`).
- **Headers:** send the security headers of `headerSets.security` on every path, and the cache rules of `headerRules`.
  The Content-Security-Policy lists the hash of the page's inline script, so copy it again after each build.
- **Redirects:** answer each entry of `redirects` with a 301.

Most static hosts set these in a config file next to the folder or in their dashboard; see your host's documentation.
`botanarede dev` serves `out/` the same way on `127.0.0.1`, so you can check a build before you upload it.
