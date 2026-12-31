import { handleVaultApi } from "../vault.js";
export async function onRequest(context) {
  const { request, env } = context;
  return handleVaultApi(request, env, new URL(request.url));
}
