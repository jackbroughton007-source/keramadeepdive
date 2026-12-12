const bankPath = "/data/questions.json";
const tiers = new Set(["common", "uncommon", "rare", "superRare", "legendary"]);
const noCache = { "Cache-Control": "no-store" };
const maxBankBytes = 2_000_000;

function json(value, status = 200, headers = {}) {
  return Response.json(value, { status, headers: { ...noCache, ...headers } });
}

function asset(request, env, path) {
  return env.ASSETS.fetch(new URL(path, request.url));
}

function decode(value) {
  return Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), (byte) => byte.charCodeAt(0));
}

async function isAdmin(request, env) {
  if (!env.ACCESS_TEAM || !env.ACCESS_AUD || !env.ADMIN_EMAIL) return false;
  try {
    const token = request.headers.get("Cf-Access-Jwt-Assertion");
    if (!token) return false;
    const parts = token.split(".");
    if (parts.length !== 3) return false;
    const [header, payload, signature] = parts;
    const decoder = new TextDecoder();
    const { alg, kid } = JSON.parse(decoder.decode(decode(header)));
    const claims = JSON.parse(decoder.decode(decode(payload)));
    const issuer = "https://" + env.ACCESS_TEAM + ".cloudflareaccess.com";
    const now = Date.now() / 1000;
    if (alg !== "RS256" || typeof kid !== "string" || claims.iss !== issuer ||
        !Array.isArray(claims.aud) || !claims.aud.includes(env.ACCESS_AUD) ||
        typeof claims.exp !== "number" || claims.exp <= now ||
        (claims.nbf && claims.nbf > now) ||
        claims.email?.toLowerCase() !== env.ADMIN_EMAIL.toLowerCase()) return false;
    const response = await fetch(issuer + "/cdn-cgi/access/certs", { cf: { cacheTtl: 300 } });
    if (!response.ok) return false;
    const { keys } = await response.json();
    const jwk = keys.find((key) => key.kid === kid);
    if (!jwk) return false;
    const algorithm = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
    const key = await crypto.subtle.importKey("jwk", jwk, algorithm, false, ["verify"]);
    return crypto.subtle.verify(algorithm, key, decode(signature), new TextEncoder().encode(header + "." + payload));
  } catch {
    return false;
  }
}

async function readBank(request, env) {
  const stored = await env.ANSWER_BANK?.prepare(
    "SELECT revision, questions FROM answer_bank WHERE id = 1"
  ).first();
  if (stored) return { ...stored, stored: true };
  const response = await asset(request, env, bankPath);
  if (!response.ok) throw new Error("Bundled answer bank unavailable");
  const questions = await response.text();
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(questions));
  const revision = "seed-" + Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return { revision, questions, stored: false };
}

function validateBank(questions, previous) {
  const nonempty = (value, max) => typeof value === "string" && value.trim() && value.length <= max;
  if (!Array.isArray(questions) || questions.length < previous.length ||
      new Set(questions.map((q) => q?.id)).size !== questions.length ||
      !previous.every((q) => questions.some((item) => item?.id === q.id))) {
    return "Keep all existing questions and their IDs.";
  }
  for (const q of questions) {
    if (!nonempty(q.id, 120) || !nonempty(q.category, 120) || !nonempty(q.promptEn, 300) || !nonempty(q.promptJa, 300) ||
        !Array.isArray(q.answers) || !q.answers.length || q.answers.length > 5000) {
      return "Every question needs a category, both prompts, and an answer.";
    }
    for (const a of q.answers) {
      if (!a || !nonempty(a.word, 45) || !nonempty(a.ja, 200) || !tiers.has(a.tier) ||
          (a.aliases !== undefined && (!Array.isArray(a.aliases) || a.aliases.length > 100 ||
            !a.aliases.every((alias) => nonempty(alias, 45))))) {
        return "Each answer needs an English word, Japanese translation, and a valid rarity. English words and aliases can be up to 45 characters.";
      }
    }
  }
  return "";
}

async function adminBank(request, env) {
  if (!env.ANSWER_BANK) return json({ error: "Live storage is not configured." }, 503);
  const bank = await readBank(request, env);
  if (request.method === "GET") return json({ revision: bank.revision, questions: JSON.parse(bank.questions) });
  if (request.method !== "PUT") return json({ error: "Method not allowed." }, 405);
  if (request.headers.get("Origin") !== new URL(request.url).origin ||
      !request.headers.get("Content-Type")?.startsWith("application/json")) {
    return json({ error: "Publish from the game editor." }, 403);
  }

  const reader = request.body?.getReader();
  if (!reader) return json({ error: "Missing question list." }, 400);
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > maxBankBytes) {
      await reader.cancel();
      return json({ error: "The question list is too large." }, 413);
    }
    text += decoder.decode(value, { stream: true });
  }
  let input;
  try {
    input = JSON.parse(text + decoder.decode());
  } catch {
    return json({ error: "Invalid question list." }, 400);
  }
  const conflict = () => json({ error: "Someone published a newer list. Reload the live list before retrying." }, 409);
  if (input?.revision !== bank.revision) return conflict();
  const error = validateBank(input.questions, JSON.parse(bank.questions));
  if (error) return json({ error }, 400);
  const revision = crypto.randomUUID();
  const questions = JSON.stringify(input.questions);
  const result = bank.stored
    ? await env.ANSWER_BANK.prepare("UPDATE answer_bank SET revision = ?, questions = ? WHERE id = 1 AND revision = ?")
      .bind(revision, questions, bank.revision).run()
    : await env.ANSWER_BANK.prepare("INSERT OR IGNORE INTO answer_bank (id, revision, questions) VALUES (1, ?, ?)")
      .bind(revision, questions).run();
  return result.meta.changes === 1 ? json({ revision }) : conflict();
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname === bankPath && request.method === "GET") {
        const bank = await readBank(request, env);
        return new Response(bank.questions, { headers: {
          ...noCache, "Content-Type": "application/json", "X-Kerama-Live": "1"
        } });
      }
      if (["/editor", "/editor.html"].includes(url.pathname) && env.ACCESS_AUD) {
        return Response.redirect(new URL("/admin/editor", url), 302);
      }
      if (url.pathname.startsWith("/admin/")) {
        if (!env.ACCESS_TEAM || !env.ACCESS_AUD || !env.ADMIN_EMAIL || !env.ANSWER_BANK) {
          return json({ error: "Live admin setup is incomplete." }, 503);
        }
        if (!await isAdmin(request, env)) return json({ error: "Teacher sign-in required." }, 401);
        if (url.pathname === "/admin/api/questions") return await adminBank(request, env);
        if (url.pathname === "/admin/editor") return asset(request, env, "/editor");
        if (url.pathname === "/admin/play") return asset(request, env, "/");
        return json({ error: "Page not found." }, 404);
      }
      return env.ASSETS.fetch(request);
    } catch (error) {
      console.error("Answer bank request failed", error);
      return json({ error: "The answer bank is temporarily unavailable." }, 503);
    }
  }
};
