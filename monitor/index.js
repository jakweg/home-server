const TARGETS = [
  { name: "Immich", url: "https://fotki.wegrzyn.dev/api/server/ping", expect: "pong" },
  { name: "Jellyfin", url: "https://kino.wegrzyn.dev/health", expect: "Healthy" },
  { name: "FileBrowser", url: "https://dysk.wegrzyn.dev/health" },
];

const TIMEOUT_MS = 10_000;
const FAIL_THRESHOLD = 2; // Alert after 2 consecutive failed checks (when KV STATE is bound)

async function checkTarget(target) {
  try {
    const res = await fetch(target.url, {
      redirect: "follow",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "User-Agent": "wegrzyn-uptime-monitor/1.0" },
    });

    if (!res.ok) {
      res.body?.cancel();
      return { target, ok: false, reason: `HTTP ${res.status}` };
    }

    if (target.expect) {
      const body = await res.text();
      if (!body.includes(target.expect)) {
        return { target, ok: false, reason: `unexpected body (HTTP ${res.status})` };
      }
    } else {
      res.body?.cancel();
    }

    return { target, ok: true };
  } catch (err) {
    const reason =
      err?.name === "TimeoutError" ? `timeout (>${TIMEOUT_MS / 1000}s)` : String(err?.message || err);
    return { target, ok: false, reason };
  }
}

async function sendTelegram(env, text) {
  const res = await fetch(
    `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: env.TELEGRAM_CHAT_ID,
        text,
        disable_web_page_preview: true,
      }),
    }
  );

  if (!res.ok) {
    throw new Error(`Telegram API ${res.status}: ${await res.text()}`);
  }
}

export default {
  async scheduled(event, env) {
    if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) {
      throw new Error("Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID secret");
    }

    const results = await Promise.all(TARGETS.map(checkTarget));
    const hasKV = Boolean(env.STATE);
    const state = hasKV ? (await env.STATE.get("monitors", "json")) || {} : {};

    const newlyDown = [];
    const recovered = [];
    let stateChanged = false;

    for (const { target, ok, reason } of results) {
      const prev = state[target.name] || { status: "up", fails: 0 };

      if (ok) {
        if (hasKV && prev.status === "down") {
          recovered.push(`✅ ${target.name} (${target.url})`);
        }
        if (prev.status !== "up" || prev.fails !== 0) {
          state[target.name] = { status: "up", fails: 0 };
          stateChanged = true;
        }
      } else if (!hasKV) {
        newlyDown.push(`🔴 ${target.name} (${target.url}) — ${reason}`);
      } else if (prev.status !== "down") {
        const fails = (prev.fails || 0) + 1;
        if (fails >= FAIL_THRESHOLD) {
          state[target.name] = { status: "down", fails };
          newlyDown.push(`🔴 ${target.name} (${target.url}) — ${reason}`);
        } else {
          state[target.name] = { status: "up", fails };
        }
        stateChanged = true;
      }
    }

    const sections = [];
    if (newlyDown.length) sections.push(`DOWN:\n${newlyDown.join("\n")}`);
    if (recovered.length) sections.push(`RECOVERED:\n${recovered.join("\n")}`);

    if (sections.length) {
      await sendTelegram(env, sections.join("\n\n"));
    }

    if (hasKV && stateChanged) {
      await env.STATE.put("monitors", JSON.stringify(state));
    }

    console.log(
      JSON.stringify({
        event: "uptime_check",
        checked: results.length,
        failed: results.filter((r) => !r.ok).map((r) => ({ name: r.target.name, reason: r.reason })),
        alertedDown: newlyDown.length,
        alertedRecovered: recovered.length,
      })
    );
  },
};
