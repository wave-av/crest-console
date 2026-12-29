// WAVE Crest console — open an ingest session through the same-origin gateway proxy, then point the
// viewer at the returned MoQ namespace/track. No inline JS (CSP script-src 'self'); no imports.
const $ = (id) => document.getElementById(id);

async function openSession() {
  const key = $("key").value.trim();
  const out = $("session");
  out.textContent = "opening…";
  try {
    const res = await fetch("/api/v1/crest/session", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(key ? { authorization: "Bearer " + key } : {}),
      },
      body: JSON.stringify({ label: "console" }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      out.textContent = "error " + res.status + ": " + (data.error || res.statusText);
      return;
    }
    out.textContent = JSON.stringify(data, null, 2);
    // The address names the track, so that it can be reopened. Do not reload the page here: the player still needs the
    // typed key for its join token.
    const u = new URL(location.href);
    u.searchParams.set("ns", data.namespace);
    u.searchParams.set("track", data.track);
    u.searchParams.set("relay", data.relay);
    history.replaceState(null, "", u);
    document.dispatchEvent(new CustomEvent("crest-session", {
      detail: { relay: data.relay, ns: data.namespace, track: data.track },
    }));
  } catch (e) {
    out.textContent = "network error: " + (e && e.message ? e.message : String(e));
  }
}

document.addEventListener("DOMContentLoaded", () => {
  const b = $("open");
  if (b) b.addEventListener("click", openSession);
});
