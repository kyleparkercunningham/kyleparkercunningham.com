# The private preview

A key-gated copy of the site and its prototypes on the Worker
`kpc-site-preview` (TorC, workers.dev only), made 2026-12-07 so Kyle can walk
unpublished builds from his phone ("put these up on a worker i can access
with a key"). It is not the live site and nothing links to it.

- `./preview/deploy.sh` builds the site with root-relative links into
  `preview/public/` and deploys it. Anything in `preview/prototypes/` is
  served beside it under `/p/`.
- The key is the Worker secret `KEY`; the Mac's copy is
  `~/.config/kpc-site-preview/key`. The way in is `/k/<key>`, which sets a
  cookie for thirty days. Without the cookie every address answers 404.
  To change the key: write a new one to that file and
  `npx wrangler secret put KEY < ~/.config/kpc-site-preview/key` from here.
- Pages are served `noindex` and never cached publicly.

What may be put here is wider than what may be published, but it is still
another machine: classes that have not had a people screen (his typed
messages, for one) stay on the laptop.
