// A private preview of the site and its prototypes, for Kyle's phone.
// Nothing is served without the key: /k/<key> sets a cookie and forwards to
// the front page; every other request needs that cookie. No page here is
// indexed. The key is the Worker secret KEY (see preview/README.md).
const COOKIE = "kpc_preview";

function same(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const m = url.pathname.match(/^\/k\/([A-Za-z0-9]+)\/?$/);
    if (m && same(m[1], env.KEY)) {
      return new Response(null, {
        status: 302,
        headers: {
          Location: "/",
          "Set-Cookie": `${COOKIE}=${env.KEY}; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax`,
          "Referrer-Policy": "no-referrer",
          "Cache-Control": "no-store",
        },
      });
    }
    const cookie = (request.headers.get("Cookie") || "")
      .split(/;\s*/).map((c) => c.split("=")).find((c) => c[0] === COOKIE);
    if (!cookie || !same(cookie[1], env.KEY)) {
      return new Response("Not found\n", { status: 404, headers: { "X-Robots-Tag": "noindex", "Cache-Control": "no-store" } });
    }
    const res = await env.ASSETS.fetch(request);
    const out = new Response(res.body, res);
    out.headers.set("X-Robots-Tag", "noindex, nofollow");
    out.headers.set("Cache-Control", "private, no-cache");
    out.headers.set("Referrer-Policy", "no-referrer");
    return out;
  },
};
