<div align="center">

# 🗝️ Token Keeper · 额度管家

**把散落各处的免费 / 付费 API Token 管起来——哪些还能用、哪些已失效、哪些快过期，一眼看清。**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Cloudflare](https://img.shields.io/badge/Deploy-Cloudflare-F38020?logo=cloudflare&logoColor=white)](https://workers.cloudflare.com/)
[![Single File](https://img.shields.io/badge/Frontend-Single%20HTML-blue)](#快速开始)
[![Encrypted](https://img.shields.io/badge/Vault-AES--256--GCM-green)](#安全模型)

[快速开始](#快速开始) · [功能](#功能) · [部署](#部署到-cloudflare) · [安全模型](#安全模型) · [法律声明](#法律声明) · [English](#english)

</div>

> **自己部署、自己保管。** 这不是一个让你把 API Key 粘到别人服务器上的网站。
> 保险库用主密码在浏览器里加密，云端数据库只存密文；没有主密码，谁都解不开。

## 界面预览

<p align="center">
  <img src="docs/screenshot-pc.jpg" alt="PC 端界面" width="68%">
  <img src="docs/screenshot-mobile.jpg" alt="手机端界面" width="28%">
</p>
<p align="center"><sub>左：PC 端 · 右：手机端（均为演示数据）</sub></p>
<p align="center">
  <img src="docs/screenshot-add.jpg" alt="添加 Token" width="48%">
  <img src="docs/screenshot-models.jpg" alt="选择模型测试" width="48%">
</p>
<p align="center"><sub>左：添加 Token · 右：选择模型测试</sub></p>

## 功能

<table align="center">
  <tr>
    <td align="center" width="50%" valign="top">
      <h2>🃏</h2>
      <h4>一卡一 Token</h4>
      <sub>服务商 · 接口 · Key 遮蔽显示<br>模型 · 免费/付费 · 额度 · 到期日</sub>
      <br><br>
    </td>
    <td align="center" width="50%" valign="top">
      <h2>🚦</h2>
      <h4>状态分得清</h4>
      <sub>可用 / 用完 / 失效 / 过期 / 限流<br>429 看原文区分，不误判</sub>
      <br><br>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%" valign="top">
      <h2>🔍</h2>
      <h4>两档检测</h4>
      <sub>查模型列表不花额度<br>实测 1 token 结果最准</sub>
      <br><br>
    </td>
    <td align="center" width="50%" valign="top">
      <h2>🧩</h2>
      <h4>选模型测试</h4>
      <sub>拉取全部可用模型<br>点选即设为测试模型并实测</sub>
      <br><br>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%" valign="top">
      <h2>👥</h2>
      <h4>共享保险库</h4>
      <sub>统一主密码加密同步<br>换浏览器输密码即用</sub>
      <br><br>
    </td>
    <td align="center" width="50%" valign="top">
      <h2>⚡</h2>
      <h4>批量测活</h4>
      <sub>全部测活 / 只重测异常<br>添加副本一键复制</sub>
      <br><br>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%" valign="top">
      <h2>🗂️</h2>
      <h4>排序筛选</h4>
      <sub>七种排序任选<br>搜索名称 / 标签 / 备注 / 接口</sub>
      <br><br>
    </td>
    <td align="center" width="50%" valign="top">
      <h2>🎨</h2>
      <h4>细节拉满</h4>
      <sub>浅色/深色 · 中英切换<br>到期高亮 · 加密备份</sub>
      <br><br>
    </td>
  </tr>
</table>

<p align="center">预置模板：AMD Token Factory · DeepSeek · 通义千问 · 智谱 GLM · 硅基流动 · OpenRouter · OpenAI · Anthropic · Gemini · 任意 OpenAI 兼容接口。</p>

## 快速开始

零安装，下载 `index.html` 双击打开即可；或起本地服务（浏览器支持最完整）：

```bash
python3 -m http.server 8765   # 打开 http://localhost:8765
```

先点「先看演示数据」逛一圈，正式用时设置主密码添加你的 Token。

## 部署到 Cloudflare

部署后得到自己的网址，手机电脑都能打开；检测经自己的域名转发，不再被浏览器跨域（CORS）拦截。免费额度足够个人使用。

1. **准备访问令牌**：一串长随机字符（32 位以上），保护检测代理不被别人当免费跳板；未设置时代理自动禁用
2. **部署代码**：Cloudflare 控制台 → Workers & Pages → Create → Pages → Connect to Git 选本仓库，构建命令留空、输出目录 `/`；或命令行 `wrangler pages deploy .`
3. **设置 Secret**：项目 Settings → Variables and Secrets 添加 `ACCESS_TOKEN`（可选 `ACCESS_TOKEN_HOU` 给第二个人单独令牌），重新部署生效
4. **绑域名**：Custom domains 填你的子域名，同账号域名 DNS 自动配好
5. **共享保险库（可选）**：创建 KV 命名空间并以变量名 `VAULT_KV` 绑定到项目；打开站点用统一主密码创建共享保险库（第一次填一次访问令牌防抢先建库，之后日常只用主密码）

> ⚠️ 不要把部署站公开给陌生人填 Key。分享的是**代码**，让每个人部署自己的。
> 建议再加一层 Cloudflare Access，只放行你自己的邮箱。

## 安全模型

- **加密**：主密码经 PBKDF2（210,000 次）派生密钥，AES-256-GCM 加密保险库；认证值与加密密钥分离派生，服务端只存其 SHA-256
- **云端只有密文**：KV 存加密 blob + salt + 版本号；Cloudflare 账号被看也解不开
- **检测代理**：必须带令牌或已解锁保险库的认证值；只转发 HTTPS、白名单请求头，拦截内网/本机/云元数据地址，不跟随重定向，不存储不记录 Key
- **待加入队列**：助手/脚本可经 `POST /api/pending` 添加不带 Key 的卡片，用户解锁时自动合并
- **已知取舍**：访问令牌存在浏览器本地；统一主密码泄露 = 全部 Key 泄露，请设长密码并定期导出加密备份

## 法律声明

- 本项目为开源工具，按 **MIT 许可证** 发布，按「现状」提供，不附带任何明示或默示担保；使用本工具造成的任何损失（包括但不限于额度消耗、账号封禁、数据丢失），由使用者自行承担
- 使用者须自行确保其 API Key 的获取与使用符合各服务商的服务条款及所在地区法律法规；本项目不提供、不贩卖任何 API Key 或额度，不鼓励绕过服务商的计费、限流与风控机制
- 「检测 / 实测」会向服务商接口发送真实请求并可能消耗极小额度，批量操作前请确认；请勿将本工具用于对第三方服务的滥用、攻击或未授权访问
- 本项目与文中提及的各服务商无任何隶属或背书关系，相关商标归其各自所有者所有
- 请勿把真实 Key、主密码、访问令牌提交到任何公开仓库或发给他人；因自行泄露造成的后果与本项目无关

## License

[MIT](LICENSE) © Token Keeper contributors

## English

**Token Keeper** manages your free / paid API tokens in one place: which still work, which died, which expire soon.

- One card per token with status (available / quota used up / key invalid / expired / rate limited), quota, reset cycle and expiry
- Two-tier checks: list models (free) or live-probe with 1 token; pick any model from the key's model list to test
- Shared encrypted vault synced via Cloudflare KV — one master password, any browser, ciphertext only on the server
- Batch check, duplicate card, rich sorting/filtering, light/dark theme, zh/en UI toggle
- Self-host on Cloudflare (free tier is enough) or just open the single `index.html` locally

Deploy: connect this repo to Cloudflare Pages (no build command, output `/`), set the `ACCESS_TOKEN`
secret, optionally bind a KV namespace as `VAULT_KV` for the shared vault, and attach your domain.
Never host a public instance for strangers to paste keys into — share the code, let everyone deploy their own.

Licensed under [MIT](LICENSE), provided "as is" without warranty. Ensure your API key usage complies
with each provider's terms and local laws; this project provides no keys or quota.
