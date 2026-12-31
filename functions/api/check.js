// Token Keeper 检测代理（Cloudflare Pages Function）
//
// 作用：浏览器直连各家 API 常被 CORS 拦截，这个函数在服务端转发检测请求。
// 安全设计：
//   1. 必须配置 ACCESS_TOKEN 密钥，否则代理直接禁用（503），不会变成公开开放代理。
//   2. 只允许 https、只允许 GET/POST、只转发白名单请求头。
//   3. 拦截 localhost / 内网 / 云元数据等地址，防 SSRF；不跟随重定向。
//   4. 可选 ALLOWED_HOSTS 环境变量（逗号分隔的域名后缀），设置后只允许转发到这些域名。
//   5. 不存储、不记录任何 Key 和请求内容；响应只回状态码和截断后的正文。

const ALLOWED_HEADERS = ["authorization", "x-api-key", "x-goog-api-key", "anthropic-version", "content-type"];

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function isPrivateIPv4(host) {
  const m = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return (
    a === 0 || a === 10 || a === 127 ||          // 本机 / 内网
    (a === 169 && b === 254) ||                    // 链路本地（含云元数据 169.254.169.254）
    (a === 172 && b >= 16 && b <= 31) ||           // 内网
    (a === 192 && b === 168) ||                    // 内网
    (a === 198 && (b === 18 || b === 19)) ||       // 基准测试保留段
    a >= 224                                       // 组播 / 保留
  );
}

function isBlockedHost(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) return true;
  if (isPrivateIPv4(host)) return true;
  if (host.includes(":")) { // IPv6
    if (host === "::1" || host === "::") return true;
    if (/^fe[89ab]/.test(host)) return true;       // 链路本地 fe80::/10
    if (/^f[cd]/.test(host)) return true;          // 唯一本地 fc00::/7
    const mapped = host.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped && isPrivateIPv4(mapped[1])) return true;
  }
  return false;
}

export async function onRequestPost(context) {
  const { request, env } = context;

  // 支持多条令牌：ACCESS_TOKEN（站长）+ ACCESS_TOKEN_HOU（侯哥专属，可单独作废）
  const validTokens = [env.ACCESS_TOKEN, env.ACCESS_TOKEN_HOU].filter(Boolean);
  if (!validTokens.length) {
    return json({ error: "服务器未配置 ACCESS_TOKEN，检测代理已禁用。请在 Cloudflare 项目设置里添加该密钥。" }, 503);
  }
  const given = request.headers.get("x-access-token") || "";
  let authorized = validTokens.some(t => safeEqual(given, t));
  if (!authorized && env.VAULT_KV) {
    // 已用统一主密码解锁共享保险库的人，凭保险库认证值即可检测，不用再填令牌
    const rec = await env.VAULT_KV.get("vault", "json");
    const auth = request.headers.get("x-vault-auth") || "";
    if (rec && auth && safeEqual(await sha256Hex(auth), rec.authHash)) authorized = true;
  }
  if (!authorized) {
    return json({ error: "未授权：请先用主密码解锁共享保险库" }, 401);
  }

  let payload;
  try {
    payload = await request.json();
  } catch {
    return json({ error: "请求格式不对" }, 400);
  }

  const { url, method = "GET", headers = {}, body = null } = payload || {};
  if (typeof url !== "string" || url.length > 2048 || !["GET", "POST"].includes(method)) {
    return json({ error: "只允许 GET/POST 检测请求" }, 400);
  }
  if (body !== null && (typeof body !== "string" || body.length > 10000)) {
    return json({ error: "请求体过大" }, 400);
  }

  let target;
  try {
    target = new URL(url);
  } catch {
    return json({ error: "目标地址不对" }, 400);
  }
  if (target.protocol !== "https:" || target.username || target.password) {
    return json({ error: "只允许 https 目标地址" }, 400);
  }
  if (isBlockedHost(target.hostname)) {
    return json({ error: "目标地址被拦截（内网/本机地址不允许转发）" }, 400);
  }
  if (env.ALLOWED_HOSTS) {
    const allowed = env.ALLOWED_HOSTS.split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
    const host = target.hostname.toLowerCase();
    if (!allowed.some(suffix => host === suffix || host.endsWith("." + suffix))) {
      return json({ error: "目标域名不在 ALLOWED_HOSTS 白名单内" }, 400);
    }
  }

  const forwardHeaders = {};
  for (const [k, v] of Object.entries(headers || {})) {
    if (ALLOWED_HEADERS.includes(k.toLowerCase()) && typeof v === "string" && v.length <= 4096) {
      forwardHeaders[k] = v;
    }
  }

  try {
    const res = await fetch(target.toString(), {
      method,
      headers: forwardHeaders,
      body: method === "POST" ? body : undefined,
      redirect: "manual",
      signal: AbortSignal.timeout(15000),
    });
    // 流式读取并截断，避免上游返回超大正文把内存吃满
    let text = "";
    if (res.body) {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      while (text.length < 200000) {
        const { done, value } = await reader.read();
        if (done) break;
        text += decoder.decode(value, { stream: true });
      }
      try { await reader.cancel(); } catch {}
      text = text.slice(0, 200000);
    }
    return json({ status: res.status, body: text });
  } catch (e) {
    return json({ error: "转发失败：" + (e && e.name === "TimeoutError" ? "目标接口超时" : "目标接口连不上") }, 502);
  }
}
