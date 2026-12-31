// Token Keeper 后端公共模块（check / vault 共用）
export function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}
export function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
export async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
}
// 通用多令牌：ACCESS_TOKENS（逗号分隔，可多条单独作废）
// 兼容旧变量名 ACCESS_TOKEN / ACCESS_TOKEN_HOU
export function validAccessTokens(env) {
  const list = [];
  if (env.ACCESS_TOKENS) list.push(...String(env.ACCESS_TOKENS).split(",").map(s => s.trim()).filter(Boolean));
  if (env.ACCESS_TOKEN) list.push(env.ACCESS_TOKEN);
  if (env.ACCESS_TOKEN_HOU) list.push(env.ACCESS_TOKEN_HOU);
  return [...new Set(list)];
}
export function accessTokenOk(request, env) {
  const given = request.headers.get("x-access-token") || "";
  return validAccessTokens(env).some(t => safeEqual(given, t));
}

// 认证失败限流：同一 IP 10 分钟内失败 20 次后返回 429（KV 计数，带 TTL）
export async function authRateLimited(env, request) {
  if (!env.VAULT_KV) return false;
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  const n = Number(await env.VAULT_KV.get("authfail:" + ip)) || 0;
  return n >= 20;
}
export async function recordAuthFailure(env, request) {
  if (!env.VAULT_KV) return;
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  const key = "authfail:" + ip;
  const n = (Number(await env.VAULT_KV.get(key)) || 0) + 1;
  await env.VAULT_KV.put(key, String(n), { expirationTtl: 600 });
}

export async function clearAuthFailures(env, request) {
  if (!env.VAULT_KV) return;
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  await env.VAULT_KV.delete("authfail:" + ip);
}
