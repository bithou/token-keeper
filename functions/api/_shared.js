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
