# Token Keeper · 额度管家

把散落在各处的免费 / 付费 API Token 管起来：哪些还能用、哪些已失效、哪些快过期，一眼看清。

> **自己部署、自己保管。** 这不是一个让你把 API Key 粘到别人服务器上的网站。
> 代码开源，部署到你自己的 Cloudflare；保险库用主密码在浏览器里加密，云端数据库只存密文。

## 功能（原型版）

- **每个 Token 一张卡**：服务商、Base URL、Key（遮蔽显示）、模型、免费/付费、总额度与剩余额度、重置周期（每天/每月/不重置）、到期日、来源链接、备注
- **状态分得清**：✅ 可用 / ❌ 额度用完 / ❌ Key 失效 / ❌ 已过期 / ⏳ 限流中 / ⚠️ 模型下线 / ❓ 未检测·无法判断
  - 限流和额度用完都返回 429，本工具会看错误内容区分，不会把限流误判成没额度
- **两档检测**
  - 「检测」：查模型列表，不花额度，只能证明 Key 有效
  - 「实测」：发一个 1 token 的最小请求，消耗极小额度，结果最准
  - OpenRouter 支持通过接口查真实余额；多数服务商不提供查余额接口，剩余量需手动记录，界面会老实标「未知」
- **到期提醒**：7 天内到期的卡片高亮，顶部统计一眼看到
- **标签与厂商筛选**：卡片可打标签（如「主力」「备用」），搜索覆盖名称/标签/备注/Base URL，工具栏可按厂商、状态筛选
- **批量测活**：「全部测活」一键测所有可检测的 Token；「重测异常/未测」只测状态异常或没测过的，省时间；勾选「对话实测 (1 token)」后批量走真实调用
- **浅色/深色模式**：一键切换，选择记在本地
- **预置模板**：AMD Token Factory、DeepSeek、通义千问、智谱 GLM、硅基流动、OpenRouter、OpenAI、Anthropic、Gemini，以及任意 OpenAI 兼容接口
- **加密存储**：主密码经 PBKDF2 派生密钥，AES-GCM 加密后存浏览器 localStorage；支持导出/导入加密备份
- **导入卡片清单**：可导入一份不含 Key 的 JSON 清单（名称、服务商、额度、到期日等）批量建卡，导入后逐张粘贴 Key；清单里即使带了 Key 字段也会被强制丢弃
- **演示模式**：不用设密码，先看假数据长什么样
- **共享保险库同步**（部署到 Cloudflare 后）：统一主密码加密的保险库密文存 Cloudflare KV，
  换任何浏览器输主密码就能同步同一份数据，多人共用同一主密码即可共同管理；
  日常只需主密码，访问令牌只在第一次建库时用一次（防陌生人抢先建库）
- **添加副本 / 选模型测试 / 多种排序**：一键复制卡片快速添加同类账号；
  拉取 Key 的可用模型列表选一个实测；可用优先、添加先后、字母、到期日等排序可选

## 快速开始

不需要安装任何东西：

1. 下载本仓库（或只下载 `index.html` 这一个文件）
2. 双击用浏览器打开 `index.html`
3. 第一次使用先点「先看演示数据」逛一圈；正式用时设置主密码，把你的 Token 一个个加进来

也可以起个本地服务（推荐，浏览器对 `http://localhost` 的支持最完整）：

```bash
cd token-vault
python3 -m http.server 8765
# 打开 http://localhost:8765
```

## 部署到 Cloudflare（绑定自己的域名）

部署后你会得到一个自己的网址（如 `https://tokens.你的域名.com`），手机电脑都能打开；
检测请求经你自己的域名转发，不再被浏览器跨域（CORS）拦截。Cloudflare Pages 免费额度足够个人使用。

先准备一个**访问令牌**：一串长随机字符（如用密码管理器生成 32 位以上）。它用来保护检测代理，
防止别人拿你的域名当免费转发跳板。没设置令牌时代理自动禁用。

### 方式 A：连 GitHub 自动部署（推荐，之后改代码自动上线）

