// Token Keeper 共享保险库同步（Cloudflare KV）
// 服务端只存密文：保险库在浏览器里用统一主密码加密后上传，
// KV 里是 { salt, authHash, blob(密文), version }，没有主密码解不开。
// 访问控制两层：检测代理令牌（ACCESS_TOKEN / ACCESS_TOKEN_HOU）+ 保险库认证值
// （由主密码派生、与加密密钥分离，服务端只存其 SHA-256）。
// 待加入队列 pending：助手/同伴添加的不带 Key 卡片，解锁时客户端合并。

import { json, safeEqual, sha256Hex, accessTokenOk, authRateLimited, recordAuthFailure, clearAuthFailures } from "./_shared.js";

async function authOk(rec, auth) {
  if (!auth) return false;
  const h = await sha256Hex(auth);
  if (safeEqual(h, rec.authHash)) return true;
  return (rec.members || []).some(m => safeEqual(h, m.authHash));
}
export async function handleVaultApi(request, env, url) {
  const path = url.pathname;
  if (!path.startsWith("/api/vault") && path !== "/api/pending") return null;
  if (!env.VAULT_KV) return json({ error: "服务端未配置 KV，同步已禁用" }, 503);

  if (path === "/api/vault/meta" && request.method === "GET") {
    const rec = await env.VAULT_KV.get("vault", "json");
    return json(rec
      ? { exists: true, salt: rec.salt, version: rec.version, updatedAt: rec.updatedAt, iterations: rec.iterations || 210000, members: (rec.members || []).map(m => ({name:m.name, salt:m.salt, iterations:m.iterations, wrapped:m.wrapped, role:m.role})) }
      : { exists: false });
  }

  // 日常使用只认统一主密码派生的认证值，像普通网站账号密码登录一样；
  // 只有「第一次建库」和「助手往待加入队列加卡」需要访问令牌（防陌生人抢先建库）。
  const needsToken = (path === "/api/vault/init") ||
    (path === "/api/pending" && request.method === "POST");
  if (needsToken && !accessTokenOk(request, env)) {
    if (await authRateLimited(env, request)) return json({ error: "尝试次数过多，请 10 分钟后再试" }, 429);
    await recordAuthFailure(env, request);
    return json({ error: "访问令牌不对" }, 401);
  }

  if (path === "/api/pending") {
    if (request.method === "GET" || request.method === "DELETE") {
      const rec = await env.VAULT_KV.get("vault", "json");
      const auth = request.headers.get("x-vault-auth") || "";
      if (!rec || !(await authOk(rec, auth))) {
        if (await authRateLimited(env, request)) return json({ error: "尝试次数过多，请 10 分钟后再试" }, 429);
        await recordAuthFailure(env, request);
        return json({ error: "主密码不对" }, 401);
      }
    }
    if (request.method === "GET") {
      const list = (await env.VAULT_KV.get("pending", "json")) || [];
      return json({ pending: list });
    }
    if (request.method === "POST") {
      let payload;
      try { payload = await request.json(); } catch { return json({ error: "请求格式不对" }, 400); }
      const cards = Array.isArray(payload.cards) ? payload.cards.slice(0, 50) : [];
      const clean = cards.map(c => {
        const { apiKey, ...rest } = c || {};
        return { ...rest, _pendingId: crypto.randomUUID() };
      }).filter(c => c && c.name);
      const list = (await env.VAULT_KV.get("pending", "json")) || [];
      const next = [...list, ...clean].slice(-200);
      await env.VAULT_KV.put("pending", JSON.stringify(next));
      return json({ ok: true, pending: next.length });
    }
    if (request.method === "DELETE") {
      // 按 ID 确认删除：只删客户端已合并的那批，期间新加入的不丢
      let payload = {};
      try { payload = await request.json(); } catch {}
      const ids = Array.isArray(payload.ids) ? payload.ids : null;
      if (!ids) { await env.VAULT_KV.delete("pending"); return json({ ok: true }); }
      const list = (await env.VAULT_KV.get("pending", "json")) || [];
      const next = list.filter(c => !ids.includes(c._pendingId));
      if (next.length) await env.VAULT_KV.put("pending", JSON.stringify(next));
      else await env.VAULT_KV.delete("pending");
      return json({ ok: true, pending: next.length });
    }
    return json({ error: "方法不允许" }, 405);
  }

  if (path === "/api/vault/init" && request.method === "POST") {
    const existing = await env.VAULT_KV.get("vault", "json");
    if (existing) return json({ error: "共享保险库已存在，请直接解锁", version: existing.version }, 409);
    let payload;
    try { payload = await request.json(); } catch { return json({ error: "请求格式不对" }, 400); }
    if (!payload.salt || !payload.authHash || !payload.blob)
      return json({ error: "缺少 salt/authHash/blob" }, 400);
    const rec = { salt: payload.salt, authHash: payload.authHash, blob: payload.blob, iterations: payload.iterations || 600000, members: payload.members || [],
                  version: 1, updatedAt: new Date().toISOString() };
    await env.VAULT_KV.put("vault", JSON.stringify(rec));
    return json({ ok: true, version: 1 });
  }

  if (path === "/api/vault" && (request.method === "GET" || request.method === "PUT")) {
    const rec = await env.VAULT_KV.get("vault", "json");
    if (!rec) return json({ error: "共享保险库还不存在" }, 404);
    const auth = request.headers.get("x-vault-auth") || "";
    if (!(await authOk(rec, auth))) {
      if (await authRateLimited(env, request)) return json({ error: "尝试次数过多，请 10 分钟后再试" }, 429);
      await recordAuthFailure(env, request);
      return json({ error: "主密码不对" }, 401);
    }
    if (request.method === "GET") {
      await clearAuthFailures(env, request);
      return json({ blob: rec.blob, salt: rec.salt, version: rec.version, updatedAt: rec.updatedAt }); }
    let payload;
    try { payload = await request.json(); } catch { return json({ error: "请求格式不对" }, 400); }
    if (!payload.blob) return json({ error: "缺少 blob" }, 400);
    if (payload.baseVersion !== rec.version)
      return json({ error: "云端已有更新版本", version: rec.version }, 409);
    const next = { ...rec, blob: payload.blob, version: rec.version + 1,
                   ...(payload.newAuthHash ? { authHash: payload.newAuthHash, iterations: payload.iterations || rec.iterations, ...(payload.newSalt ? { salt: payload.newSalt } : {}) } : {}),
                   ...(Array.isArray(payload.members) ? { members: payload.members.map(m => { const old=(rec.members||[]).find(x=>x.name===m.name); return m.authHash ? m : {...old, ...m, authHash: old && old.authHash}; }) } : {}),
                   updatedAt: new Date().toISOString() };
    await env.VAULT_KV.put("vault", JSON.stringify(next));
    return json({ ok: true, version: next.version });
  }

  return json({ error: "接口不存在" }, 404);
}
