import { test } from "node:test";
import assert from "node:assert";
import { safeEqual, sha256Hex, validAccessTokens } from "../functions/api/_shared.js";
import { isBlockedHost } from "../functions/api/check.js";
import { handleVaultApi } from "../functions/api/vault.js";

test("safeEqual", () => {
  assert.equal(safeEqual("abc", "abc"), true);
  assert.equal(safeEqual("abc", "abd"), false);
  assert.equal(safeEqual("abc", "abcd"), false);
});
test("sha256Hex known vector", async () => {
  assert.equal(await sha256Hex("abc"),
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});
test("validAccessTokens generic + legacy", () => {
  assert.deepEqual(validAccessTokens({ ACCESS_TOKENS: "a, b", ACCESS_TOKEN: "c" }), ["a", "b", "c"]);
  assert.deepEqual(validAccessTokens({}), []);
});
test("isBlockedHost SSRF guard", () => {
  for (const h of ["localhost", "x.local", "127.0.0.1", "10.0.0.1", "192.168.1.1",
                   "169.254.169.254", "::1", "fe80::1", "fd00::1", "::ffff:127.0.0.1"])
    assert.equal(isBlockedHost(h), true, h);
  for (const h of ["api.deepseek.com", "8.8.8.8", "developer.amd.com.cn"])
    assert.equal(isBlockedHost(h), false, h);
});
function mockKV() {
  const m = new Map();
  return { async get(k, t) { const v = m.get(k); return v == null ? null : (t === "json" ? JSON.parse(v) : v); },
           async put(k, v) { m.set(k, v); }, async delete(k) { m.delete(k); } };
}
test("pending: add strips key, delete by ids keeps new arrivals", async () => {
  const env = { VAULT_KV: mockKV(), ACCESS_TOKENS: "tok1" };
  const auth = "authvalue";
  await env.VAULT_KV.put("vault", JSON.stringify({ salt: "s", authHash: await sha256Hex(auth), blob: "b", version: 1 }));
  const post = (cards) => handleVaultApi(new Request("https://x/api/pending",
    { method: "POST", headers: { "x-access-token": "tok1" }, body: JSON.stringify({ cards }) }), env, new URL("https://x/api/pending"));
  await post([{ name: "A", apiKey: "secret" }]);
  const get = () => handleVaultApi(new Request("https://x/api/pending",
    { headers: { "x-vault-auth": auth } }), env, new URL("https://x/api/pending"));
  let list = (await (await get()).json()).pending;
  assert.equal(list.length, 1);
  assert.equal(list[0].apiKey, undefined);
  assert.ok(list[0]._pendingId);
  await post([{ name: "B" }]); // arrives after client read
  await handleVaultApi(new Request("https://x/api/pending",
    { method: "DELETE", headers: { "x-vault-auth": auth }, body: JSON.stringify({ ids: [list[0]._pendingId] }) }),
    env, new URL("https://x/api/pending"));
  list = (await (await get()).json()).pending;
  assert.deepEqual(list.map(c => c.name), ["B"]);
});
test("auth failure rate limit kicks in at 20", async () => {
  const env = { VAULT_KV: mockKV(), ACCESS_TOKENS: "tok1" };
  await env.VAULT_KV.put("vault", JSON.stringify({ salt: "s", authHash: "x", blob: "b", version: 1 }));
  let last;
  for (let i = 0; i < 22; i++) {
    last = await handleVaultApi(new Request("https://x/api/vault",
      { headers: { "x-vault-auth": "wrong", "cf-connecting-ip": "1.2.3.4" } }),
      env, new URL("https://x/api/vault"));
  }
  assert.equal(last.status, 429);
});
test("member auth works, revoked member rejected", async () => {
  const env = { VAULT_KV: mockKV(), ACCESS_TOKENS: "tok1" };
  const memberAuth = "member-auth-value";
  await env.VAULT_KV.put("vault", JSON.stringify({ salt: "s", authHash: "legacy", blob: "b", version: 1,
    members: [{ name: "侯哥", salt: "ms", iterations: 600000, wrapped: { iv: "i", data: "d" }, authHash: await sha256Hex(memberAuth) }] }));
  const get = () => handleVaultApi(new Request("https://x/api/vault",
    { headers: { "x-vault-auth": memberAuth } }), env, new URL("https://x/api/vault"));
  assert.equal((await get()).status, 200);
  const rec = JSON.parse(await env.VAULT_KV.get("vault")); rec.members = [];
  await env.VAULT_KV.put("vault", JSON.stringify(rec));
  assert.equal((await get()).status, 401);
});
