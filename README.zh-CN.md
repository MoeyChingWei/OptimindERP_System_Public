# OptiMind ERP 门户

[English](README.md) · **简体中文** · [Bahasa Melayu](README.ms.md)

OptiMind 是一个毕业设计（FYP）项目，把采购、供应商履约、财务和部门预算管理整合到同一个 Web 应用。系统追踪从提出采购申请、审批、交付到发票审核和付款的完整流程。

[快速启动](#快速启动) · [可选集成](#可选集成) · [项目文档](#项目文档) · [下载 ZIP](https://github.com/MoeyChingWei/OptimindERP_System_Public/archive/refs/heads/main.zip)

## 主要功能

- **采购和供应商履约** — 创建和审批采购申请及订单，追踪供应商交付、收货单（GRN）、差异、库存和预留量。
- **财务和预算** — 审核供应商发票、处理付款、管理税务规则，跟踪分配、支出和预留金额。部门可以申请预算调整并查看历史支出。
- **AI 助手** — 支持流式聊天，以及采购、数据分析、审批、供应商和文档相关的 Agent。可按需启用图片分析和 AI 预算预测。
- **管理和报表** — 管理用户、角色和部门，查看审计日志和站内通知，并导出 PDF、Excel、CSV 或 JSON。

## 快速启动

### 1. 安装依赖

需要 Node.js 24 LTS、npm 10+、PostgreSQL 14+ 和 Git。Node.js 20.19+ 或 22.12+ 也符合最低要求。

```sh
git clone https://github.com/MoeyChingWei/OptimindERP_System_Public.git
cd OptimindERP_System_Public
npm --prefix backend ci
npm --prefix client ci
```

后端会下载生成 PDF 所需的浏览器。如果下载受阻，在安装依赖和启动后端前，把 `PUPPETEER_EXECUTABLE_PATH` 设置为已安装 Chrome 的完整可执行文件路径。

### 2. 创建数据库并复制配置

启动 PostgreSQL，用 pgAdmin 或 `psql` 创建名为 `optimind_erp` 的空数据库，然后从仓库根目录运行以下命令。

**Windows PowerShell**

```powershell
Copy-Item backend/.env.example backend/.env
Copy-Item client/.env.example client/.env
```

**macOS 和 Linux**

```sh
cp backend/.env.example backend/.env
cp client/.env.example client/.env
```

编辑 `backend/.env`，把示例值换成自己的 PostgreSQL 凭据和管理员资料。

```dotenv
DATABASE_URL="postgresql://postgres:<db-password>@localhost:5432/optimind_erp?schema=public"
SUPER_ADMIN_EMAIL="admin@example.com"
SUPER_ADMIN_PASSWORD="<your-admin-password>"
SUPER_ADMIN_NAME="Super Admin"
```

AI、Google 和邮件凭据可留成 `""`，核心 ERP 仍可运行。请把私密 API key 和密码放在 `backend/.env`。Git 会忽略两个本机 `.env` 文件。

### 3. 初始化数据库和管理员

确认 `DATABASE_URL` 指向**刚创建的空数据库**，再执行命令生成 Prisma Client、创建表结构并设置管理员账号。

```sh
cd backend
npm run prisma:generate
npx prisma db push
npm run admin:create
cd ..
```

### 4. 启动系统

从仓库根目录打开两个终端，各运行一条命令。

```sh
npm --prefix backend run dev
```

```sh
npm --prefix client start
```

打开 [localhost:3000](http://localhost:3000)，用刚配置的管理员邮箱和密码登录。后端运行在 `4000` 端口。要体验多人审批流程，可在管理区创建用户并分配角色。

**切换系统语言。** 登录后点击右上角的地球图标，选择 English、简体中文或 Bahasa Malaysia。系统会保存语言偏好。

## 可选集成

按需填入自己的凭据。下表的设置写在 `backend/.env`，前端 site key 单独写在 `client/.env`。凭据文件的相对路径从 `backend/` 开始，例如 `secrets/google-oauth-client.json`。修改后重启对应的开发服务器。

| 功能 | 配置方法 |
| --- | --- |
| DeepSeek 聊天和多 Agent | 在 `backend/.env` 填写 `DEEPSEEK_API_KEY`，也可选填 `DEEPSEEK_MODEL`。 |
| Claude 适配器 | 使用适配器时，在 `backend/.env` 填写 `CLAUDE_API_KEY`。 |
| OpenAI 图片分析 | 设置 `VISION_PROVIDER=openai` 和 `OPENAI_API_KEY`。通过 `VISION_MODEL` 选择个人账号可用的模型。 |
| Google Cloud Vision | 设置 `VISION_PROVIDER=google`。填写 `GOOGLE_VISION_API_KEY`，或在 `GOOGLE_APPLICATION_CREDENTIALS` 中填入服务账号 JSON 的路径。 |
| Gmail 标签 | 启用 Gmail API，将 OAuth client JSON 放在 `backend/secrets/`，通过 `GOOGLE_OAUTH_CLIENT_FILE` 指定路径，并登记回调地址 `http://localhost:4000/api/gmail/oauth/callback`。之后在系统设置里连接 Gmail。 |
| reCAPTCHA v2 | 在 `client/.env` 填写公开的 `REACT_APP_RECAPTCHA_SITE_KEY`，并在 `backend/.env` 填写配对的 `RECAPTCHA_SECRET`，用于找回密码时的验证。 |
| SMTP 邮件 | 在 `backend/.env` 设置 `SMTP_HOST`、`SMTP_PORT`、`SMTP_SECURE`、`SMTP_USER`、`SMTP_PASS` 和 `SMTP_FROM`。 |

完整字段可在[后端配置模板](backend/.env.example)和[前端配置模板](client/.env.example)查阅。OAuth JSON 和 token 可存放在 Git 忽略的 `backend/secrets/` 文件夹。

## 构建和测试

```sh
npm --prefix client run build
npm --prefix client test
npm --prefix backend test
```

后端测试需要独立的 PostgreSQL 数据库。临时把 `DATABASE_URL` 指向空测试库，在 `backend/` 内执行 `npx prisma db push`。完成后还原开发库的 `DATABASE_URL`，并在 `backend/.env` 设置 `TEST_DATABASE_URL`。参见[测试数据库模板](backend/.env.test.example)。

## 项目文档

前端使用 React、TypeScript、Ant Design 和 Webpack。后端以 Express 提供 API，通过 Prisma 访问 PostgreSQL。界面翻译由 i18next 管理。

- [文档索引](DOCS-INDEX.md)
- [系统图](Diagram/README.md)
- [AI Agent 指南](docs/03-features/ai-agents/MULTI_AGENT_SYSTEM.md)
- [多语言指南](docs/03-features/i18n/i18n-usage-guide.md)

此仓库用于毕业设计的本地评估与开发。在共享环境使用前，请检查身份验证和管理员权限。

## 许可

本项目尚未添加单独的开源许可证。对外重新分发或用于商业用途前，请联系项目所有者。