1. 把本仓库推到你的 GitHub
2. Cloudflare 控制台 → Workers & Pages → Create → Pages → Connect to Git，选这个仓库
3. 构建设置：Framework preset 选 None，Build command 留空，Build output directory 填 `/`
4. 部署完成后进项目 Settings → Variables and Secrets，添加 **Secret**：`ACCESS_TOKEN` = 你准备的访问令牌（Production 和 Preview 都加），然后重新部署一次让它生效
5. 项目 Custom domains → Set up a custom domain，填你的子域名（如 `tokens.你的域名.com`）。
   域名如果托管在同一个 Cloudflare 账号，DNS 记录会自动加好；不在的话按提示去域名商加一条 CNAME
6. 打开你的域名，设主密码、导入/添加卡片；第一次点「检测」时把访问令牌填进去（只存在你的浏览器）

### 方式 B：命令行部署

```bash
npm install -g wrangler
wrangler login
cd token-vault
wrangler pages deploy . --project-name token-keeper
wrangler pages secret put ACCESS_TOKEN --project-name token-keeper
```

然后在 Cloudflare 控制台的项目 Custom domains 里绑定域名（同方式 A 第 5 步）。

### 部署后的安全模型（请看懂再部署）

- 保险库仍然只存在**你浏览器本地**并加密，Cloudflare 上不存你的 Key 和卡片
- 点「检测/实测」时，Key 会经你自己的域名转发到服务商接口——只在转发瞬间经过，不存储、不记录
- 检测代理有访问令牌保护、只允许 https、拦截内网/本机地址；可选在 `wrangler.toml` 里设置
  `ALLOWED_HOSTS` 把转发范围限制到你常用的服务商域名
- **强烈建议再加一层 Cloudflare Access**（Zero Trust → Access → Applications，只放行你自己的邮箱），
  这样陌生人连页面都打不开
- 不要把部署好的站点公开给陌生人填他们的 Key——那等于让别人的 Key 经过你的域名，
  既没人敢用，你也担责任。公开分享请分享代码，让对方自己部署

## 安全说明

- Key 只存在你自己的浏览器里，加密方式为 PBKDF2（21 万次迭代）+ AES-256-GCM
- 主密码忘了无法找回——这是加密的代价，请记牢并定期「导出加密备份」
- 备份文件本身也是加密的，没有主密码打不开，可以放心存网盘
- **永远不要把你的 Key、备份文件提交到 Git 仓库**（`.gitignore` 已默认忽略备份文件）
- 本工具没有后端、没有统计、没有任何数据上报

## 已知限制

- **浏览器跨域（CORS）**：本地双击打开时直连各家接口，部分服务商会被浏览器拦截，状态会标为「无法判断」——这不代表 Key 失效。部署到 Cloudflare 后经自己的域名转发，没有这个问题。
- **查余额**：除 OpenRouter 等少数服务商外，多数没有公开查余额接口，剩余额度靠手动维护。
- 数据存在单个浏览器里，换浏览器/清缓存前请先导出备份。

## 路线图

- [x] Cloudflare Pages 部署（绑定自己的域名，检测经自己的域名转发，解决 CORS）
- [ ] Docker 自托管版；定时自动检测 + 到期通知
- [ ] 更多服务商余额查询适配
- [ ] 浏览器通知 / 邮件提醒到期
- [ ] （远期）统一网关模式：一个入口自动在多个 Token 间切换——涉及各服务商条款，需谨慎设计

## 参与贡献

欢迎提 Issue 和 PR，尤其是新的服务商模板（Base URL + 测试模型 + 认证方式即可）。
提交前请确认代码里没有任何真实 Key。

## License

MIT


## 共享保险库（Cloudflare KV）

部署时额外准备：

1. Cloudflare 控制台 → Storage & Databases → KV → 创建命名空间（如 `token-keeper-vault`）
2. 给 Worker/Pages 项目绑定 KV：变量名 `VAULT_KV`，选刚创建的命名空间
3. 设置 Secret `ACCESS_TOKEN`（长随机串）；可选 `ACCESS_TOKEN_HOU` 给第二个人单独令牌
4. 打开站点，第一次用统一主密码「创建共享保险库」（会要求填一次访问令牌），
   之后任何浏览器输主密码即可解锁同步；同伴用同一主密码共同管理

服务端 KV 里只有密文 blob、salt 和认证值哈希，没有主密码解不开。
助手/脚本添加新卡可走 `POST /api/pending`（带访问令牌、不带 Key），
用户下次解锁时自动合并进保险库。
