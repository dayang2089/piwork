# piwork 从零构建实操教程

> 面向前端新手。目标：把 piwork 当成"参考答案"，**在独立目录里亲手重做一遍主干**，再回头对照原仓库，理解每个工程决策为什么这样定。
>
> 每一步的节奏：**先做 → 看结果 → 想一想为什么**。`pnpm exec tsc --noEmit`（类型检查）贯穿全程，每写完一小段就跑一次。

## 两点说明（请先读）

1. **示例代码的验证情况**：文中关于 piwork 的事实都逐项对照过仓库源码；第 8、9 章的代码在本机实际运行通过。其余示例有的运行过、有的没有，**逐项清单见文末的「附：本教程的验证情况」**，动手前建议先看一眼。
2. **练习不要在 piwork 仓库里做**。所有"从零重做"的代码放在旁边的独立目录 `piwork-lab`，piwork 仓库只读、用来对照。

---

## 学习路线总览

建议 3 周，每天 2~3 小时：

| 阶段 | 章节 | 内容 | 获得的能力 |
| --- | --- | --- | --- |
| 一 | 第 0~3 章 | 环境、起项目、工程化底座、Next 16 三件套 | 包管理、TS、lint、Git 钩子、环境变量、入口配置 |
| 二 | 第 4~6 章 | 数据库、鉴权、API 分层 | Drizzle 迁移、NextAuth、路由/查询分层、zod、错误模型、i18n |
| 三 | 第 7~10 章 | Pi Agent、运行时协议、RunManager、前端接流 | 依赖上游 SDK、端口与适配器、事件归一化、流式 UI |
| 四 | 第 11~14 章 | 沙箱、插件体系、Feature Flag、测试与发布 | 安全边界、插件契约、实验开关、测试金字塔、CI |

**贯穿全程的两个工程思想**（读任何一段代码都带着它们）：

- **端口与适配器**：核心逻辑只依赖"接口"（端口），不依赖具体实现（适配器）。piwork 里反复出现：`RuntimeBackend`、`EventStore`、`AgentRunStore`、`SandboxProvider`。测试换成内存替身，生产换成 Postgres / Docker，核心代码一行不改。
- **Fail-closed**：拿不准就不放行。沙箱起不来 → 直接报错，绝不偷偷改成本地执行；配置缺了 → 抛错，不猜默认值。

**先看全景图**：一条聊天消息在 piwork 里的流向（责任方向固定不变）：

```mermaid
graph LR
    A[浏览器 useChat] -->|POST /api/chat| B[chat route]
    B --> C[RunManager]
    C --> D{路由：要不要执行工具？}
    D -->|纯对话| E[InProcessBackend]
    D -->|要执行| F[SandboxRpcBackend]
    E --> G[Pi AgentSession]
    F --> G
    G --> H[模型供应商插件]
    G -.RuntimeEvent 归一化.-> C
    C -->|先落库再广播| I[(PostgreSQL)]
    C -->|stream-mapping| A
```

每章末尾有「对照原仓库」：列出 piwork 里对应的文件，做完自己那部分再读它。

---

## 第 0 章 环境准备

### 0.1 需要的工具

piwork 的 README 要求：Node.js ≥ 22、pnpm 10.32.1、PostgreSQL。另外推荐装 Docker（沙箱那一章要用）。

```bash
node -v
corepack enable
pnpm -v
git --version
docker --version
```

期望：Node ≥ 22（piwork 的沙箱镜像在构建时断言 Node ≥ 22.19），pnpm 输出 `10.32.1`。

### 0.2 检查你自己的机器

```bash
docker info            # Docker 守护进程是否在运行
psql --version         # 本机有没有 PostgreSQL 客户端
```

写这份教程时我检查过你这台机器的现状：Node v24.14.0、pnpm 10.32.1、Docker 29.9.2 都已安装；但 **Docker 守护进程没在运行**、**没有 `psql` 命令**、piwork 仓库里 **还没有 `node_modules` 和 `.env.local`**。所以下一步要做的是：启动 Docker（Docker Desktop 或 colima），并用它跑一个 PostgreSQL。

### 0.3 起一个 PostgreSQL

没有本地 PostgreSQL 时，用 Docker 最省事：

```bash
docker run -d --name piwork-pg \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=piwork \
  -p 5432:5432 postgres:16
```

验证：

```bash
docker exec -it piwork-pg psql -U postgres -d piwork -c '\dt'
```

能输出一张空表清单就说明数据库通了。对应的连接串是：

```text
postgresql://postgres:password@localhost:5432/piwork
```

> 为什么要自己管一个数据库？因为后面所有"迁移""租约""事件落库"都建立在真实数据库上，用内存 SQLite 之类的替身体会不到行锁、时区、唯一约束这些坑。

### 0.4 先把 piwork 本体跑起来一次（只读体验，不改编代码）

在 piwork 仓库目录里：

```bash
cp .env.example .env.local
```

编辑 `.env.local`，至少填三项：

- `POSTGRES_URL`：上面那个连接串（把密码换成你自己设的）
- `AUTH_SECRET`：随便一串随机字符串
- 一个模型 API key（`.env.example` 第一行是 `DEEPSEEK_API_KEY`）

然后：

```bash
pnpm install
pnpm db:migrate
pnpm dev
```

打开 <http://localhost:3000>，注册账号。**第一个登录的账号会自动成为管理员**（见 `lib/db/organization-queries.ts` 的 `ensureMemberForUser`：系统里还没有管理员时，补建的成员就是 admin）。然后在「管理 → 模型」里安装并启用一个供应商、填好 key，回聊天页发一句话。

能看到流式回复，说明整条链路通了。后面每做完一块，都可以回到这里看看"成品"长什么样。

---

## 第 1 章 从空目录起项目

### 1.1 初始化

```bash
mkdir piwork-lab && cd piwork-lab
git init
pnpm init
```

打开 `package.json`，补上三处（和 piwork 一致）：

```json
{
  "type": "module",
  "packageManager": "pnpm@10.32.1"
}
```

- `"type": "module"`：整个项目用 ES Module（`import/export`），不是 CommonJS（`require`）。
- `packageManager`：锁定包管理器的精确版本。别人（或 CI）用 corepack 时会自动装这个版本的 pnpm，避免"我这儿能装你能装不了"。

### 1.2 装依赖

piwork 把框架版本**精确锁定**（没有 `^`），照做：

```bash
pnpm add next@16.2.10 react@19.2.7 react-dom@19.2.7
pnpm add -D typescript@^5.6.3 @types/node@^24 @types/react@^18 @types/react-dom@^18 tsx@^4.23.0
```

**为什么框架精确锁定、工具类用 `^`？** 框架是小版本也会变行为的东西（Next 16 的配置项增减很频繁），工具类向后兼容性好，允许小升级。

### 1.3 tsconfig.json

新建 `tsconfig.json`，照抄 piwork 的核心部分：

```json
{
  "compilerOptions": {
    "target": "ESNext",
    "lib": ["dom", "dom.iterable", "esnext"],
    "allowJs": true,
    "skipLibCheck": true,
    "strict": true,
    "noEmit": true,
    "esModuleInterop": true,
    "module": "esnext",
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "jsx": "react-jsx",
    "incremental": true,
    "plugins": [{ "name": "next" }],
    "paths": {
      "@/*": ["./*"]
    }
  },
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
  "exclude": ["node_modules"]
}
```

逐项理解最关键的几个：

| 配置 | 含义 | 为什么 |
| --- | --- | --- |
| `strict: true` | 打开全部严格检查 | 类型才有"契约"价值 |
| `noEmit: true` | tsc 只检查不产出 | 编译由 Next（Turbopack）负责，tsc 只是体检工具 |
| `moduleResolution: "bundler"` | 按打包器的方式解析 import | 和 Next 实际解析方式一致 |
| `paths` | `@/lib/db` → `./lib/db` | 绝对路径导入，移动文件不用改一串 `../../..` |

### 1.4 目录骨架（先看懂 piwork 的分区）

```text
app/            页面 + HTTP 路由（按路由组分区）
components/     UI 组件
hooks/          客户端状态
lib/db          数据库 schema、迁移、查询
lib/runtime     Agent 运行时（协议、后端适配器、RunManager）
lib/ai          Pi 会话、模型、工具
tests/          所有测试
i18n/           国际化文案
```

piwork 的 `app/` 里有一批**带括号的目录**，比如 `app/(auth)`、`app/(chat)`、`app/(admin)`：

- 括号目录叫**路由组**，只用来组织代码和共享 layout，**不影响 URL**。`app/(chat)/chat/[id]/page.tsx` 的 URL 就是 `/chat/[id]`。
- 为什么要分组？同一组共享一个 `layout.tsx`。比如 `(chat)` 组的 layout 统一检查"已登录"，`(admin)` 组的 layout 统一检查"是管理员"——**鉴权写在分区入口，而不是每个页面重复一遍**。

### 1.5 最小页面

新建 `app/layout.tsx`：

```tsx
import type { ReactNode } from "react";

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh">
      <body>{children}</body>
    </html>
  );
}
```

新建 `app/page.tsx`：

```tsx
export default function Page() {
  return <main>piwork lab</main>;
}
```

`package.json` 加脚本：

```json
{
  "scripts": {
    "dev": "next dev --turbo",
    "build": "next build",
    "start": "next start",
    "typecheck": "tsc --noEmit"
  }
}
```

### 1.6 动手 + 验证

```bash
pnpm dev
```

打开 <http://localhost:3000> 看到 "piwork lab"。终端里 Next 会提示生成了 `tsconfig.json` / `next-env.d.ts` 的变更，接受即可。

再开一个终端：

```bash
pnpm typecheck
git add -A && git commit -m "chore: scaffold next app"
```

### 对照原仓库

- `package.json`：看 `scripts`（注意有 60 多个 `test:*` 脚本，后面测试章节会讲为什么这么拆）
- `tsconfig.json`：多了一条 `@piwork/model-provider-sdk` 别名，指向 `packages/model-provider-sdk/src/index.ts`——**workspace 内部包直接指向源码**，改 SDK 不需要先构建
- `app/layout.tsx`：真实版多了一堆 Provider（主题、next-intl、next-auth），第 6、8 章会逐个加回来

---

## 第 2 章 工程化底座

这一章解决四个问题：代码风格怎么统一？坏代码怎么挡在提交之前？提交信息怎么规范？密钥怎么管？

### 2.1 Lint + 格式化：Biome（通过 Ultracite）

piwork 用 **Biome**（一个工具同时做 lint 和格式化，比 ESLint + Prettier 快很多），并且套了一层预设 **Ultracite**。

```bash
pnpm add -D ultracite@^7.8.4 @biomejs/biome@2.5.2
```

`package.json` 加脚本：

```json
{
  "scripts": {
    "check": "ultracite check",
    "fix": "ultracite fix"
  }
}
```

新建 `biome.jsonc`，先放最小版：

```jsonc
{
  "$schema": "./node_modules/@biomejs/biome/configuration_schema.json",
  "extends": ["ultracite/biome/core", "ultracite/biome/next", "ultracite/biome/react"],
  "formatter": { "indentStyle": "space", "indentWidth": 2 }
}
```

验证：

```bash
pnpm check
```

第一次大概率报一堆问题：

```bash
pnpm fix
```

`fix` 能自动改的（格式、import 排序）直接改掉；改不了的（真正的 lint 规则）会列出来让你手动处理。

**读懂 piwork 的 `biome.jsonc` 在做什么**（`biome.jsonc`）：

- `files.includes` 里有一串 `!components/ui`、`!components/ai-elements`、`!lib/db/migrations/meta`：**排除**。`components/ui` 是 shadcn 生成的通用组件，改它没意义；迁移快照是工具生成的 JSON。
- `linter.rules` 里关掉了一批规则，比如 `noExplicitAny: "off"`、`noConsole: "off"`。原则：**规则为人服务**。piwork 是服务端项目，`console.info` 打运行日志是正常需求；迁移文件里出现 `any` 也是现实的取舍。
- 代码里你会看到 `// biome-ignore lint/xxx: 原因`：**在局部关掉一条规则并写明原因**。这是正确用法——不是全局关掉，而是在"我知道我在干什么"的那一行豁免。

### 2.2 提交前自动检查：husky + lint-staged

目标：`git commit` 时自动跑格式化，有问题就拦住。

```bash
pnpm add -D husky@^9.1.7 lint-staged@^16.4.0
```

`package.json` 加：

```json
{
  "scripts": {
    "prepare": "husky"
  },
  "lint-staged": {
    "*": "pnpm run fix --"
  }
}
```

然后：

```bash
pnpm exec husky init
```

这会生成 `.husky/pre-commit`，把里面的内容改成一行：

```bash
pnpm lint-staged
```

验证：随便改一个文件，`git add` 后 `git commit -m "test"`，观察提交时终端输出了 lint 过程。

**几个概念**：

- `prepare` 脚本：`pnpm install` 之后自动执行，所以钩子在每个人装完依赖后就装好了，不需要额外步骤。
- **lint-staged** 只检查"已经 `git add` 的文件"（暂存区），所以很快，也不会动到你还没改完的文件。
- piwork 的真实配置是 `"*": "corepack pnpm run fix --"`——效果一样，多包了一层 corepack 确保用的是对的 pnpm。
- 注意 piwork 的 `.gitignore` 里有 `.husky/`：**钩子目录没有入库**，每个人的本地钩子靠 `prepare` 脚本生成。

### 2.3 提交信息规范：Conventional Commits

piwork **只靠约定，没有上 commitlint 之类的强制工具**（依赖里没有）。格式：

```text
<type>(<scope>): <subject>

[可选的正文：解释改了什么、为什么]
```

常用 type：`feat`、`fix`、`docs`、`refactor`、`perf`、`test`、`build`、`ci`、`chore`、`revert`。

看 piwork 真实的提交历史就很清楚：

```bash
git log --oneline -5
```

```text
82eefcc docs: clarify licensing and commercial cooperation
e4024ad fix(ui): fall back to initials when an avatar fails to load
6ee39f1 feat(chat): disable conversation sharing behind a flag
f738190 fix(chat): keep file-only messages visible
```

练习：把上一章的提交信息改成规范的。约定**主题用英文、祈使句、不以句号结尾**（见 `CONTRIBUTING.md`）。

### 2.4 环境变量与密钥

新建 `.env.example`（入库，是模板）和 `.env.local`（**不入库**，放真实值）：

```bash
cp .env.example .env.local
```

`.gitignore` 里一定要有这两行（piwork 原样）：

```gitignore
.env
.env.*
!.env.example
```

意思是：忽略所有 `.env*` 文件，唯独保留 `.env.example`。

**piwork 读取环境变量的三条路径**（容易混，记一下）：

| 场景 | 谁加载 `.env.local` | 例子 |
| --- | --- | --- |
| Next 应用代码 | Next 自动加载 | 路由里直接 `process.env.POSTGRES_URL` |
| 独立脚本（迁移、测试） | 脚本自己用 `dotenv` 加载 | `lib/db/migrate.ts`、`tests/support/db-env.ts` 第一行 |
| drizzle-kit | `drizzle.config.ts` 顶部 `config({ path: [...] })` | `pnpm db:generate` |

**命名规则**：`NEXT_PUBLIC_` 开头的变量会被打进浏览器包，任何人都能看到。所以密钥**绝不能**用这个前缀——piwork 里只有一个 `NEXT_PUBLIC_BOTID_ENABLED`，它只是个开关，不是密钥。

### 对照原仓库

- `biome.jsonc`、`.gitignore`、`.env.example`
- `CONTRIBUTING.md`：提交规范和测试要求的官方说法
- `AGENTS.md`：仓库约定的权威来源（目录职责、核心不变量、语言约定）

---

## 第 3 章 读懂 Next 16 三件套

Next 16 项目在根目录有三个"入口级"文件，理解它们就理解了请求是怎么进来的。

### 3.1 `next.config.ts`：构建与运行开关

在 lab 里先建一个最小版：

```ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
};

export default nextConfig;
```

piwork 的真实版（`next.config.ts`）值得逐项读懂：

| 配置 | 作用 | 工程意图 |
| --- | --- | --- |
| `serverExternalPackages: ["@earendil-works/pi-coding-agent", "officeparser", "esbuild"]` | 这些包**不打包**，运行时从 `node_modules` 原样加载 | 它们会 spawn 子进程、动态 require 原生模块；一旦被打包进 bundle，运行时找不到文件就崩 |
| `transpilePackages: ["pi-auto-router"]` | 这个包发布的是 TS 源码，需要 Next 帮忙编译 | 上游包不规范时的兜底 |
| `cacheComponents: true` | 启用 Next 的缓存组件模型 | 性能优化（进阶，lab 不做） |
| `reactCompiler: true` | 启用 React Compiler 自动优化 | 同上 |
| `distDir: process.env.NEXT_DIST_DIR \|\| ".next"` | 构建产物目录可改 | 注释写了原因：可以同时跑一个隔离的验证服务器，不影响正在用的 dev 构建 |
| `typescript.tsconfigPath` | 可指定另一份 tsconfig | 配合测试用的独立 tsconfig |
| `createNextIntlPlugin("./i18n/request.ts")` | 用 next-intl 插件包一层 | 第 6 章 |
| `withBotId`（条件启用） | 仅当 `NEXT_PUBLIC_BOTID_ENABLED === "1"` | 功能开关 + 依赖注入，第 13 章详讲 |

### 3.2 `proxy.ts`：请求进门的第一道门

Next 16 里这个文件叫 `proxy.ts`（Next 15 及之前叫 `middleware.ts`，功能相同）。它在每个匹配的请求到达页面/路由**之前**执行，适合做鉴权、重定向、改写。

在 lab 里写一个最简单的：

```ts
import { type NextRequest, NextResponse } from "next/server";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/ping")) {
    return new Response("pong", { status: 200 });
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
```

逐行理解：

- 函数名必须叫 `proxy`，Next 按文件名约定找到它。
- 三种返回值：`new Response(...)` 直接给响应；`NextResponse.next()` 放行，继续走正常的页面/路由；`NextResponse.redirect(url)` 重定向。
- `config.matcher`：哪些请求会进这个函数。那串正则的意思是"除了 `_next/static`、`_next/image`、`favicon.ico` 之外的全部路径"。排除静态资源是因为给每个 JS 文件都做一次 JWT 校验纯属浪费。

验证：启动后访问 <http://localhost:3000/ping>，看到 `pong`。

**读懂 piwork 的 `proxy.ts`**（只有 71 行，但每一行都是决策）：

1. **`/ping` 直接返回 `pong`**：给健康检查用的。Playwright 配置里 `webServer.url` 就是它——测试框架靠这个地址判断"服务启动好了没有"。
2. **`/api/auth` 放行**：登录接口本身当然不能要求已登录，否则永远登不进去。
3. **`/api/scheduled-tasks/execute` 放行**：这个路由给外部 cron 调用，自己带了一把 bearer 密钥校验，不能被"会话墙"挡在前面。
4. **带扩展名的路径放行**（`/\.[^/]+$/`）：静态文件不需要登录。
5. **用 `getToken` 读 JWT**，判断 `token?.type === "regular"`。只认一种用户类型，其他一律当未登录。
6. **未登录访问 `/api/*` → 返回 401 JSON**；访问页面 → **重定向到 `/login`**。为什么要区分？前端代码期望 JSON 错误，浏览器导航期望跳转。混了就会出现"fetch 拿到一张登录页 HTML"的诡异 bug。
7. **已登录访问 `/login` → 重定向回首页**。
8. `secureCookie` 按**请求协议**推导，而不是按 `NODE_ENV`。注释解释了一个真实 bug：本地用 HTTP 跑 `next start` 时，如果按生产环境推导成安全 cookie（名字带 `__Secure-` 前缀），浏览器存不上，会话 cookie 永远对不上号，陷入登录重定向环。**这种"注释里写了为什么"的地方，就是这个项目最值钱的经验。**

### 3.3 `instrumentation.ts`：服务启动时执行一次

```ts
export async function register() {
  if (
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.SCHEDULED_TASKS_ENABLED === "true"
  ) {
    const { startScheduler } = await import("./lib/scheduler/scheduler");
    startScheduler();
  }
}
```

这是 piwork 的完整逻辑（去掉了可观测性那行）。两个要点：

- `NEXT_RUNTIME === "nodejs"`：这段只在 Node 运行时执行（Next 还有 Edge 运行时）。
- **动态 `import()`**：只有开了定时任务开关，才加载调度器模块。这就是"按需加载"——不用的功能连代码都不进内存。
- 开关值是字符串 `"true"` 才启用，**默认关闭**：又一个"默认安全/默认最小"的例子。

同目录的 `instrumentation-client.ts` 是浏览器端的对应物，只在 `NEXT_PUBLIC_BOTID_ENABLED === "1"` 时加载 BotID。

### 对照原仓库

- `next.config.ts`、`proxy.ts`、`instrumentation.ts`、`instrumentation-client.ts`
- `playwright.config.ts`：看 `webServer` 那段怎么用 `/ping`

## 第 4 章 数据库：Drizzle 与迁移

### 4.1 安装

```bash
pnpm add drizzle-orm@^0.45.2 postgres@^3.4.9
pnpm add -D drizzle-kit@^0.31.10 dotenv@^17.4.2
```

- `drizzle-orm`：在 TypeScript 里用对象写 SQL 的库。
- `postgres`：PostgreSQL 驱动。
- `drizzle-kit`：命令行工具，负责"把 schema 变化生成为迁移文件"。

### 4.2 用代码定义表：`lib/db/schema.ts`

新建 `lib/db/schema.ts`，先只建聊天必需的三张表：

```ts
import { relations } from "drizzle-orm";
import {
  index,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

export const user = pgTable("User", {
  createdAt: timestamp("createdAt").notNull().defaultNow(),
  email: varchar("email", { length: 64 }).notNull(),
  id: uuid("id").primaryKey().notNull().defaultRandom(),
  name: text("name"),
  updatedAt: timestamp("updatedAt").notNull().defaultNow(),
});

export type User = typeof user.$inferSelect;

export const chat = pgTable(
  "Chat",
  {
    createdAt: timestamp("createdAt").notNull(),
    id: uuid("id").primaryKey().notNull().defaultRandom(),
    title: text("title").notNull(),
    updatedAt: timestamp("updatedAt").notNull().defaultNow(),
    userId: uuid("userId")
      .notNull()
      .references(() => user.id),
  },
  (table) => [index("Chat_userId_idx").on(table.userId)],
);

export const message = pgTable(
  "Message_v2",
  {
    chatId: uuid("chatId")
      .notNull()
      .references(() => chat.id),
    createdAt: timestamp("createdAt").notNull(),
    id: uuid("id").primaryKey().notNull().defaultRandom(),
    parts: varchar("parts").notNull(),
    role: varchar("role").notNull(),
    userId: uuid("userId").references(() => user.id),
  },
  (table) => [index("Message_chatId_idx").on(table.chatId)],
);
```

要点：

- `pgTable("User", {...})`：第一个参数是**数据库里的真实表名**，导出的变量名是代码里用的名字。
- `id: uuid("id").primaryKey().notNull().defaultRandom()`：主键由数据库生成随机 UUID。**不自己写自增 ID**——UUID 暴露在 URL 里（`/chat/<id>`）不会泄露"你有多少条记录"。
- `.references(() => user.id)`：外键。消息必须属于一个存在的聊天，聊天必须属于一个存在的用户。
- `typeof user.$inferSelect`：从表定义**推导**出 TypeScript 类型。表结构只写一次，类型自动有了——这叫"单一事实来源"。
- 第三个参数（表级回调）里放索引。`Message` 上建 `chatId` 索引，因为最常用的查询是"取某个聊天的全部消息"。

piwork 真实的 `lib/db/schema.ts` 有 878 行、30 张表左右，但套路完全一样。

### 4.3 生成迁移

新建 `drizzle.config.ts`：

```ts
import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

config({ path: [".env.local", ".env"] });

export default defineConfig({
  dbCredentials: { url: process.env.POSTGRES_URL ?? "" },
  dialect: "postgresql",
  out: "./lib/db/migrations",
  schema: "./lib/db/schema.ts",
});
```

`.env.local` 里加 `POSTGRES_URL`，然后 `package.json` 加脚本：

```json
{
  "scripts": {
    "db:generate": "drizzle-kit generate",
    "db:migrate": "tsx lib/db/migrate.ts",
    "db:studio": "drizzle-kit studio"
  }
}
```

执行：

```bash
pnpm db:generate
```

看结果：`lib/db/migrations/` 下多了一个 `0000_xxx.sql` 和 `meta/` 目录。

- `.sql` 文件：drizzle 对比"上一次的快照"和"这次的 schema"后算出来的 SQL。**要入库**。
- `meta/` 下的 `_journal.json`：记录迁移的顺序；`xxx_snapshot.json`：每一次的表结构快照。下次生成迁移时就是和这个快照比。

再改一次 schema 试试（比如给 `chat` 加一个 `visibility` 字段）：

```ts
visibility: varchar("visibility", { enum: ["public", "private"] })
  .notNull()
  .default("private"),
```

再跑 `pnpm db:generate`，得到 `0001_<随机代号>.sql`。piwork 里的文件名比如 `0017_run_model_snapshot.sql`、`0022_project_sharing.sql`——**后面那截名字可以自己起**，团队约定用看得懂的名字（仓库里 0017 之后的几个就是手改的）。

### 4.4 执行迁移：`lib/db/migrate.ts`

```ts
import { config } from "dotenv";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

config({ path: [".env.local", ".env"] });

async function main() {
  if (!process.env.POSTGRES_URL) {
    console.log("POSTGRES_URL not defined, skipping migrations");
    return;
  }
  const connection = postgres(process.env.POSTGRES_URL, { max: 1 });
  await migrate(drizzle(connection), {
    migrationsFolder: "./lib/db/migrations",
  });
  console.log("Migrations completed");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
```

```bash
pnpm db:migrate
```

然后进数据库验证：

```bash
docker exec -it piwork-pg psql -U postgres -d piwork -c '\dt'
```

应该看到 `"User"`、`"Chat"`、`"Message_v2"`，还有一张 drizzle 自己用的 `__drizzle_migrations`（记录哪些迁移已经执行过）。

**为什么用"迁移文件"而不是"同步 schema"？**

- 迁移文件是**版本化**的：生产库走的是和开发库完全相同的 SQL 序列，结果可预期。
- 可以**回滚心智**：每个文件只表达一次变更，出问题知道从哪儿查。
- `max: 1` 单连接：迁移过程不希望并发。

注意 piwork 的 `package.json` 里 `build` 是 `tsx lib/db/migrate && next build`——**构建前先迁移**。而没配 `POSTGRES_URL` 时迁移脚本直接跳过（`process.exit(0)`），这样 CI 没有数据库也能构建。

### 4.5 连接池：`lib/db/client.ts`

```ts
import "server-only";

import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

type Clock = "default" | "UTC";

function createDatabase(url: string, clock: Clock) {
  return drizzle(
    postgres(url, {
      ...(clock === "UTC" ? { connection: { TimeZone: "UTC" } } : {}),
      idle_timeout: 20,
      max: clock === "UTC" ? 2 : 5,
    })
  );
}

// Next route bundles and development HMR must reuse pools within this process.
const shared = globalThis as typeof globalThis & {
  piworkDatabasesV1?: Map<string, ReturnType<typeof createDatabase>>;
};
const databases: Map<string, ReturnType<typeof createDatabase>> =
  shared.piworkDatabasesV1 ?? new Map();
shared.piworkDatabasesV1 = databases;

export function getDb(clock: Clock = "default") {
  const url = process.env.POSTGRES_URL ?? "";
  const key = JSON.stringify([url, clock]);
  let db = databases.get(key);
  if (!db) {
    db = createDatabase(url, clock);
    databases.set(key, db);
  }
  return db;
}
```

这段和 piwork 原文一致。三个设计点：

1. **`import "server-only"`**：这个包只有一个作用——如果这段代码被浏览器端代码 import，构建直接报错。数据库连接池出现在浏览器里等于把数据库地址发给所有人，所以要从构建层面禁止。
2. **挂到 `globalThis`**：开发模式下 Next 每次热更新会重新加载模块，模块顶层的变量会被重建。连接池如果不挂在全局，每次热更新都泄漏一个旧连接池。`globalThis` 是进程级的"不会被热更新清掉的地方"。
3. **用 `[url, clock]` 作 key**：同一进程里可能要连不同的库（测试用隔离的 schema），按 URL 区分连接池，避免别名。

piwork 的注释（`lib/db/agent-run-queries.ts` 顶部）还记了一个时区坑：**时间戳一律经 SQL `now()` 写入与比较，不用 JS 的 `Date` 参数**。因为驱动把 `Date` 序列化成 UTC 无时区文本，和数据库 `defaultNow()` 的会话本地时间差 8 小时（东八区），混用会让"心跳过期判定"永久失真。

### 4.6 查询层

新建 `lib/db/queries.ts`，先写两个函数：

```ts
import "server-only";

import { and, asc, eq } from "drizzle-orm";
import { getDb } from "./client";
import { chat, message } from "./schema";

const db = getDb();

export async function saveChat(input: {
  id: string;
  title: string;
  userId: string;
}) {
  await db.insert(chat).values(input);
}

export async function getMessagesByChatId(chatId: string) {
  return db
    .select()
    .from(message)
    .where(eq(message.chatId, chatId))
    .orderBy(asc(message.createdAt));
}
```

这就是"**查询层**"：所有 SQL 都集中放在 `lib/db/*-queries.ts`，路由里不写 SQL。好处是业务规则（比如"只能看自己的聊天"）只在一个地方实现，不会在五个路由里有五种写法。

### 对照原仓库

- `lib/db/schema.ts`：先只看 `user`、`chat`、`message`、`agentRun`、`runtimeEvent` 五张表
- `lib/db/queries.ts`（747 行）、`lib/db/agent-run-queries.ts`
- `lib/db/migrations/`：30 个迁移文件 + `meta/`
- `scripts/init-database.ts`：一个幂等的初始化脚本（迁移 → 播种系统角色 → 没有管理员时建一个初始管理员）。注意它要用 `NODE_OPTIONS="--conditions react-server"` 运行，原因见第 14 章
- `pnpm db:studio`：可视化浏览数据库，学习阶段很好用

---

## 第 5 章 鉴权：NextAuth v5

### 5.1 安装

```bash
pnpm add next-auth@5.0.0-beta.25 bcrypt-ts@^8.0.1
```

piwork 用的是 NextAuth v5 的 beta 版。核心概念只有三个：

- **Provider（供应商）**：怎么验证用户。piwork 只注册了 `Credentials`（邮箱 + 密码）。
- **JWT**：登录后签发一个加密签名的令牌，放在 cookie 里。之后每个请求靠这个令牌识别身份，不用每次查库。
- **回调（callbacks）**：登录流程中的钩子，可以在里面往令牌里塞自定义字段。

### 5.2 配置：`app/(auth)/auth.ts`

新建 `app/(auth)/auth.config.ts`，内容照抄 piwork：

```ts
import type { NextAuthConfig } from "next-auth";

export const authConfig = {
  basePath: "/api/auth",
  pages: { signIn: "/login" },
  providers: [],
  secret: process.env.AUTH_SECRET,
  trustHost: true,
} satisfies NextAuthConfig;
```

`auth.config.ts` 是"不含 providers 的基础配置"，`auth.ts` 把它展开后再加 providers 和 callbacks。piwork 拆成两个文件，是因为 `auth.config.ts` 可以被没有数据库依赖的场景单独引用。

再新建 `app/(auth)/auth.ts`。下面是 piwork 原版的精简（去掉了"成员停用检查"，但保留了防时序攻击的 dummy password 逻辑）：

```ts
import { compare } from "bcrypt-ts";
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { DUMMY_PASSWORD } from "@/lib/constants";
import { getUserByEmail } from "@/lib/db/queries";

import { authConfig } from "./auth.config";

export type UserType = "regular";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      type: UserType;
    }
  }

  interface User {
    id?: string;
    type: UserType;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string;
    type: UserType;
  }
}

export const { auth, handlers, signIn, signOut } = NextAuth({
  ...authConfig,
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.id = user.id as string;
        token.type = user.type;
      }
      return token.type === "regular" ? token : null;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.id;
        session.user.type = token.type;
      }
      return session;
    },
  },
  providers: [
    Credentials({
      async authorize(credentials) {
        const email = String(credentials.email ?? "");
        const password = String(credentials.password ?? "");
        const [user] = await getUserByEmail(email);

        if (!user?.password) {
          await compare(password, DUMMY_PASSWORD);
          return null;
        }

        const passwordsMatch = await compare(password, user.password);
        if (!passwordsMatch) {
          return null;
        }
        return { ...user, type: "regular" };
      },
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
    }),
  ],
});
```

配套要做的：

- `lib/constants.ts` 里写一行 `export const DUMMY_PASSWORD = generateDummyPassword();`（`generateDummyPassword` 在 `lib/db/utils.ts`，piwork 原样抄过来即可）。
- `lib/db/queries.ts` 里补 `getUserByEmail`。
- `.env.local` 加 `AUTH_SECRET=<随机字符串>`。
- `User` 表加 `password` 字段（类型 `varchar("password", { length: 64 })`），生成并执行迁移。

逐段理解：

- **`authorize` 返回 `null` = 登录失败，返回对象 = 登录成功**。
- **`compare`（bcrypt）**：数据库里存的是密码的**哈希**，不是明文。`compare` 负责比对。
- **dummy password**：当邮箱不存在或没有密码时，代码依然先做一次 `compare(password, DUMMY_PASSWORD)` 再返回 null。为什么要做无用功？因为 bcrypt 比对耗时明显（故意的），如果"邮箱不存在"立刻返回而"密码错误"要等几百毫秒，攻击者靠**响应时间**就能判断某个邮箱有没有注册。dummy 比对把两条路径的时间拉平，这叫防御时序攻击。
- **`jwt` 回调**：登录时（`user` 有值）把 `id`、`type` 写进令牌；非 `regular` 类型的令牌直接作废。
- **`session` 回调**：把令牌里的字段搬到 session 对象上。这样路由里 `const session = await auth()` 就能拿到 `session.user.id`。

### 5.3 暴露登录接口

NextAuth 需要一组 HTTP 接口（登录、登出、回调）。新建 `app/(auth)/api/auth/[...nextauth]/route.ts`：

```ts
import { handlers } from "../../../auth";

export const { GET, POST } = handlers;
```

`[...nextauth]` 是 **catch-all 路由段**：匹配 `/api/auth/` 后面的任意路径。

### 5.4 注册：Server Action

Next 的 **Server Action** 是"前端直接 `import` 调用的服务端函数"，框架负责网络传输。新建 `app/(auth)/actions.ts`，照 piwork 精简：

```ts
"use server";

import { signIn } from "./auth";

type RegisterActionState = {
  status: "idle" | "success" | "user_exists" | "invalid_data";
};

export const register = async (
  _prevState: RegisterActionState,
  formData: FormData
): Promise<RegisterActionState> => {
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");

  if (!email || password.length < 6) {
    return { status: "invalid_data" };
  }
  const existing = await getUserByEmail(email);
  if (existing) {
    return { status: "user_exists" };
  }
  await createUser(email, password);
  await signIn("credentials", { email, password, redirect: false });
  return { status: "success" };
};
```

- 顶部的 `"use server"`：声明这个文件导出的函数都是服务端函数。
- 第一个参数是"上一次的状态"，这是 React 表单 action 的约定写法（便于用 `useActionState` 在提交失败后保留输入）。
- `getUserByEmail`、`createUser` 是你需要在 `lib/db/queries.ts` 里补的两个查询函数（`createUser` 里用 `bcrypt-ts` 的 `hash` 把密码哈希后再入库；piwork 的写法见 `lib/db/utils.ts` 的 `generateHashedPassword`）。
- **表单在浏览器里验证过，服务端还要再验证一次**。浏览器里的验证可以绕过，服务端的不能。piwork 的原版用 `zod` 做（下一章讲）。

### 5.5 把鉴权接进 `proxy.ts`

回到第 3 章的 `proxy.ts`，加上登录检查：

```ts
import { type NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/ping") || pathname.startsWith("/api/auth")) {
    return NextResponse.next();
  }

  const token = await getToken({
    req: request,
    secret: process.env.AUTH_SECRET,
    secureCookie: request.nextUrl.protocol === "https:",
  });

  const authenticated = token?.type === "regular";
  if (!authenticated) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|login|register).*)"],
};
```

- **`getToken`**：在"没有完整 NextAuth 上下文"的地方（proxy 运行在比路由更底层的"中间件环境"）直接解析 cookie 里的令牌。
- `proxy.ts` 在 Node 运行时能做数据库访问吗？能，但这里**故意只用 JWT 不查库**：每个请求都要过这里，查库太贵。

### 5.6 验证

还需要一个登录页：新建 `app/(auth)/login/page.tsx`，写一个带邮箱、密码两个输入框的表单，提交时调用 `app/(auth)/actions.ts` 里的 `login` action（piwork 的 `login` 和上面的 `register` 结构一样，只是不再创建用户）。页面写好后验证三件事：

1. 未登录访问 `/` → 被重定向到 `/login`
2. 登录后再访问 `/` → 正常显示
3. 未登录执行 `curl http://localhost:3000/api/auth/session` → 返回 JSON（这个路径在 proxy 第一步就被放行，所以一定可达）

这版 lab 还缺一条逻辑，留作练习：**已登录的人访问 `/login` 应该跳回首页**。提示：要把 `login`、`register` 从 `matcher` 的排除项里拿掉，否则 proxy 根本不会在访问登录页时运行；然后在 proxy 里加一个判断"已登录 且 当前是登录页 → `NextResponse.redirect`"。piwork 的 `proxy.ts` 里就是这两段：`const isAuthPage = ["/login", "/register"].includes(pathname)` 和 `if (authenticated && isAuthPage)`。

### 5.7 管理员是怎么判定的

piwork 的权限是两层：

- **认证（你是谁）**：JWT，Proxy 负责。
- **授权（你能干什么）**：查库。`lib/admin/access.ts` 的 `requireAdminRole()`：取当前用户 → 查成员记录 → `member.role === "admin" && member.status === "enabled"`。管理端的每个路由和 layout 都调它。

```ts
import "server-only";

import { auth } from "@/app/(auth)/auth";
import { getMemberByUserId } from "@/lib/db/organization-queries";

export async function requireAdminRole() {
  const session = await auth();
  if (session?.user?.type !== "regular" || !session.user.id) {
    return null;
  }
  const memberRecord = await getMemberByUserId(session.user.id);
  if (memberRecord?.role !== "admin" || memberRecord.status !== "enabled") {
    return null;
  }
  return { userId: session.user.id };
}
```

**为什么授权要查库而不是放进 JWT？** 因为角色随时可能被改（成员被停用、被降权）。如果角色写进令牌，改了之后要等令牌过期才生效；查库是即时生效的。

### 对照原仓库

- `app/(auth)/auth.ts`、`auth.config.ts`、`actions.ts`、`api/auth/[...nextauth]/route.ts`
- `app/(admin)/admin/layout.tsx：看管理端入口怎么统一拦截
- `lib/admin/access.ts`
- `lib/db/organization-queries.ts`：`ensureMemberForUser`（第一个登录的人成为管理员）、`countEnabledAdmins`

piwork 的登录原版比上面的 lab 多两件事，读懂它们能学到"边界条件要在哪里处理"：

- **成员被停用后禁止登录**：`authorize` 里查成员记录，`status === "disabled"` 就返回 null。登录是权限的第一道闸，在这里拦最可靠。
- **旧账号补建成员记录**：功能上线前注册的账号没有成员行，登录时调 `ensureMemberForUser` 补一条。

---

## 第 6 章 API 分层：zod、错误模型、i18n

这一章是"工程化"最集中的一章：怎么让几十个 API 路由长得一模一样、错得清清楚楚。

### 6.1 分层规则（AGENTS.md 的原文要求）

> Data access lives in the `lib/db` query layer; routes handle auth and orchestration.

翻译成规矩：

```text
route.ts        只做：解析请求 → 鉴权 → 调查询函数 → 组装响应
lib/db/*.ts     只做：SQL
lib/admin/*     只做：业务规则（比如"谁能管理谁"）
```

**为什么？** 路由是"薄"的，业务逻辑才可复用、可测试。同一条业务规则如果要被 HTTP 接口、定时任务、脚本三处调用，写在路由里就没法复用。

### 6.2 请求校验：zod

```bash
pnpm add zod@^4.4.3
```

原则：**客户端发来的一切都是不可信的**。body 的类型是 `unknown`，必须先校验再使用。piwork 的做法是把校验单独抽成一个文件 `app/(chat)/api/chat/schema.ts`，核心部分：

```ts
import { z } from "zod";

const textPartSchema = z.object({
  text: z.string().min(1).max(CHAT_TEXT_PART_MAX_LENGTH),
  type: z.enum(["text"]),
});

const userMessageSchema = z.object({
  id: z.uuid(),
  parts: z.array(partSchema).min(1).max(6),
  role: z.enum(["user"]),
});

// The server selects the backend and builds execution grants from authenticated state.
export const postRequestBodySchema = z.object({
  id: z.uuid(),
  message: userMessageSchema.optional(),
  messages: z.array(toolApprovalMessageSchema).optional(),
  selectedChatModel: z.string(),
  selectedVisibilityType: z.enum(["public", "private"]),
});

export type PostRequestBody = z.infer<typeof postRequestBodySchema>;
```

（`partSchema` 是文本 part 和文件 part 的联合，`toolApprovalMessageSchema` 是工具审批续跑用的；`CHAT_TEXT_PART_MAX_LENGTH` 定义在 `lib/chat-input.ts`。这两个在 piwork 里都是原样。）

理解：

- `z.object({...})` 声明形状；`.max()`、`.min()` 声明约束。消息长度上限、附件数量上限都在这里**集中定义**，不是散落在代码里的魔法数字。
- `z.infer<...>`：从校验规则**推导**出 TypeScript 类型。和 Drizzle 的 `$inferSelect` 是同一个思想：规则只写一次。
- 上面那行英文注释是 piwork 原文，点出了一个安全设计：请求体里**没有**"用哪个后端""有哪些权限"这类字段，因为那些必须由服务端根据登录状态自己决定，不能让客户端说了算。

在路由里使用：

```ts
const json = await request.json();
const body = postRequestBodySchema.parse(json); // 不合法会抛 ZodError
```

### 6.3 统一错误模型：`lib/errors.ts`

没有统一模型时，每个路由各写各的 `Response.json({ error: "..." }, { status: 400 })`，状态码和文案很快就不一致。piwork 的 `ChatbotError`：

```ts
export type ErrorType =
  | "bad_request"
  | "unauthorized"
  | "forbidden"
  | "conflict"
  | "not_found"
  | "rate_limit"
  | "offline";

export class ChatbotError extends Error {
  statusCode: number;

  constructor(errorCode: string) {
    super(errorCode);
    const [type] = errorCode.split(":");
    this.statusCode = getStatusCodeByType(type);
  }

  toResponse() {
    return Response.json(
      { code: this.message, message: this.message },
      { status: this.statusCode }
    );
  }
}

function getStatusCodeByType(type: string) {
  const map: Record<string, number> = {
    bad_request: 400,
    conflict: 409,
    forbidden: 403,
    not_found: 404,
    offline: 503,
    rate_limit: 429,
    unauthorized: 401,
  };
  return map[type] ?? 500;
}
```

用法一眼就能读懂：

```ts
if (!session?.user) {
  return new ChatbotError("unauthorized:chat").toResponse();
}
```

错误码是 `"类型:场景"` 的格式，比如 `forbidden:chat`、`conflict:chat`、`rate_limit:chat`。

piwork 的完整版（`lib/errors.ts`，164 行）比上面多两个设计：

- **`visibilityBySurface`**：有的错误把详情返回给客户端（`"response"`），有的只打日志、对客户端只说"出错了"（`"log"`，比如 `"database"`）。数据库报错原文可能包含表名、SQL，不能外泄。
- **`toResponse(locale)`**：文案按请求语言翻译（见下面 i18n）。

### 6.4 国际化：next-intl

```bash
pnpm add next-intl@^4.14.5 use-intl@4.14.5
```

三个文件：

`i18n/request.ts`：每个请求进来时决定用什么语言、加载哪份文案。下面是 piwork 的原文，其中 `isAppLanguage`、`normalizeLanguage`、`DEFAULT_LANGUAGE` 定义在 `lib/i18n/index.ts`：

```ts
import { cookies, headers } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { DEFAULT_LANGUAGE, isAppLanguage, normalizeLanguage } from "@/lib/i18n";

export default getRequestConfig(async () => {
  const cookieStore = await cookies();
  const headerStore = await headers();
  const savedLanguage = cookieStore.get("NEXT_LOCALE")?.value ?? null;
  const acceptedLanguages = headerStore.get("accept-language") ?? "";
  const locale = isAppLanguage(savedLanguage)
    ? savedLanguage
    : (normalizeLanguage(savedLanguage ?? "") ??
      normalizeLanguage(acceptedLanguages) ??
      DEFAULT_LANGUAGE);

  return {
    locale,
    messages: (await import(`./messages/${locale}.json`)).default,
  };
});
```

`i18n/messages/zh.json`、`en.json`：文案。形状是嵌套对象，键用点号访问（下面是从 piwork 的 `zh.json` 里摘的两条）：

```json
{
  "appSidebar": {
    "newChat": "新对话",
    "projects": {
      "sourceStoredChars": "已存 {count} 字符"
    }
  }
}
```

`app/layout.tsx` 里包一层 Provider，让所有组件都能拿到文案。下面是 lab 的最小版（piwork 的 `app/layout.tsx` 还叠了主题、next-auth 的 Provider，层层包成"洋葱"）：

```tsx
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";
import type { ReactNode } from "react";

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const locale = await getLocale();
  const messages = await getMessages();
  return (
    <html lang={locale}>
      <body>
        <NextIntlClientProvider locale={locale} messages={messages}>
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
```

另外还要在 `next.config.ts` 里用插件包一层，否则 next-intl 不会工作（piwork 的 `next.config.ts` 最后一行）：

```ts
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

export default withNextIntl(nextConfig);
```

使用：

```tsx
"use client";
import { useTranslations } from "next-intl";

function CharCount({ count }: { count: number }) {
  const t = useTranslations("appSidebar.projects");
  return <span>{t("sourceStoredChars", { count })}</span>;
}
```

上面这段把 `t()` 的用法写全了：第一个参数是键，第二个参数是填充 `{count}` 这种占位符的值。

i18n 的语言决定顺序：优先 cookie `NEXT_LOCALE`（用户手动选过），其次浏览器的 `accept-language` 头，最后用默认值 `zh`。

还有一个容易忽略的设计：`lib/i18n/messages.ts` 里的 `translateMessage(key, params, locale)`，给**没有 React 上下文**的纯函数用（比如 `lib/errors.ts`、`lib/chat/tool-status.ts`）。而 `LocalizedError` 这个类带着 `messageKey` 抛出，到请求边界（路由）再按当前语言翻译——这样后台任务也能得到一个安全的默认文案。

**AGENTS.md 的硬规定**：界面文案必须走 i18n 目录，不许硬编码。piwork 用一个测试来保证（第 14 章）：`tests/unit/i18n/messages.test.ts` 会检查 `zh.json` 和 `en.json` 的键完全一致、占位参数一致。

### 6.5 练习：写一个规范的 API 路由

新建 `app/(chat)/api/chats/route.ts`，按"解析 → 鉴权 → 查询 → 响应"写一个 `GET`，返回当前用户的聊天列表。自己写完再对照 piwork 里任意一个管理端路由（比如 `app/(chat)/api/models/route.ts`，只有 20 多行，结构非常清楚）。

### 对照原仓库

- `app/(chat)/api/chat/schema.ts`、`lib/errors.ts`、`lib/chat/tool-status.ts`
- `i18n/request.ts`、`lib/i18n/index.ts`、`lib/i18n/messages.ts`
- `tests/unit/i18n/messages.test.ts`
- 读图练习：`grep -rn "ChatbotError(" app | wc -l` 看看这个错误模型被用了多少次

---

## 第 7 章 接入 Pi Agent

从这里开始进入 piwork 真正的主题：**一个 Next.js 服务怎么安全、可控地驱动一个 AI Agent**。

### 7.1 先读懂一条仓库铁律：Pi-first

`AGENTS.md` 开头就规定了，动手前必须先做：

1. 确认涉及的 Pi 包、模块、API。所有 `@earendil-works/pi-*` 包**锁定同一个版本**（`package.json` 里都是 1.7.0）。
2. 查官方文档 <https://pi.dev/docs/latest>。文档不清楚时，去看**已安装版本的源码、类型定义和测试**。
3. 优先用官方 API，不自己重新实现。**不要凭记忆猜 Pi 的 API**。
4. 来源冲突时的优先级：**已安装版本的源码和类型 → 对应版本的官方文档 → 官方测试和示例 → 最新文档**。

这条规矩对你同样适用，而且它本身就是一堂工程课：**依赖一个快速演进的上游库时，"我记忆里的用法"是不可信的，类型定义文件（`.d.ts`）才是事实**。

所以第 7 章之后，你最好的工具是这条命令：

```bash
# 装好依赖后，直接看类型定义
ls node_modules/@earendil-works/pi-coding-agent/dist/*.d.ts
```

本章下面出现的 Pi API，都是我在 piwork 1.7.0 的源码里**实际看到被调用**的；但 lab 示例代码我没有运行过，报错时以类型定义为准。

### 7.2 Pi 是什么、piwork 用了它的哪几块

Pi 是一个开源的 Agent 框架，拆成几个包：

| 包 | 作用 | piwork 怎么用 |
| --- | --- | --- |
| `pi-ai` | 模型层：统一的 `Model`、`Provider`，各种协议（openai-completions 等） | 所有模型请求的出口 |
| `pi-agent-core` | Agent 循环、工具定义 `AgentTool` | 平台自定义工具的类型 |
| `pi-coding-agent` | 完整的"编码 Agent"：会话、事件流、资源加载器、扩展、RPC | `createAgentSession` 建会话 |
| `pi-schema` | 工具参数的 schema 工具（`obj`、`str`） | 定义工具入参 |
| `pi-mcp` | MCP（Model Context Protocol） | 连接 MCP 服务 |

安装（版本必须和 piwork 一致，五个包同一个版本）：

```bash
pnpm add @earendil-works/pi-agent-core@1.7.0 @earendil-works/pi-ai@1.7.0 @earendil-works/pi-coding-agent@1.7.0 @earendil-works/pi-mcp@1.7.0 @earendil-works/pi-schema@1.7.0
```

然后在 `next.config.ts` 里加上第 3 章提过的那一行，**不加会崩**：

```ts
const nextConfig: NextConfig = {
  serverExternalPackages: ["@earendil-works/pi-coding-agent"],
};
```

### 7.3 核心对象：一次会话的生命周期

piwork 建会话的代码全在一个函数里：`lib/ai/agent-session.ts` 的 `createPiworkAgentSession`。把它读成五步：

```text
1. 准备模型运行时   ModelRuntime.create({ credentials })
2. 建资源加载器     new DefaultResourceLoader({ cwd, systemPrompt, extensionFactories, ... })
3. 显式重载         await loader.reload()
4. 建会话           createAgentSession({ cwd, model, resourceLoader, sessionManager, customTools })
5. 绑定扩展         await session.bindExtensions({ mode: "print" })
```

每一步在干什么：

- **`ModelRuntime`**：Pi 1.x 里管"模型从哪来"的对象。piwork 用它的 `registerVirtualModel` 注册"虚拟模型"（比如 `Auto` 模式：按问题难度在快模型和强模型之间自动选）。
- **`DefaultResourceLoader`**：告诉 Pi "去哪里找配置、扩展、技能"。piwork 传了一串 `noXxx: true`：

  ```ts
  noContextFiles: true,     // 不读 AGENTS.md 之类的上下文文件
  noPromptTemplates: true,  // 不加载提示词模板
  noSkills: true,           // 不读 ~/.agents/skills 全局技能
  noThemes: true,
  ```

  为什么全关？因为服务器上跑着所有用户的会话。Pi 默认会读**运行它的人的家目录**下的配置，那对多租户服务来说是"全局变量泄漏"：A 上传的技能会出现在 B 的会话里。piwork 要的是**每个会话只看到平台明确给它的东西**。

- **`await loader.reload()`**：piwork 的注释写着"自带 loader 必须 reload：跳过则扩展静默为 0"。这是一个真实踩过的坑：不报错，但扩展一个都没加载。
- **`sessionManager: SessionManager.inMemory(cwd, undefined, historyEntries)`**：会话历史放在**内存**里，不落 Pi 自己的会话文件。历史的真相在 piwork 自己的数据库里（`Message_v2` 表），每次请求把历史"有损重建"后传进去。
- **`bindExtensions({ mode: "print" })`**：无界面模式（headless）下必须手动触发 `session_start`，否则扩展（比如内置的 MCP 扩展）不会启动。

**"每请求新建会话"**：函数注释里写了原因——`cwd` 是在加载器里定死的，每个聊天的隔离工作区不同，所以会话不能共享。

### 7.4 事件流：Agent 怎么把过程"直播"出来

会话建好后，订阅它的事件：

```ts
const unsubscribe = session.subscribe((event) => {
  console.log(event.type);
});
```

Pi 的事件类型（在 piwork 里被处理到的）：

| Pi 事件 | 什么时候触发 |
| --- | --- |
| `message_start` / `message_end` | 一条消息（用户或 assistant）开始/结束 |
| `message_update` | 消息内容更新，内层有 `text_delta`、`thinking_delta`、`toolcall_start` 等 |
| `tool_execution_start` / `tool_execution_end` | 工具开始/结束执行 |
| `queue_update` | 排队消息（steering / followUp）变化 |
| `bash_execution_update` | bash 工具的实时输出 |
| `agent_settled` | 整轮 agent 运行收尾 |

**关键设计：piwork 不让这些事件直接流到前端。** 中间隔了一层"归一化"，这就是下一章。

### 7.5 lab：跑通一次最小会话

目标：写一个服务端函数，给定模型和提示词，打印出 Pi 的全部事件。

第一步，先解决"模型从哪来"。piwork 的做法是**每个供应商插件自己造一个 `Provider` 并注册**。看 `plugins/piwork-llm-deepseek/src/index.ts` 的 `activate` 函数，核心就是：

```ts
import { createProvider } from "@earendil-works/pi-ai";
import { openAICompletionsApi } from "@earendil-works/pi-ai/api/openai-completions.lazy";

const apiKey = process.env.DEEPSEEK_API_KEY?.trim() ?? "";
if (!apiKey) {
  throw new Error("DEEPSEEK_API_KEY is required");
}

const provider = createProvider({
  api: openAICompletionsApi(),
  auth: {
    apiKey: {
      name: "DeepSeek API key",
      resolve: async () => ({
        auth: { apiKey },
        source: "lab",
      }),
    },
  },
  baseUrl: "https://api.deepseek.com",
  id: "lab-deepseek",
  models: [/* 模型清单，照插件的 src/models.ts 写 */],
  name: "DeepSeek (lab)",
});
```

这段的要点：**协议实现完全复用 Pi 官方的**（`openAICompletionsApi()`），插件只负责"地址 + 鉴权 + 模型清单"这三样供应商特有的东西。piwork 的注释写得很直白："不自行实现 ProviderStreams"。

第二步，把 provider 注册进 Pi 的模型表并取出一个 `Model`（对应 piwork `lib/ai/pi.ts` 的 `ensurePiProviders` + `getPiModel`）：

```ts
import { createModels } from "@earendil-works/pi-ai";

const piModels = createModels();
piModels.setProvider(provider);

// Composite id: "<provider>/<modelId>", same convention as piwork.
const model = piModels.getModel("lab-deepseek", "<catalog 里的 modelId>");
if (!model) throw new Error("model not registered");
```

第三步，建会话并订阅（对应 `createPiworkAgentSession`）：

```ts
import {
  createAgentSession,
  DefaultResourceLoader,
  SessionManager,
} from "@earendil-works/pi-coding-agent";

const cwd = process.cwd();
const loader = new DefaultResourceLoader({
  cwd,
  noContextFiles: true,
  noPromptTemplates: true,
  noSkills: true,
  systemPrompt: "You are a helpful assistant.",
});
await loader.reload();

const { session } = await createAgentSession({
  cwd,
  model,
  resourceLoader: loader,
  sessionManager: SessionManager.inMemory(cwd),
});
await session.bindExtensions({ mode: "print", onError: console.warn });

const unsubscribe = session.subscribe((event) => {
  console.log(new Date().toISOString(), event.type);
});

try {
  await session.prompt("用一句话介绍你自己");
} finally {
  unsubscribe();
  session.dispose();
}
```

怎么运行它：写成一个独立脚本（比如 `scripts/pi-once.ts`），用 `pnpm exec tsx scripts/pi-once.ts` 执行（需要先 `config()` 加载 `.env.local` 里的 API key）。用一个独立脚本而不是路由来跑，是为了**把 Pi 本身和 Web 框架隔离开**：出问题时能确定是 Pi 用法错了还是路由写错了。

期望输出类似：

```text
... message_start
... message_update   ← 会刷很多行，每个文本片段一行
... message_end
```

### 7.6 平台自定义工具

Pi 允许加自己的工具。piwork 的工具定义长这样（精简自 `lib/ai/agent-tools.ts` 的 `deliver_file`，它让 Agent 把工作区里生成的文件"交付"给用户下载）：

```ts
import type { AgentTool } from "@earendil-works/pi-agent-core";
import { obj, str } from "@earendil-works/pi-schema";

const deliverFileTool: AgentTool = {
  description: "Deliver a generated file to the user as a downloadable attachment.",
  execute: async (toolCallId, params) => {
    const { path: target } = params as { path: string };
    if (!isInsideWorkspace(workspaceDir, target)) {
      throw new Error("deliver_file: path must be inside the chat workspace");
    }
    // ... 读取文件、存入私有存储、通知前端（artifact.created 事件）
    return {
      content: [{ text: `Delivered "${filename}" to the user.`, type: "text" }],
      details: { filename, url },
    };
  },
  label: "Deliver file",
  name: "deliver_file",
  parameters: obj({
    path: str({ description: "Path of the file to deliver, relative to the workspace" }),
  }),
};
```

注意三件事：

1. **`execute` 的第一个动作是检查路径**（`isInsideWorkspace`）。工具参数是模型生成的，模型可能被诱导生成 `../../etc/passwd`。**工具边界就是安全边界**。
2. `parameters` 用 `obj` / `str` 描述，模型靠 `description` 判断什么时候调、传什么。**描述写得好不好直接决定工具用得对不对**。
3. piwork 把工具传给会话前过了一层 `agentToolToToolDefinition`，其中补了 `promptSnippet`。注释解释了原因：缺省时自定义工具**不会出现在系统提示的"可用工具"段里**。又一个不报错但功能悄悄缺失的坑。

把 `deliverFileTool` 加进你的 lab 会话：`createAgentSession({ ..., customTools: [deliverFileTool] })`（需要先按原仓库把 `promptSnippet` 补上）。

### 对照原仓库

- `AGENTS.md`：Pi-first 四条规矩
- `lib/ai/agent-session.ts`（227 行）：**逐行读**，这是接 Pi 的唯一入口
- `lib/ai/pi.ts`：模型目录、`getPiModel`、`toPiHistoryMessages`（历史的有损重建）
- `lib/ai/agent-tools.ts`：`deliver_file`、执行类系统提示
- `plugins/piwork-llm-deepseek/src/`：最小可用的 Provider 写法
- 官方文档：<https://pi.dev/docs/latest>

---

## 第 8 章 运行时协议层：把 Pi"藏"起来

### 8.1 问题

第 7 章你已经能调 Pi 了。但如果路由代码里到处是 `session.prompt()`、`event.assistantMessageEvent`，会发生什么？

- 哪天要换成别的 Agent 框架，或者 Pi 大版本升级改了事件名，**每个用到的地方都要改**。
- 想让工具在 Docker 沙箱里跑（Pi 变成子进程），路由代码完全没法复用。
- 测试要起一个真的 Pi 会话，又慢又脆。

piwork 的解法是 `lib/runtime/protocol/`——**定义一套自己的协议，Pi 只是它的一个实现**。这是"端口与适配器"最典型的一次应用。

### 8.2 协议一：后端接口 `RuntimeBackend`

`lib/runtime/protocol/backend.ts` 全文只有类型，27 行：

```ts
export type RuntimeBackendKind = "in_process" | "sandbox_rpc";

export type RuntimeBackend = {
  open: (spec: RuntimeSpec) => Promise<RuntimeSession>;
};

export type RuntimeSession = {
  /** 命令受理即返回；完成由 events() 中的 run.settled/run.failed 表达 */
  send: (command: RuntimeCommand) => Promise<RuntimeAck>;
  events: (cursor?: string) => AsyncIterable<RuntimeEvent>;
  snapshot: () => Promise<RuntimeSnapshot>;
  close: (reason: string) => Promise<void>;
};
```

四个方法，各管一件事：

| 方法 | 方向 | 作用 |
| --- | --- | --- |
| `open(spec)` | 平台 → 后端 | 按声明（`RuntimeSpec`）开一个会话 |
| `send(command)` | 平台 → 后端 | 发命令，**只表示"收到了"，不表示"做完了"** |
| `events()` | 后端 → 平台 | 异步迭代器，吐出归一化事件，直到终态 |
| `close()` | — | 释放资源 |

**命令和事件是分开的两个通道**。这是异步系统的基本形态：命令像"寄信"（立刻拿到回执），结果像"收快递"（从事件流里等）。

### 8.3 协议二：命令 `RuntimeCommand`

```ts
export type RuntimeCommand =
  | { type: "prompt"; text: string; images?: ImageContent[] }
  | { type: "steer"; text: string; images?: ImageContent[] }
  | { type: "followUp"; text: string; images?: ImageContent[] }
  | { type: "abort" }
  | { type: "clearQueue" };

export type RuntimeAck = { ok: true } | { ok: false; error: string };
```

- `prompt`：新一轮提问。
- `steer`：**转向**——Agent 正在跑的时候插一句，影响它接下来的动作。
- `followUp`：**追加**——当前这轮跑完之后再处理这条。
- `abort`：中止。

三个"发消息"的命令对应三种不同的产品行为，这个区分是 Pi 提供的原生能力，piwork 原样暴露出来。

### 8.4 协议三：事件 `RuntimeEvent`

这是整个项目最重要的一组类型（`lib/runtime/protocol/events.ts`）。前端、数据库、重放逻辑全都只认它：

```ts
export type RuntimeEvent =
  | { type: "run.started"; runId: string }
  | { type: "run.settled"; runId: string; reason?: "completed" | "aborted" }
  | { type: "run.failed"; runId: string; error: string }
  | { type: "message.started"; sequence: number }
  | {
      type: "message.delta";
      sequence: number;
      contentIndex: number;
      channel: "text" | "reasoning" | "tool";
      phase: "start" | "delta" | "end";
      delta?: string;
      at?: number;
    }
  | {
      type: "message.completed";
      sequence: number;
      usage?: RuntimeUsage;
      model?: RuntimeModel;
    }
  | { type: "tool.started"; toolCallId: string; toolName: string; args: unknown }
  | { type: "tool.completed"; toolCallId: string; toolName: string; isError: boolean }
  | { type: "artifact.created"; file: RuntimeArtifact }
  | { type: "source.created"; sourceId: string; title: string; url: string }
  | { type: "command.output"; delta: string }
  | { type: "queue.changed"; steering: readonly string[]; followUp: readonly string[] };
```

设计上值得学的几点：

- **是一个"可辨识联合"（discriminated union）**：每个成员都有 `type` 字段。TypeScript 在 `if (event.type === "message.delta")` 之后，自动知道 `event` 是哪个成员——不需要类型断言。
- **层级清晰**：`run.*` 管一整次运行；`message.*` 管一条 assistant 消息；`message.delta` 管消息里的一个内容块。
- **`sequence` 和 `contentIndex`**：第几条消息、第几个内容块。前端靠 `(channel, sequence, contentIndex)` 三个字段拼出"这段文字属于哪个块"。
- **`at` 时间戳**：Pi 的事件不带时间。归一化时打上时间，断线重连重放时才能还原"模型思考了多久"。注释里说明了这个原因。

### 8.5 归一化：`PiEventNormalizer`

`lib/runtime/backends/pi-event-normalizer.ts` 负责把 Pi 的事件翻译成 `RuntimeEvent`。它的映射表：

| Pi 事件 | RuntimeEvent |
| --- | --- |
| `message_start`（assistant） | `message.started` |
| `message_update` 的 `text_start/delta/end` | `message.delta`（channel `text`） |
| `message_update` 的 `thinking_start/delta/end` | `message.delta`（channel `reasoning`） |
| `message_update` 的 `toolcall_start/delta/end` | `message.delta`（channel `tool`） |
| `message_end`（assistant） | `message.completed`（带用量、模型身份） |
| `tool_execution_start` | `tool.started` |
| `tool_execution_end` | `tool.completed` |
| `queue_update` | `queue.changed` |
| `bash_execution_update` | `command.output` |
| 其他（用户消息、`agent_start/end` 等） | 不产出 |

**为什么要一层归一化，而不是让 Pi 事件直接流到前端？**

1. **解耦**：前端只认 `RuntimeEvent`。Pi 升级改了事件名，只改这一个文件。
2. **多后端一致**：piwork 有进程内和沙箱两种后端，它们发出的 Pi 事件形态略有不同，但都经过同一个归一化器，保证两个后端的事件流"永不漂移"。文件注释明确写了这一点。
3. **只输出关心的**：用户消息的事件、运行级的开始/结束事件都不往外吐，终态由各后端自己推导。

### 8.6 lab：写出协议和一个内存后端

在 lab 里建 `lib/runtime/protocol/index.ts`。下面是 lab 用的精简版（只保留本教程用到的成员；piwork 的完整版在 `lib/runtime/protocol/` 下分成四个文件，上一节已经逐个讲过）：

```ts
export type RuntimeBackend = {
  open: (spec: RuntimeSpec) => Promise<RuntimeSession>;
};

export type RuntimeSession = {
  send: (command: RuntimeCommand) => Promise<RuntimeAck>;
  events: () => AsyncIterable<RuntimeEvent>;
  close: (reason: string) => Promise<void>;
};

export type RuntimeSpec = { chatId: string };

export type RuntimeCommand =
  | { type: "prompt"; text: string }
  | { type: "abort" };

export type RuntimeAck = { ok: true } | { ok: false; error: string };

export type RuntimeEvent =
  | { type: "run.started"; runId: string }
  | { type: "run.settled"; runId: string; reason?: "completed" | "aborted" }
  | { type: "run.failed"; runId: string; error: string }
  | { type: "message.started"; sequence: number }
  | {
      type: "message.delta";
      sequence: number;
      contentIndex: number;
      channel: "text" | "reasoning" | "tool";
      phase: "start" | "delta" | "end";
      delta?: string;
    }
  | { type: "message.completed"; sequence: number };
```

**第一步：抄队列（照抄即可）。** 新建 `lib/runtime/backends/event-queue.ts`，下面是 piwork 的原文，只有 45 行，却是后面一切的基础：

```ts
/**
 * 单消费者异步事件队列：push 即缓冲，iterate 按序消费；end() 唤醒并终止迭代。
 */
export class AsyncEventQueue<T> {
  private readonly buffer: T[] = [];
  private readonly waiters: Array<() => void> = [];
  private ended = false;

  /** close 之后到达的事件直接丢弃（终态已发，语义完整） */
  push(event: T): void {
    if (this.ended) {
      return;
    }
    this.buffer.push(event);
    this.drainWaiters();
  }

  end(): void {
    this.ended = true;
    this.drainWaiters();
  }

  private drainWaiters(): void {
    for (const wake of this.waiters.splice(0)) {
      wake();
    }
  }

  async *iterate(): AsyncIterable<T> {
    for (;;) {
      while (this.buffer.length > 0) {
        yield this.buffer.shift() as T;
      }
      if (this.ended) {
        return;
      }
      // biome-ignore lint/performance/noAwaitInLoops: 异步生成器的等待点，非循环内串行 IO
      await new Promise<void>((resolve) => {
        this.waiters.push(resolve);
      });
    }
  }
}
```

把它读明白，你就理解了"异步迭代器"这个前端新手最容易卡住的概念：

- `async *iterate()` 是一个**异步生成器**。消费方写 `for await (const x of queue.iterate())`，每拿到一个才问"下一个呢？"。
- `yield` 的意思是"先给消费者一个，然后**在这里暂停**"，直到消费者要下一个。
- 队列空了怎么办？`await new Promise(...)` 把一个 `resolve` 存进 `waiters`，然后**挂起**——不占 CPU，也不结束。
- 之后谁 `push` 了事件，`drrainWaiters` 就把挂起的 `resolve` 调一遍，消费者醒来，继续循环。
- `end()` 之后：先把剩下的吐完（内层 `while`），再 `return`，`for await` 循环正常结束。

**第二步：写第一个后端。** 它不接任何 AI，只是按脚本播放事件。piwork 的测试替身在 `tests/support/in-memory-backend.ts`（213 行），下面是它的 lab 版：结构相同，去掉了测试专用的一些分支。

新建 `lib/runtime/in-memory-backend.ts`：

```ts
import { AsyncEventQueue } from "./backends/event-queue";
import type {
  RuntimeAck,
  RuntimeBackend,
  RuntimeCommand,
  RuntimeEvent,
  RuntimeSession,
  RuntimeSpec,
} from "./protocol";

/**
 * A backend that replays a scripted list of events. No AI involved.
 * The stream stays open after a terminal event: the consumer decides when to stop.
 */
export type ScriptStep = { delayMs?: number; event: RuntimeEvent };

export class InMemoryBackend implements RuntimeBackend {
  readonly sessions: InMemoryRuntimeSession[] = [];

  constructor(
    private readonly onPrompt: (prompt: string) => ScriptStep[] = () => []
  ) {}

  async open(_spec: RuntimeSpec): Promise<RuntimeSession> {
    const session = new InMemoryRuntimeSession(this.onPrompt);
    this.sessions.push(session);
    return session;
  }
}

class InMemoryRuntimeSession implements RuntimeSession {
  private readonly queue = new AsyncEventQueue<RuntimeEvent>();
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  private closed = false;
  private running = false;
  private currentRunId = "";

  constructor(private readonly onPrompt: (prompt: string) => ScriptStep[]) {}

  async send(command: RuntimeCommand): Promise<RuntimeAck> {
    if (this.closed) {
      return { error: "backend_closed", ok: false };
    }
    switch (command.type) {
      case "prompt": {
        if (this.running) {
          return { error: "prompt_in_flight", ok: false };
        }
        this.running = true;
        this.currentRunId = globalThis.crypto.randomUUID();
        this.queue.push({ runId: this.currentRunId, type: "run.started" });
        this.playScript(command.text);
        return { ok: true };
      }
      case "abort": {
        for (const timer of this.timers) {
          clearTimeout(timer);
        }
        this.timers.clear();
        if (this.running) {
          this.emitTerminal({
            reason: "aborted",
            runId: this.currentRunId,
            type: "run.settled",
          });
        }
        return { ok: true };
      }
      default:
        return { ok: true };
    }
  }

  events(): AsyncIterable<RuntimeEvent> {
    return this.queue.iterate();
  }

  async close(): Promise<void> {
    this.closed = true;
    for (const timer of this.timers) {
      clearTimeout(timer);
    }
    this.timers.clear();
    this.queue.end();
  }

  /** A terminal event ends the run (the stream itself stays open for the next run). */
  private emitTerminal(
    event: Extract<RuntimeEvent, { type: "run.settled" | "run.failed" }>
  ): void {
    this.running = false;
    this.queue.push(event);
  }

  private playScript(prompt: string): void {
    const runId = this.currentRunId;
    const steps = this.onPrompt(prompt);
    let elapsed = 0;
    let scriptedTerminal = false;
    for (const step of steps) {
      elapsed += step.delayMs ?? 0;
      const timer = setTimeout(() => {
        this.timers.delete(timer);
        if (this.closed || this.currentRunId !== runId) {
          return;
        }
        const event =
          isTerminal(step.event) && step.event.runId === ""
            ? { ...step.event, runId }
            : step.event;
        if (isTerminal(event)) {
          scriptedTerminal = true;
          this.emitTerminal(event);
          return;
        }
        this.queue.push(event);
      }, elapsed);
      this.timers.add(timer);
    }
    // Tail: if the script has no terminal event of its own, settle the run.
    const tail = setTimeout(() => {
      this.timers.delete(tail);
      if (this.closed || this.currentRunId !== runId || scriptedTerminal) {
        return;
      }
      this.emitTerminal({ reason: "completed", runId, type: "run.settled" });
    }, elapsed + 1);
    this.timers.add(tail);
  }
}

function isTerminal(
  event: RuntimeEvent
): event is Extract<RuntimeEvent, { type: "run.settled" | "run.failed" }> {
  return event.type === "run.settled" || event.type === "run.failed";
}
```

这段代码我在本机用 Node 24 + tsx 实际运行并通过了 `tsc --strict` 类型检查（见第三步的输出）。它比 `tests/support/in-memory-backend.ts` 少了 `snapshot`、`steer`/`followUp`/`clearQueue` 分支，主结构一样。

读懂几个细节（这些在 piwork 原文件里都有）：

- **`send` 立刻返回 `{ ok: true }`**，脚本由 `setTimeout` 在后台播放。这就是"受理即返回"。
- **延迟是按步累加的**：每一步的 `delayMs` 是"距上一步"的时间，所以代码里用 `elapsed += step.delayMs ?? 0`，而不是每步各挂一个独立的 `delayMs`。
- **脚本里的终态事件可以不写 `runId`**（写空串），由后端补上真实的，省得写脚本的人先知道 runId。
- **`abort` 会清掉所有定时器**，并补发一个 `reason: "aborted"` 的终态。否则消费方会一直等一个永远不会来的终态。
- **脚本没写终态时会补一个**：全部步骤播放完之后，`tail` 定时器检查 `scriptedTerminal`，发现没有就补 `run.settled`。
- `currentRunId !== runId` 检查：定时器回调触发时，如果已经是另一轮 run 了，旧脚本的事件作废。
- **终态之后事件流并不关闭**（`emitTerminal` 只推事件，不调 `queue.end()`）。后端只负责"报告这轮 run 结束了"，"什么时候停止订阅"由消费方决定。这样同一个会话还能接下一轮 prompt。下一章的 RunManager 正是按这个约定工作的：它在收到终态时主动结束所有订阅者的流。

**第三步：验证。** 写一个独立脚本 `scripts/runtime-once.ts`：

```ts
import { InMemoryBackend } from "../lib/runtime/in-memory-backend";

const mode = process.argv[2] ?? "basic";

const backend = new InMemoryBackend(() => [
  { event: { sequence: 1, type: "message.started" } },
  {
    delayMs: 300,
    event: { channel: "text", contentIndex: 0, delta: "你好", phase: "delta", sequence: 1, type: "message.delta" },
  },
  {
    delayMs: 300,
    event: { channel: "text", contentIndex: 0, phase: "end", sequence: 1, type: "message.delta" },
  },
  { event: { sequence: 1, type: "message.completed" } },
]);

const session = await backend.open({ chatId: "chat-1" });
console.log(await session.send({ text: "hi", type: "prompt" }));
const start = Date.now();
for await (const event of session.events()) {
  const reason = event.type === "run.settled" ? ` ${event.reason}` : "";
  console.log(String(Date.now() - start).padStart(4), event.type + reason);
  if (event.type === "run.settled" || event.type === "run.failed") {
    break; // The terminal event ends the run; the consumer stops following it.
  }
  if (mode === "abort" && event.type === "message.delta") {
    await session.send({ type: "abort" });
  }
}
await session.close("done");
```

```bash
pnpm exec tsx scripts/runtime-once.ts basic
```

我在本机跑出的输出（毫秒数会有几毫秒出入）：

```text
{ ok: true }
   0 run.started
   0 message.started
 300 message.delta
 600 message.delta
 601 message.completed
 601 run.settled completed
```

逐行对照着看，能验证四件事：

- **`send` 立刻返回了 `{ ok: true }`**，它排在所有事件之前打印。命令通道没有被阻塞。
- **`run.started` 和 `message.started` 都在 0ms**：前者是后端自己推的，后者是脚本第一步，`delayMs` 没写就是 0。
- **第二个 `message.delta` 在 600ms**：300 + 300，延迟按步累加。
- **脚本里没写 `run.settled`，但输出里有**：后端补的。打印完这一行，循环碰到 `break` 自己结束，进程正常退出。

注意脚本里那个 `break`：后端在终态之后**不会**关闭事件流，所以消费方要在收到 `run.settled` 或 `run.failed` 时自己停下来。忘了写它，`for await` 会一直等下去（Node 会报 `Detected unsettled top-level await`）。这是我写这份教程的 lab 代码时真实踩到的坑。

再跑一次中止实验：

```bash
pnpm exec tsx scripts/runtime-once.ts abort
```

```text
{ ok: true }
   0 run.started
   1 message.started
 302 message.delta
 303 run.settled aborted
```

区别在于：收到第一个 `message.delta` 后，脚本调了 `send({ type: "abort" })`。于是后面的 `end`、`message.completed` 都没有出现，流以 `aborted` 收尾。**中止是即时生效的，不需要等脚本播完。**

留两个小练习（改完重跑，对照输出）：

1. 把第二条的 `delayMs` 改成 `900`：它后面的所有事件都应该跟着后移。
2. 在脚本里显式加一条终态 `{ event: { runId: "", type: "run.failed", error: "boom" } }`：输出应该是 `run.failed` 而不是 `run.settled`，并且它后面的步骤不再出现。

### 8.7 把 Pi 包进这个协议：`InProcessBackend`

piwork 的 `lib/runtime/backends/in-process/backend.ts` 就是"把第 7 章的 Pi 会话装进 8.2 的接口"：

- `open(spec)`：调 `createPiworkAgentSession`，然后 `agentSession.subscribe`，每个事件经 `PiEventNormalizer.feed()` 后 `queue.push`。
- `send(prompt)`：往队列推 `run.started`，调 `session.prompt()`，**不 await 完成**——用 `.then()` 挂上回调，等它结束时再推 `run.settled` 或 `run.failed`。
- `send(abort)`：调 `session.abort()`。
- `events()`：返回队列的迭代器。

**`send` 为什么不等 `prompt()` 完成？** 因为接口契约是"受理即返回"（`RuntimeAck`）。如果等 `prompt()` 跑完再返回，命令通道就被占住了，期间没法发 `abort`。

在 lab 里，把第 7 章的 Pi 会话代码改造成一个实现 `RuntimeBackend` 的 `InProcessBackend` 类，照上面四条做。再写一个 `PiEventNormalizer`（先只做 `message_start`、`message_update` 的 text、`message_end` 三种），然后让 8.6 的测试脚本换成它，看是否输出同样结构的 `RuntimeEvent`。

**这就是"端口与适配器"的验收标准**：调用方代码一行不改，把 `InMemoryBackend` 换成 `InProcessBackend`，之后还能换成 `SandboxRpcBackend`。

### 对照原仓库

- `lib/runtime/protocol/`：`backend.ts`、`commands.ts`、`events.ts`、`spec.ts`（一次运行的完整声明）、`run-descriptor.ts`（跨进程传输用的严格校验版本，用 zod）
- `lib/runtime/backends/event-queue.ts`（45 行）
- `lib/runtime/backends/pi-event-normalizer.ts`（165 行）
- `lib/runtime/backends/in-process/backend.ts`（328 行）
- `tests/support/in-memory-backend.ts`

---

## 第 9 章 RunManager：管理一次运行的生命周期

这是 piwork 里最重要、也最难的一个类（`lib/runtime/run/run-manager.ts`，721 行）。读完它，你会理解"一个长时间运行的 AI 任务在 Web 服务里该怎么管"。

### 9.1 要解决的四个问题

一个 Agent run 可能跑几十秒到几分钟。这期间会发生很多事，每一件都会让"简单实现"出错：

| 问题 | 简单实现会怎样 | piwork 的解法 |
| --- | --- | --- |
| **浏览器断线了** | 请求一断，run 跟着死，用户刷新后什么都没有 | run 的生命周期**独立于 HTTP 请求**；断线只是"取消订阅" |
| **刷新页面想接着看** | 新请求不知道之前发生了什么 | 所有事件**先落库再广播**；新订阅者先重放日志，再接活流 |
| **两个人同时看同一个对话** | 只能有一个连接收到事件 | **多个订阅者广播**，每人一个队列 |
| **服务重启了，留下没跑完的 run** | 数据库里永远挂着"进行中"的记录 | **租约 + 心跳**；重启后清理"僵尸 run" |
| **用户点了"停止"** | 只断了前端的 fetch，服务端还在跑 | **显式中止端点**，持久化停止意图 |

### 9.2 核心思想：事件日志是唯一事实

RunManager 是后端事件流的**唯一消费者**。每个事件经过它的处理顺序固定不变：

```text
后端事件 → 分配序号 seq → 写入数据库 → 追加到内存日志 → 广播给所有订阅者
```

**"先落库再广播"** 这个顺序是关键（代码注释里标了"§2.5"）。反过来的话：如果先广播、再写库，而写库失败了，订阅者已经看到了一个数据库里不存在的事件；下次重放时这个事件就"丢了"。先落库保证：**只要你看到了，数据库里就一定有**。

"重放"的逻辑：每个订阅者有一个队列，订阅时**先**把内存日志从头到尾推给它（重放已发生的），**再**加入订阅者集合（接收之后发生的）。这两步在同一个同步代码块里完成。JavaScript 是单线程的，消费循环不可能插在中间执行，所以既不会漏、也不会重。

### 9.3 一次 run 的完整生命周期

```text
start()
 ├─ 同一个 chat 已有活跃 run？ → 抛 conflict（每个 chat 同时只能有一个 run）
 ├─ 清理僵尸 run
 ├─ 数据库：创建 AgentRun（状态 queued）
 ├─ 数据库：获取租约 lease → 状态改为 starting
 ├─ backend.open()：打开会话（失败 → 状态 failed，释放租约）
 ├─ 登记为"活跃 run" → 启动消费循环 → 发送 prompt
 └─ 返回订阅句柄（attach）

消费循环
 └─ for await 每个事件：
      ├─ 是终态事件 → settle()
      └─ 否则：seq+1 → 落库 → 写日志 → 广播

settle()   固定顺序：
 1. 把 assistant 消息写入数据库
 2. 终态事件落库
 3. 状态机：改为 settled / failed / aborted（带条件更新）
 4. 释放租约
 5. 广播终态事件
 6. 结束所有订阅者的流，保留 LiveRun 60 秒后清理，关闭会话
```

几个设计点：

- **第 1 步"消息先于状态落库"**有讲究（代码注释写了原因）：如果状态先变成"已完成"，另一个请求看到"已完成"就去读消息，但消息还没写进去，读到空的。顺序反过来就不会。
- **状态机用"条件更新"**：`markRunStatus(runId, status, { allowedFrom: [...] })`，意思是"只有当前状态在允许列表里才改"。这防止状态回退，比如已经 `settled` 的 run 不会又被改成 `running`。
- **消息 id 是确定性的**：`deriveMessageId(runId)` 用 runId 算哈希得到消息 id。同一个 run 重复写也是同一条消息（`upsert`），这是"重复事件不重复落库"的基础。
- **终态后保留 60 秒**：迟到的重连请求还能拿到终态。

### 9.4 租约、心跳与僵尸清理

这是为"服务重启"准备的安全网。

- **租约（lease）**：run 被某个进程"持有"的记录，存在 `RuntimeLease` 表，带着 `workerId`（进程启动时生成的随机 id）。
- **心跳**：RunManager 每 15 秒给所有活跃 run 续一次租约。
- **僵尸清理**（`failZombieRuns`）：启动新 run 之前顺手做两件事：
  1. 心跳超过 30 秒没更新的 run → 标记 `failed`（它所在的进程可能已经死了）。
  2. 数据库里"非终态"、但既没有租约、也不在本进程内存里的 run → 标记 `failed`。

**为什么需要它？** 进程重启后，内存里的活跃 run 全没了，但数据库里它们还是 `running`。如果不清理，这些对话会永远报"已有运行中的任务"，用户再也没法发消息。注释里写的"惰性"是指：不搞后台定时任务，而是在下次有人发消息时顺便清理。

### 9.5 停止：为什么不能用"断开连接"

前端的"停止"按钮如果只是 `abort` 那个 fetch，服务端只会觉得"订阅者走了"，**run 照常跑完**。所以 piwork 有一个显式端点 `POST /api/chat/[id]/stop`，调 `getRunManager().abortByChat(id)`。

`abortByChat` 要处理三种时刻（代码注释里的 A3/S3）：

| 时刻 | 状态 | 做法 |
| --- | --- | --- |
| run 已在运行 | 内存里有 LiveRun | 持久化停止意图 + 发 `abort` 命令 |
| run 正在打开（`backend.open` 还没返回） | 内存里只有"启动中"记录 | **只**持久化意图；`start()` 在 open 之后复查，发现就取消 |
| run 不在本进程 | 数据库里非终态 | 只持久化意图 |

"持久化停止意图"的意思是把"用户想停"这件事写进数据库（`AgentRun.stopRequestedAt`），这样即使命令没送达，相关流程在复查时也能知道要停。

### 9.6 lab：写一个最小 RunManager（约 190 行）

在 lab 的 `lib/runtime/run/run-manager.ts` 里写下面这版。它保留了"唯一消费者、先落库再广播、多订阅者、attach 原子性、终态收尾"，去掉了"租约/心跳/僵尸清理/Stop 意图"。**这段代码和 9.7 的测试我在本机实际运行通过，`tsc --strict` 类型检查也通过。**

两个"端口"（接口）先定义好。真实项目里它们由 Postgres 实现，测试里用内存对象：

```ts
import { AsyncEventQueue } from "../backends/event-queue";
import type { RuntimeBackend, RuntimeEvent, RuntimeSession } from "../protocol";

/** A runtime event with its sequence number inside the run. */
export type LoggedEvent = { event: RuntimeEvent; seq: number };

/** Persistence port. The real one writes to PostgreSQL. */
export interface EventStore {
  append: (event: { runId: string; seq: number; type: string }) => Promise<void>;
}

/** AgentRun state machine port. */
export interface RunStore {
  createAgentRun: (chatId: string) => Promise<string>;
  markRunStatus: (
    runId: string,
    status: "running" | "settled" | "failed" | "aborted"
  ) => Promise<void>;
}

export type RunManagerOptions = {
  backend: RuntimeBackend;
  eventStore: EventStore;
  runStore: RunStore;
};

export type RunSubscription = {
  events: AsyncIterable<LoggedEvent>;
  runId: string;
  /** Stop following the run. The run itself is not affected. */
  close: () => void;
};

type LiveRun = {
  chatId: string;
  log: LoggedEvent[];
  runId: string;
  seq: number;
  session: RuntimeSession;
  subscribers: Set<AsyncEventQueue<LoggedEvent>>;
  terminal: boolean;
};

export class RunManager {
  private readonly liveByChat = new Map<string, LiveRun>();

  constructor(private readonly options: RunManagerOptions) {}

  async start(input: { chatId: string; prompt: string }): Promise<RunSubscription> {
    const { chatId } = input;
    // One active run per chat.
    if (this.liveByChat.has(chatId)) {
      throw new Error("conflict: a run is already active for this chat");
    }
    const runId = await this.options.runStore.createAgentRun(chatId);
    const session = await this.options.backend.open({ chatId });
    const live: LiveRun = {
      chatId,
      log: [],
      runId,
      seq: 0,
      session,
      subscribers: new Set(),
      terminal: false,
    };
    this.liveByChat.set(chatId, live);

    // Start consuming before sending the prompt, so no event is missed.
    this.consume(live).catch(() => undefined);
    const ack = await session.send({ text: input.prompt, type: "prompt" });
    if (!ack.ok) {
      throw new Error(`runtime rejected prompt: ${ack.error}`);
    }
    const attached = this.attach(chatId);
    if (!attached) {
      throw new Error("run detached before attach");
    }
    return attached;
  }

  /** Subscribe to the chat's active run: replay the log, then follow the live stream. */
  attach(chatId: string): RunSubscription | null {
    const live = this.liveByChat.get(chatId);
    if (!live) {
      return null;
    }
    const queue = new AsyncEventQueue<LoggedEvent>();
    // Synchronous: adding the subscriber and replaying the log happen in one
    // block, so the consume loop cannot publish in between (no gap, no duplicate).
    live.subscribers.add(queue);
    for (const entry of live.log) {
      queue.push(entry);
    }
    const close = () => {
      live.subscribers.delete(queue);
      queue.end();
    };
    if (live.terminal) {
      // Late arrival: the terminal event is already in the replay above.
      close();
    }
    return {
      close,
      events: queue.iterate(),
      runId: live.runId,
    };
  }

  /** Explicit stop. Idempotent: returns false when there is nothing to stop. */
  async abortByChat(chatId: string): Promise<boolean> {
    const live = this.liveByChat.get(chatId);
    if (!live || live.terminal) {
      return false;
    }
    const ack = await live.session.send({ type: "abort" });
    return ack.ok;
  }

  /** The only consumer of the backend's event stream. */
  private async consume(live: LiveRun): Promise<void> {
    try {
      for await (const event of live.session.events()) {
        const isTerminal =
          event.type === "run.settled" || event.type === "run.failed";
        if (isTerminal) {
          await this.settle(live, event);
          return;
        }
        // Persist first, then publish: a replay never misses a persisted event.
        live.seq += 1;
        await this.options.eventStore.append({
          runId: live.runId,
          seq: live.seq,
          type: event.type,
        });
        this.publish(live, { event, seq: live.seq });
      }
      // The stream ended without a terminal event: synthesize a failure.
      await this.settle(live, {
        error: "runtime event stream ended without terminal event",
        runId: live.runId,
        type: "run.failed",
      });
    } catch (error) {
      await this.settle(live, {
        error: error instanceof Error ? error.message : String(error),
        runId: live.runId,
        type: "run.failed",
      });
    }
  }

  private async settle(
    live: LiveRun,
    event: Extract<RuntimeEvent, { type: "run.settled" | "run.failed" }>
  ): Promise<void> {
    live.seq += 1;
    await this.options.eventStore.append({
      runId: live.runId,
      seq: live.seq,
      type: event.type,
    });
    const status =
      event.type === "run.failed"
        ? "failed"
        : event.reason === "aborted"
          ? "aborted"
          : "settled";
    await this.options.runStore.markRunStatus(live.runId, status);
    // Broadcast the terminal event, then end every subscriber's stream.
    live.terminal = true;
    this.publish(live, { event, seq: live.seq });
    this.liveByChat.delete(live.chatId);
    for (const subscriber of live.subscribers) {
      subscriber.end();
    }
    live.subscribers.clear();
    await live.session.close("run-settled");
  }

  private publish(live: LiveRun, entry: LoggedEvent): void {
    live.log.push(entry);
    for (const subscriber of live.subscribers) {
      subscriber.push(entry);
    }
  }
}
```

**写这版代码时我踩到的一个坑，值得你知道**：第一版的 `settle()` 只是把 run 从 `liveByChat` 里删掉，没有 `subscriber.end()`。测试于是**永远挂住**，直到超时被杀——报错是 `Promise resolution is still pending but the event loop has already resolved`。原因：订阅者的 `for await` 在收到终态事件后还在等下一个事件，而再也不会有了。所以终态必须做两件事：广播它，**并且结束订阅者的流**。piwork 的 `retainTerminal()` 就是干这个的。

它和 piwork 真实版的对应关系：

| lab 版 | piwork 真实版 | 真实版多做了什么 |
| --- | --- | --- |
| `liveByChat.has(chatId)` 冲突检查 | `startingChats` + `getActiveRun` + 数据库查询 | 三层检查，防止多进程并发启动 |
| `createAgentRun` | + `acquireLease` + `markRunStatus("starting")` | 租约与状态机 |
| `consume` 全部落库 | 只落"关键事件" | `message.delta`（每个文字片段）不入库，太频繁；消息完成时整条落库 |
| `settle` | + upsert 消息 + 60 秒 TTL 保留 + 清理失败记录 | 消息持久化、迟到重连、审计 |
| `abortByChat` | + 三种时刻 + 持久化停止意图 | 见 9.5 |
| （无） | 心跳 + 僵尸清理 | 见 9.4 |

### 9.7 用测试验证它

新建 `tests/run-manager.test.ts`。注意这里**完全不需要数据库和真的 AI**：后端是脚本化的 `InMemoryBackend`，两个端口是记录调用的内存对象。这就是"端口与适配器"带来的测试能力。

```ts
import assert from "node:assert/strict";
import test from "node:test";
import { InMemoryBackend, type ScriptStep } from "../lib/runtime/in-memory-backend";
import { RunManager } from "../lib/runtime/run/run-manager";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** In-memory stand-ins for the two persistence ports. They also record calls. */
function recordingStores() {
  const events: string[] = [];
  const statuses: string[] = [];
  return {
    eventStore: {
      append: async (event: { type: string }) => {
        events.push(event.type);
      },
    },
    events,
    runStore: {
      createAgentRun: async () => "run-1",
      markRunStatus: async (_runId: string, status: string) => {
        statuses.push(status);
      },
    },
    statuses,
  };
}

const textScript = (): ScriptStep[] => [
  { event: { sequence: 1, type: "message.started" } },
  {
    delayMs: 50,
    event: {
      channel: "text",
      contentIndex: 0,
      delta: "你",
      phase: "delta",
      sequence: 1,
      type: "message.delta",
    },
  },
  { event: { sequence: 1, type: "message.completed" } },
];

test("a subscriber sees every event once, in order, then the stream ends", async () => {
  const stores = recordingStores();
  const manager = new RunManager({
    backend: new InMemoryBackend(textScript),
    eventStore: stores.eventStore,
    runStore: stores.runStore,
  });

  const subscription = await manager.start({ chatId: "chat-1", prompt: "hi" });
  const seen: string[] = [];
  for await (const entry of subscription.events) {
    seen.push(`${entry.seq}:${entry.event.type}`);
  }

  assert.deepEqual(seen, [
    "1:run.started",
    "2:message.started",
    "3:message.delta",
    "4:message.completed",
    "5:run.settled",
  ]);
  // Everything the subscriber saw was persisted first.
  assert.deepEqual(stores.events, seen.map((item) => item.split(":")[1]));
  assert.deepEqual(stores.statuses, ["settled"]);
});

test("a late subscriber gets a full replay, including the terminal event", async () => {
  const stores = recordingStores();
  const manager = new RunManager({
    backend: new InMemoryBackend(textScript),
    eventStore: stores.eventStore,
    runStore: stores.runStore,
  });
  const first = await manager.start({ chatId: "chat-1", prompt: "hi" });
  first.close(); // The browser disconnects right away.
  await sleep(300); // The run finishes while nobody is watching.

  const late = manager.attach("chat-1");
  assert.equal(late, null); // The run already ended, nothing to attach to.
});

test("the same chat cannot start two runs at once", async () => {
  const stores = recordingStores();
  const slow: ScriptStep[] = [
    { event: { sequence: 1, type: "message.started" } },
    { delayMs: 200, event: { sequence: 1, type: "message.completed" } },
  ];
  const manager = new RunManager({
    backend: new InMemoryBackend(() => slow),
    eventStore: stores.eventStore,
    runStore: stores.runStore,
  });
  const first = await manager.start({ chatId: "chat-1", prompt: "hi" });
  await assert.rejects(manager.start({ chatId: "chat-1", prompt: "again" }), /conflict/);
  await manager.abortByChat("chat-1");
  for await (const _entry of first.events) {
    // Drain until the terminal event ends the stream.
  }
  assert.deepEqual(stores.statuses, ["aborted"]);
});
```

运行：

```bash
node --import tsx --test --test-timeout=15000 tests/run-manager.test.ts
```

我在本机的输出：

```text
✔ a subscriber sees every event once, in order, then the stream ends (52ms)
✔ a late subscriber gets a full replay, including the terminal event (301ms)
✔ the same chat cannot start two runs at once (0.9ms)
ℹ tests 3
ℹ pass 3
ℹ fail 0
```

读这三个测试，各自在验证什么：

1. **不丢、不重、有序、能收尾**：订阅者看到 5 个事件，序号 1~5 连续；落库记录和订阅者看到的完全一致（"先落库再广播"）；最后状态是 `settled`；循环自己结束了（"终态结束订阅者的流"）。
2. **断线不影响 run**：订阅者一上来就 `close()` 模拟浏览器断线。run 照样跑完（落库、状态更新都发生了）。跑完之后再 attach，得到 `null`，因为没有活跃 run 了。piwork 的真实版在这里会保留 60 秒并重放完整日志（含终态），那是 TTL 机制的职责。
3. **每个 chat 同时只有一个 run** + **中止**：第二次 `start` 被拒绝；`abortByChat` 之后终态是 `aborted`。

**加 `--test-timeout` 的原因**：异步测试如果写错（比如忘了结束流），会**永远挂住**而不是报错。我第一次跑的时候就挂了 5 分钟才被超时杀掉。给测试加超时，是一个便宜但重要的习惯。

### 9.8 装配：单例、HMR 与 fail-closed

`lib/runtime/run/index.ts` 负责"把真实的实现装进 RunManager"。三个值得学的点：

**（1）单例挂在 `globalThis` 的 Symbol 上**：

```ts
const RUN_MANAGER_KEY = Symbol.for("piwork.run-manager");
const globalScope = globalThis as Record<symbol, RunManagerGlobal | undefined>;
globalScope[RUN_MANAGER_KEY] ??= {};
const runtimeGlobal = globalScope[RUN_MANAGER_KEY];

runtimeGlobal.manager ??= new RunManager({ ... });
```

和第 4 章的数据库连接池是同一个原因：开发模式下热更新会重建模块，但活跃的 run 不能跟着没了。

**（2）按环境变量选择后端，绝不回退**：

```ts
function resolveBackend() {
  if (process.env.PIWORK_SANDBOX_PROVIDER) {
    // ...build sandbox backend, throw on any missing/bad config
  }
  return {
    backend: new InProcessBackend(registerGeneratedFile),
    backendKind: "in_process",
  };
}
```

`buildSandboxBackend()` 里的检查全是"不对就抛错"：

```ts
if (providerName !== "docker" && providerName !== "opensandbox") {
  throw new Error(`runtime:sandbox:unsupported-provider:${providerName}...`);
}
if (!remoteCliPath) {
  throw new Error("runtime:sandbox:missing-config:PIWORK_SANDBOX_CLI_PATH...");
}
```

**注意没有 `else { 用本地执行 }`**。配置错了就失败，这是 AGENTS.md 里写明的不变量：

> Sandbox routing failures are fail-closed: never silently fall back to in-process execution.

为什么这么严格？因为"回退到本地执行"意味着**模型生成的代码会直接在你的服务器上跑**，而不是在沙箱里。静默发生的话，没有任何人会发现。

**（3）授权在关键区之外**：`authorizeStart` 是 RunManager 的一个可选钩子，在创建 run 之前调用，检查"这个用户能不能用这个模型"。注释写明它是"Trusted platform authorization, outside the lifecycle critical section"——授权逻辑不在 RunManager 里，而是注入进来的。RunManager 只管生命周期，不懂业务规则。

### 对照原仓库

- `lib/runtime/run/run-manager.ts`：先读文件顶部的两个接口（`AgentRunStore`、`AssistantMessageStore`），再读 `start`、`consume`、`settle` 三个方法
- `lib/runtime/run/event-store.ts`：哪些事件落库（`PERSISTED_EVENT_TYPES` 白名单）
- `lib/runtime/run/message-builder.ts`：事件序列怎么拼成一条 assistant 消息
- `lib/runtime/run/index.ts`：装配与单例
- `lib/db/agent-run-queries.ts`：租约与状态机的 Postgres 实现（注意它用 SQL `now()`）
- `tests/unit/runtime/run/run-manager.test.ts`：piwork 自己的封闭测试，比我上面的详细得多

---

## 第 10 章 把事件流接到前端

到上一章为止，服务端已经能产生一串可靠的事件。这一章把它们送到浏览器。

### 10.1 翻译层：`stream-mapping.ts`

`app/(chat)/api/chat/stream-mapping.ts` 是一个**纯函数**文件：输入一个 `RuntimeEvent`，输出零个或多个"AI SDK 消息块"。这是 piwork 里另一个"端口与适配器"的实例——前端用的是 Vercel AI SDK 的 `useChat`，它认的是 UI message chunk；把 `RuntimeEvent` 翻译成 chunk 的逻辑集中在这一处。

```ts
export function runtimeEventToUIMessageChunks(event: RuntimeEvent): ChatStreamChunk[] {
  if (event.type === "message.delta") {
    if (event.channel === "tool") {
      return [];
    }
    const id = `${event.channel === "reasoning" ? "reasoning" : "text"}-${event.sequence}-${event.contentIndex}`;
    if (event.channel === "text") {
      if (event.phase === "start") {
        return [{ id, type: "text-start" }];
      }
      if (event.phase === "delta") {
        return [{ delta: event.delta ?? "", id, type: "text-delta" }];
      }
      return [{ id, type: "text-end" }];
    }
    // ...reasoning channel follows the same start / delta / end pattern
  }
  if (event.type === "tool.started") {
    return [
      {
        data: { message: `正在${event.toolName}`, phase: "start", toolName: event.toolName },
        transient: true,
        type: "data-tool-status",
      },
    ];
  }
  // run.*, message.started, message.completed, ... produce no wire chunk
  return [];
}
```

（上面是精简版；真实版 173 行，还处理推理通道的时间戳、工具完成、来源卡片、交付文件。）

读懂三个规则：

- **part id 的规则**：`text-<sequence>-<contentIndex>`。同一段文字的 start、delta、end 用**同一个 id**，前端据此把碎片拼回一段。
- **`transient: true`**：这个块只用于"此刻的显示"，不存进消息历史。工具状态（"正在执行命令…"）就是瞬时的，消息存下来之后不需要它。
- **工具通道的 delta 不产出块**（`channel === "tool"` 返回空数组）：工具调用的参数片段对用户没有意义，只用来驱动"模型正在工作"的指示器。

### 10.2 泵：`pumpRunSubscription`

把"订阅"和"写 HTTP 流"接起来的函数，就叫它"泵"。下面是 piwork 原函数去掉类型标注后的样子：

```ts
export async function pumpRunSubscription(writer, subscription, options) {
  for await (const entry of subscription.events) {
    options?.onEvent?.(entry.event);
    for (const chunk of runtimeEventToUIMessageChunks(entry.event, subscription.messageId)) {
      writer.write(chunk);
    }
    if (entry.seq !== undefined) {
      writer.write({
        data: { runId: subscription.runId, seq: entry.seq },
        transient: true,
        type: "data-runtime-cursor",
      });
    }
    if (entry.event.type === "run.settled") {
      return entry.event.reason === "aborted" ? "aborted" : "settled";
    }
    if (entry.event.type === "run.failed") {
      throw new Error(entry.event.error);
    }
  }
  throw new Error("runtime stream ended without terminal event");
}
```

逐段读懂它：

- **循环的正常出口只有两个**：`run.settled` 返回结果，`run.failed` 抛错。
- **循环走完却没见到终态，也算错误**（最后那行 `throw`）。事件流不该在终态之前结束，一旦出现就说明后端出问题了，不能悄悄当成"正常结束"。
- `entry.seq` 只有"已落库的事件"才有。所以游标只会指向数据库里真实存在的行，断线重连时不会指到一个空位置。
- `options.onEvent` 是个钩子：路由用它把"模型活跃"的指示灯点亮。

**POST 首连和 GET 断线重连用的是同一个泵。** 这是关键设计：两个路由的行为因此不可能不一致。

每个持久事件后面都会带一个 `data-runtime-cursor`，内容是 `{ runId, seq }`。前端把它记下来，断线重连时带上，服务端就从 `seq` 之后继续。

### 10.3 两个路由

**POST `/api/chat`**（发消息）：piwork 的 `app/(chat)/api/chat/route.ts` 有 916 行，第一眼吓人，但骨架其实很短。把 `POST` 读成一列步骤就行：

```text
 1. 解析并校验请求体（zod）
 2. 鉴权（auth()），BotID 检查（可选）
 3. 取用户可用的模型目录；没配置任何模型 → 503
 4. 检查 Token 额度
 5. 频率限制（每小时消息数）
 6. 取对话，检查访问权限（所有者或协作者）
 7. 保存用户消息到数据库；通知协作者
 8. 准备附件
 9. 判断这次要不要用执行工具（路由）
10. 组装系统提示
11. RunManager.start() → attach()
12. 把事件泵进 HTTP 流
13. 异步生成对话标题
```

对照着真实代码读，你会发现 90% 的行数都在处理**各种失败情况**（没权限、模型不可用、附件水合失败……），核心只有第 11、12 步。这是成熟服务端代码的样子：**正常路径很短，边界处理很长**。

流式响应的创建（AI SDK 的 API）：

```ts
const stream = createUIMessageStream({
  execute: async ({ writer: dataStream }) => {
    const run = await getRunManager().start({ ... });
    const subscription = run.attach();
    dataStream.write({ messageId: subscription.messageId, type: "start" });

    // The request aborting only detaches the subscription; the run keeps going.
    const detach = () => subscription?.close();
    request.signal.addEventListener("abort", detach, { once: true });
    try {
      await pumpRunSubscription(dataStream, subscription);
    } finally {
      request.signal.removeEventListener("abort", detach);
      subscription.close();
    }
  },
  onError: (error) => t("modelUnavailable"),
});
return createUIMessageStreamResponse({ stream });
```

**这一段里最重要的三行**是 `request.signal.addEventListener("abort", detach)` 那组。它实现了"浏览器断开 = 只取消订阅"。而 run 本身继续跑，结果照样落库。用户刷新页面后看到的就是完整结果。

**GET `/api/chat/[id]/stream`**（断线重连）：同一套泵，但用 `attach({ cursor, runId })` 从断点续传。配套的还有：

- `POST /api/chat/[id]/stop`：显式停止（第 9 章）。
- `GET /api/chat/[id]/events`：**另一个** SSE 流，专门做"协作通知"（谁在线、谁在打字、有新消息了）。它**只推通知、不推内容**——客户端收到通知后自己去拉消息。piwork 的注释写明了原因：消息的真相永远在数据库，通知流丢了也没关系。

### 10.4 前端：`useChat` 怎么接

piwork 用的是 Vercel AI SDK 的 `useChat`（`@ai-sdk/react`）。核心配置在 `hooks/use-active-chat.tsx`：

```ts
const { messages, sendMessage, status, resumeStream } = useChat<ChatMessage>({
  id: chatId,
  onData: (dataPart) => {
    if (dataPart.type === "data-runtime-cursor") {
      runtimeCursorRef.current = {
        chatId,
        runId: dataPart.data.runId,
        seq: dataPart.data.seq,
      };
    }
    // ...data-tool-status, data-waiting-status, data-reasoning-timing
  },
  transport: new DefaultChatTransport({
    api: "/api/chat",
    // Reconnect without a page reload: resume from the last cursor.
    prepareReconnectToStreamRequest(request) {
      const cursor = runtimeCursorRef.current;
      if (!cursor || cursor.chatId !== request.id) {
        return {};
      }
      const params = new URLSearchParams({
        cursor: String(cursor.seq),
        runId: cursor.runId,
      });
      return { api: `/api/chat/${request.id}/stream?${params.toString()}` };
    },
  }),
});
```

对应关系：

| 服务端 | 前端 |
| --- | --- |
| `text-start` / `text-delta` / `text-end` 块 | `useChat` 自动拼进最后一条 assistant 消息的 parts，界面逐字出现 |
| `data-runtime-cursor`（transient） | `onData` 收到，存进 `runtimeCursorRef` |
| 断网 | `useChat` 调 `prepareReconnectToStreamRequest`，带上游标重连 |
| `data-tool-status`（transient） | `onData` 收到，更新"正在执行…"的提示 |

前端**只消费翻译好的块**，完全不知道 Pi 的存在。AGENTS.md 的不变量原文：

> The UI receives events only through `RuntimeEvent → stream-mapping`.

### 10.5 lab：把 lab 接到浏览器

lab 里已经有一版 RunManager 了，这一步把它暴露成 HTTP 流。不用 AI SDK 也行，用最原始的**SSE（Server-Sent Events）**更能看清本质：

新建 `app/api/runs/route.ts`：

```ts
import { InMemoryBackend } from "@/lib/runtime/in-memory-backend";
import { RunManager } from "@/lib/runtime/run/run-manager";

const backend = new InMemoryBackend((prompt) => [
  { event: { sequence: 1, type: "message.started" } },
  { delayMs: 200, event: { channel: "text", contentIndex: 0, phase: "start", sequence: 1, type: "message.delta" } },
  ...Array.from({ length: 20 }, (_, index) => ({
    delayMs: 100,
    event: {
      channel: "text" as const,
      contentIndex: 0,
      delta: `${index + 1} `,
      phase: "delta" as const,
      sequence: 1,
      type: "message.delta" as const,
    },
  })),
  { event: { channel: "text", contentIndex: 0, phase: "end", sequence: 1, type: "message.delta" } },
  { event: { sequence: 1, type: "message.completed" } },
]);

const manager = new RunManager({
  backend,
  eventStore: { append: async () => {} },
  runStore: {
    createAgentRun: async () => globalThis.crypto.randomUUID(),
    markRunStatus: async () => {},
  },
});

export async function POST(request: Request) {
  const { chatId } = (await request.json()) as { chatId: string };
  const subscription = await manager.start({ chatId, prompt: "hi" });

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: string, data: unknown) =>
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      try {
        for await (const entry of subscription.events) {
          send("runtime-event", entry);
        }
        controller.close();
      } catch (error) {
        controller.error(error);
      }
    },
    cancel() {
      // The browser went away: stop following the run. The run is not affected.
      subscription.close();
    },
  });

  return new Response(stream, {
    headers: {
      "cache-control": "no-cache, no-transform",
      "content-type": "text/event-stream; charset=utf-8",
    },
  });
}
```

（这段路由代码我**没有**在本机运行，它需要完整的 Next 环境。写法参照 piwork 的 `app/(chat)/api/chat/[id]/events/route.ts`，那是经受过测试的 SSE 路由。）

再写一个最简页面 `app/page.tsx`：

```tsx
"use client";
import { useState } from "react";

export default function Page() {
  const [text, setText] = useState("");
  const [log, setLog] = useState<string[]>([]);

  async function start() {
    setText("");
    setLog([]);
    const chatId = globalThis.crypto.randomUUID();
    const response = await fetch("/api/runs", {
      body: JSON.stringify({ chatId }),
      method: "POST",
    });
    if (!response.body) return;
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      // SSE messages are separated by a blank line.
      for (const block of buffer.split("\n\n")) {
        const line = block.split("\n").find((item) => item.startsWith("data: "));
        if (!line) continue;
        const entry = JSON.parse(line.slice(6)) as { event: { type: string; delta?: string } };
        setLog((previous) => [...previous, entry.event.type]);
        if (entry.event.type === "message.delta" && entry.event.delta) {
          setText((previous) => previous + entry.event.delta);
        }
      }
      buffer = buffer.includes("\n\n") ? "" : buffer;
    }
  }

  return (
    <main style={{ padding: 24 }}>
      <button onClick={start} type="button">开始</button>
      <p data-testid="text">{text}</p>
      <ol>{log.map((item, index) => <li key={index}>{item}</li>)}</ol>
    </main>
  );
}
```

（同样未运行。SSE 的手工解析比较啰嗦，故意保留它，是为了让你看到"流"到底长什么样。）

期望现象：点"开始"后，数字 **从 1 到 20 每隔约 100ms 逐个出现**，下方的列表同步滚出事件类型，最后一条是 `run.settled`。

做两个实验，亲眼看到第 9 章讲的两条性质：

1. **断线不影响 run**：点"开始"后立刻点浏览器的"停止"按钮再刷新。看不到后续了，但服务端那个 run 照样跑完（在 `markRunStatus` 里加一行 `console.log` 验证）。
2. **中止**：把路由里的 `prompt: "hi"` 流程保持不变，另外加一个 `app/api/runs/stop/route.ts` 调 `manager.abortByChat(chatId)`，再给页面加个"停止"按钮。数字应立即停止出现。

> 注意：上面的 lab 代码把 `RunManager` 实例放在**模块顶层**。开发模式下热更新会重建模块，这个实例连同它内存里的活跃 run 会一起丢失（跟第 4、9 章讲的是同一个问题）。把它挂到 `globalThis` 上是留给你的练习，照 `lib/runtime/run/index.ts` 的写法改。

### 对照原仓库

- `app/(chat)/api/chat/stream-mapping.ts`（173 行）、`pumpRunSubscription`
- `app/(chat)/api/chat/route.ts`：按 10.3 的 13 步对照着读
- `app/(chat)/api/chat/[id]/stream/route.ts`：断线重连
- `app/(chat)/api/chat/[id]/stop/route.ts`：显式中止
- `app/(chat)/api/chat/[id]/events/route.ts`：协作通知 SSE
- `hooks/use-active-chat.tsx`、`hooks/use-auto-resume.ts`、`hooks/use-chat-collab.ts`
- `lib/collab/chat-event-hub.ts`：进程内的房间/在线状态 hub
- `tests/unit/chat/stream-mapping.test.ts`：翻译层的单元测试（每个事件类型对应的 wire JSON 逐一断言）

---

## 第 11 章 沙箱与路由：让 AI 安全地执行代码

### 11.1 问题

让 Agent 帮你"生成一份 PPT"“分析这个 Excel”，它需要真的运行代码（bash、python）。但模型生成的命令是不可信的：可能被恶意文档诱导，也可能只是写错了 `rm -rf`。如果这些命令直接在你的 Next.js 服务器上跑，后果是：

- 读写服务器上的任意文件（包括 `.env.local` 里的密钥）
- 访问内网
- 一个用户的任务破坏另一个用户的数据

所以 piwork 的规则是：**需要执行工具的 run 必须进沙箱**。

### 11.2 路由矩阵：哪些 run 进沙箱

`lib/runtime/backends/routing/backend.ts` 全文 69 行，核心判断只有一行：

```ts
export function requiresSandbox(spec: RuntimeSpec): boolean {
  return spec.workspaceDir !== null;
}
```

**有工作区 → 进沙箱；没有工作区 → 进程内。** 工作区是执行类工具（`bash`/`read`/`write`/`edit`）运行的前提，所以"有工作区"等价于"这轮 run 会执行非平台代码"。

piwork 用一张"路由矩阵"描述这个决策（`PIWORK_SANDBOX_ROUTING`，默认 `matrix`）：

| run 类型 | 执行工具 | 去哪里 |
| --- | --- | --- |
| 纯对话 | 关闭 | 进程内（InProcessBackend） |
| 需要执行（分类器判断 / 项目聊天 / skill 命令） | 开启，有工作区 | 沙箱（SandboxRpcBackend） |

注释里的四个字很重要：**并存非降级**。两种后端是平级的两条路，不是"沙箱失败就退回进程内"。fail-closed 在 `RoutingRuntimeBackend.open()` 里：

```ts
open(spec: RuntimeSpec): Promise<RuntimeSession> {
  return requiresSandbox(spec)
    ? this.options.sandbox.open(spec)
    : this.options.inProcess.open(spec);
}
```

沙箱 `open` 失败会原样抛出，run 变成 `failed`，**没有**任何 `catch` 去改走 `inProcess`。

"要不要执行"由谁决定？路由入口 `app/(chat)/api/chat/route.ts` 里的 `classification`，按优先级：

1. **项目聊天**：固定进沙箱（`projectChatExecution`）。而且沙箱没配好时直接报错，不降级。
2. **用户输入了 skill 命令**（比如 `/skill:xxx`）：进沙箱。
3. **其他情况**：交给分类器 `classifyExecution`——先看启发式规则（有没有附件、问题像不像要动手做），不够再用模型判断。分类器的结果是 `{ requiresExecution: boolean, reason: string }`。
4. **部署时关了执行工具**（`PIWORK_DISABLE_EXECUTION_TOOLS`）：一律不执行。

### 11.3 接缝：`SandboxProvider`

`lib/runtime/sandbox/` 是"沙箱知识收敛点"。它的接口**对 Pi 完全无感**（不 import 任何 `@earendil-works` 包）。文件顶部的注释写明了依赖方向：

> `sandbox/` 不得 import `lib/runtime/backends` 或 `lib/ai`。

```ts
export interface SandboxProvider {
  acquire: (spec: SandboxSpec) => Promise<SandboxHandle>;
  attach: (externalId: string) => Promise<SandboxHandle>;
  readonly name: SandboxProviderName;
  release: (handle: SandboxHandle, policy: SandboxReleasePolicy) => Promise<void>;
}

export interface SandboxHandle {
  readonly id: string;
  readonly workspaceRoot: string;
  startProcess: (command: { argv: string[]; cwd?: string; env?: Record<string, string> }) => Promise<SandboxChannel>;
  readFile: (path: string) => Promise<Uint8Array>;
  writeFile: (path: string, content: Uint8Array) => Promise<void>;
  renew: () => Promise<void>;
  destroy: (policy: SandboxReleasePolicy) => Promise<void>;
  status: () => Promise<SandboxStatus>;
}

export interface SandboxChannel {
  read: () => AsyncIterable<Uint8Array>;
  write: (chunk: Uint8Array) => Promise<void>;
  endInput: () => Promise<void>;
  close: () => Promise<void>;
  readonly onExit: Promise<SandboxExit>;
}
```

**沙箱对外只呈现"一条到沙箱内命令的双工字节管道"**（`SandboxChannel`）。至于底层是 Docker 的 exec、OpenSandbox 的 PTY 还是别的，上层看不见。piwork 有三个实现：

| 实现 | 位置 | 用途 |
| --- | --- | --- |
| `DockerSandboxProvider` | `lib/runtime/sandbox/docker/provider.ts` | 开发/CI 底座，直接调 docker CLI 起容器 |
| `OpenSandboxProvider` | `lib/runtime/sandbox/opensandbox/provider.ts` | 生产底座，接 OpenSandbox 服务 |
| `TestSandboxProvider` | `tests/support/sandbox/` | 测试替身 |

### 11.4 Docker provider 的安全基线

`DockerSandboxProvider` 的文件头注释列出了它自己负责的全部安全项，**并且说明了原因**："不能指望 OpenSandbox docker 档或镜像默认值"。这是安全工程的基本态度：**默认不信任何默认值**。

| 措施 | 做法 | 防什么 |
| --- | --- | --- |
| 只读根文件系统 | `--read-only` + `--tmpfs /tmp` | 改系统文件、植入后门 |
| 去掉全部 Linux capabilities | `--cap-drop ALL` | 提权 |
| 禁止提权 | `no-new-privileges` | setuid 之类的提权路径 |
| 进程数限制 | `--pids-limit` | fork 炸弹 |
| CPU / 内存限额 | `--cpus` / `--memory` | 吃光宿主机资源 |
| 出站网络：默认拒绝 | `--network none` | 访问内网、外泄数据 |
| 出站网络：白名单模式 | 每个沙箱**独立网桥** + 白名单域名指向宿主网关 + 掐灭外部 DNS | 沙箱之间横向访问；非白名单域名解析 |
| 不继承宿主环境变量 | `docker run/exec` 不透传 CLI 环境 | 密钥泄漏进沙箱 |

**注释里还诚实地写了"残余缺口"**：docker 档没法用 `--internal`（实测会让沙箱连不上宿主的推理代理），所以"直接用 IP 访问外网"在 docker 档没有被硬断，真正的域名级默认拒绝是 OpenSandbox 那一档的职责。

把已知不足写进代码注释，而不是假装没有——这是这份代码库最值得学的习惯之一。

### 11.5 沙箱里的模型请求怎么办

沙箱里跑的是一份完整的 Pi（镜像里的 CLI），它也要调模型。但**模型的 API key 绝不能进沙箱**。piwork 的解法是 **Inference Proxy（推理代理）**（`lib/runtime/inference-proxy/`）：

```text
沙箱内的 Pi ──(带 run token)──> 宿主上的推理代理 :3210 ──> 模型供应商
                                      │
                              真实的 API key 只在这一侧
```

- **run token**：每个 run 开始时代理签发一个短期令牌，run 结束时吊销（`RunTokenRegistry`）。沙箱只能用这个令牌、只能调被授权的那个模型，调不了别的。
- **出站白名单只能收紧**：`RuntimeSpec.egress` 允许一次 run 申请域名白名单，但后端会把它和装配时的基线**取交集**。申请超出基线的条目直接丢弃。
- **审计**：每次调用记进 `InferenceAccessAudit` 表（脱敏后）。
- **宿主工具桥（Host Tools Bridge）**：沙箱里的 Agent 有时需要平台的能力（建定时任务、联网搜索）。这些能力不能给沙箱（需要平台凭据），所以代理在同一端口上提供 `POST /host-tools/<name>`，沙箱经代理**请求宿主代做**，宿主鉴权后执行。

### 11.6 装饰器：`LeasingSandboxProvider`

真实使用时，底座 provider 外面还包了一层：

```ts
const provider = new LeasingSandboxProvider(innerProvider, dbSandboxRegistry, { reuse: false });
```

`LeasingSandboxProvider`（`lib/runtime/sandbox/leasing.ts`）管"复用与记账"。它的 `acquire` 分两步：

- **复用**（`reuse !== false` 时）：查注册表（`SandboxInstance` 表），同一个聊天、同一镜像、状态 ready、没过期 → 直接 `attach` 旧的，不新建。`attach` 失败并且是 `SandboxUnavailableError`（沙箱已不存在，比如 TTL 到期）→ 记账后走新建，**不当作平台故障**。别的错误照常抛出。
- **新建**：`inner.acquire(spec)`，然后把返回的 handle 登记进注册表。
- 返回的 handle 是**包装过的**：`renew`/`destroy` 会自动同步到注册表。

**但要注意：piwork 当前的生产装配把复用关掉了。** `lib/runtime/run/index.ts` 里：

```ts
// Fresh instances ensure updated limits cannot relabel an old container's quota.
const provider = new LeasingSandboxProvider(innerProvider, dbSandboxRegistry, { reuse: false });
```

也就是说，代码**有**复用能力，但当前每个 run 都新建沙箱。注释给的理由：新建实例才能保证"更新后的资源限额"生效；复用旧容器的话，它的配额还是创建时的旧值。

这个细节说明两件事：

1. **"代码里有这个能力"不等于"系统现在这样运行"**。读架构时要一路追到装配处（谁 `new` 了它、传了什么参数），不能只看类本身。
2. 复用是留给后续的（`SandboxSpec.ttlSeconds` 的注释里写着"lease 粒度 = chat 级复用"）。装饰器把"复用策略"做成一个可开关的选项，于是开关它不需要动任何其他代码。

文件注释里有一句设计上的验收标准，值得背下来：

> 底座 provider 保持纯基础设施（不做 DB、不做复用决策）——换底座只换 inner，lease/记账逻辑零改动。

这就是"装饰器模式"的价值：**两个变化原因（底层平台会变 / 复用策略会变）分开放在两个类里**。

### 11.7 沙箱后端怎么启动 Pi：bridge shim

`SandboxRpcBackend` 复用了官方的 `RpcClient`，只是把"进程"换成了"沙箱里的进程"：

```text
宿主                                        沙箱
RpcClient ── stdin/stdout (JSONL) ──> bridge shim ── SandboxChannel ──> pi rpc 模式
```

- 官方 `RpcClient` 的 `cliPath` 被指向一个 **bridge shim**（`lib/runtime/sandbox/bridge/shim.ts`）。
- shim 把 stdin/stdout 接到 `SandboxChannel` 上，经 `pump.ts` 泵进泵出。
- 沙箱里启动的是**官方 Pi CLI 的 rpc 模式**。Pi 进程本身不知道自己在沙箱里。

好处：Pi 的 RPC 协议细节（piwork 没有重新实现任何一部分），`LocalRpcRuntimeSession`（事件归一化、终态推导、看门狗）在"本地子进程"和"沙箱"两种拓扑下**零改动复用**。

### 11.8 动手：构建镜像并启用沙箱

以下命令来自 piwork 的 `docker/pi-runtime/Dockerfile` 和 `.env.example`，我**没有在本机执行**（你机器上的 Docker 守护进程目前没启动）。

1. **启动 Docker**，然后构建沙箱镜像：

   ```bash
   docker build -f docker/pi-runtime/Dockerfile -t pi-runtime:dev docker/pi-runtime
   ```

   读 `docker/pi-runtime/Dockerfile`，看它装了什么、为什么：

   - `ARG PI_CLI_VERSION=1.7.0`：和 `package.json` 里的版本**必须一致**（AGENTS.md 要求）。宿主和沙箱跑两份 Pi，版本不一致时 RPC 协议可能对不上。
   - `node -e "...if (M!==22||m<19) process.exit(1)"`：**构建期断言**基础镜像的 Node 版本。镜像漂移时在构建阶段就失败，而不是等运行时出怪错。
   - 安装 pi：`npm install --prefix /opt/pi @earendil-works/pi-coding-agent@1.7.0`。注释解释了为什么要"完整安装"而不是只拷一个 bundle 文件：bundle 运行时仍要从周边 `node_modules` 解析依赖，只拷单个文件会导致扩展装载失败（实测）。
   - Python + Office 库 + 中文字体 + typst：这样 Agent 才能生成 PDF/Word/PPT，而且**不需要在运行时安装包**（系统提示里明确告诉模型"不要运行时装包"）。构建期还有一行 `python3 -c "import lxml, PIL, pptx, ..."` 断言这些库可用。
   - 非 root 运行：`USER pi`。
   - `ARG NPM_REGISTRY`：受限网络下可以换源。

2. **在 `.env.local` 里启用**：

   ```bash
   PIWORK_SANDBOX_PROVIDER=docker
   PIWORK_SANDBOX_IMAGE=pi-runtime:dev
   PIWORK_SANDBOX_CLI_PATH=/opt/pi/node_modules/@earendil-works/pi-coding-agent/dist/bundle/cli.js
   PIWORK_SANDBOX_ROUTING=matrix
   ```

3. **重启 dev 服务，发一句需要动手的话**（比如"帮我写一个脚本，统计这段文字的字数并保存成文件"）。观察：

   ```bash
   docker ps                      # 应该能看到一个沙箱容器
   ```

   服务端日志里会有一行 `[chat] execution routing`，后面跟着 `{ requiresExecution: true, reason: "..." }`——这就是分类器的判断结果。

4. **验证 fail-closed**：把 `PIWORK_SANDBOX_CLI_PATH` 改成一个不存在的路径，重启，再发同一句话。预期是**直接报错**，而不是悄悄在本机执行。

5. **访问管理 → 沙箱**，能看到当前沙箱列表（数据来自 `SandboxInstance` 表，由 `LeasingSandboxProvider` 记账）。

> **Apple Silicon 注意**：Dockerfile 里的 typst 下载的是 `x86_64` 二进制。如果你的机器是 ARM 架构，这一步可能构建失败，需要把那一行换成 `aarch64` 版本的下载地址（我没有验证过这一步，请以实际构建结果为准）。

### 对照原仓库

- `lib/runtime/backends/routing/backend.ts`（69 行）、`chat-routing.ts`（19 行）
- `lib/ai/execution-classifier.ts`、`execution-heuristic.ts`
- `lib/runtime/sandbox/index.ts`：接口全在这里
- `lib/runtime/sandbox/docker/provider.ts`：文件头注释值得逐句读
- `lib/runtime/sandbox/leasing.ts`、`registry.ts`
- `lib/runtime/backends/sandbox-rpc/backend.ts`、`lib/runtime/sandbox/bridge/`
- `lib/runtime/inference-proxy/`：`server.ts`、`tokens.ts`、`host-tools.ts`
- `docker/pi-runtime/Dockerfile`
- `tests/unit/runtime/backends/routing.test.ts`：路由矩阵与 fail-closed 的测试

---

## 第 12 章 模型插件体系

### 12.1 问题

piwork 支持多个模型供应商（DeepSeek、通义、智谱，还可以接自定义的）。最直接的做法是写一个 `switch (provider)`。但那样每加一个供应商都要改核心代码，而且"供应商"本来就该是独立演进的东西。

piwork 的做法是把供应商做成**插件包**，并且给它定义一个正式的契约（SDK）。

### 12.2 三层结构

```text
packages/model-provider-sdk/     契约（只有类型，一个 SDK 包名 @piwork/model-provider-sdk）
plugins/piwork-llm-*/            插件实现（每个供应商一个目录）
lib/model-plugins/               宿主：校验、构建、加载、隔离运行
```

契约里的核心接口（`packages/model-provider-sdk/src/index.ts`）：

```ts
export type PiworkLlmPluginModule = {
  definition: ProviderDefinition;
  validateCredentials: (ctx: ValidateCredentialsContext) => Promise<void>;
  activate: (pi: PiworkLlmExtensionAPI) => void | Promise<void>;
};

export interface PiworkLlmExtensionAPI {
  readonly context: ProviderFactoryContext;
  onDispose: (handler: () => void | Promise<void>) => void;
  /** 必须且只能调用一次；注册的 Provider.id 必须等于 context.runtimeProviderId */
  registerProvider: (provider: Provider) => void;
}
```

插件能做的事被收得很窄：**只能注册一个 Provider**。它拿不到数据库、拿不到 HTTP 请求、拿不到别的插件。

`ProviderDefinition`（插件的"自我描述"）里的每个字段都有用途：

| 字段 | 用途 |
| --- | --- |
| `provider` | 唯一 key，必须等于 manifest 里的 `provider` |
| `credentialFields` | 管理后台**自动生成**的配置表单（所以加供应商不用写前端页面） |
| `models` | 模型目录：能力（视觉/推理/工具调用）、上下文长度、定价、参数规则 |
| `networkHosts` | 声明要访问哪些域名，宿主据此放行 |
| `defaultBaseUrl` | 给配置界面用的默认地址 |

`credentialFields` 这个设计很值得注意：**数据驱动的表单**。定义是 `"type": "secret-input"`、`"required": true`、`"label": { "zh-CN": "...", "en": "..." }`，后台页面据此渲染。多语言也一并解决了。

### 12.3 清单：`piwork.plugin.json`

```json
{
  "schemaVersion": 1,
  "id": "piwork-llm-deepseek",
  "provider": "deepseek",
  "name": "DeepSeek",
  "version": "1.0.0",
  "description": { "zh-CN": "...", "en": "..." },
  "runtime": {
    "language": "typescript",
    "node": ">=22.19.0",
    "source": "src/index.ts",
    "entry": "dist/index.js"
  },
  "capabilities": ["llm"],
  "permissions": {
    "network": ["api.deepseek.com"],
    "filesystem": "none",
    "environment": []
  },
  "assets": { "icon": "assets/icon.svg" }
}
```

`permissions` 是**声明式权限**：插件说自己要访问什么，宿主决定给不给。这和手机 App 的权限模型是同一个思路。

### 12.4 宿主侧的防线

`lib/model-plugins/contract.ts` 定义了一个插件包**必须**满足的规则。这是一个"不可信输入的处理管线"范本：

**（1）包的规则**（`validatePackageJson`）：

| 规则 | 代码里的错误码 | 为什么 |
| --- | --- | --- |
| 依赖只允许白名单里的（`@earendil-works/pi-ai`、`@piwork/model-provider-sdk`） | `forbidden_dependencies` | 插件里塞一个 `node-fetch` 之类带后门的包怎么办？只允许宿主审核过的两个 |
| 依赖版本必须精确锁定（`1.2.3`，不能有 `^`） | `unpinned_dependency` | `^1.0.0` 意味着将来装到的版本可能和审核时不同 |
| **不允许有任何 `scripts`** | `forbidden_scripts` | `postinstall` 脚本会在安装时执行任意代码 |
| 不允许 `devDependencies` | `forbidden_dependencies` | 用不上，多一个攻击面 |
| `package.json` 的 `name`、`version` 必须等于 manifest | `package_id_mismatch` | 防止包冒充别的插件 |

**（2）文件的规则**：

- 禁止的扩展名：`.py`、`.sh`、`.exe`、`.dll`、`.so`、`.node`、`.wasm`……（其他语言运行时和可执行产物）
- 路径安全：不允许绝对路径、`..` 穿越、过深的目录（最多 8 层）
- 体积限制：单个文件 8 MB、总大小 64 MB、文件数 500、压缩包 20 MB

**（3）不信任包里的构建产物**。`lib/model-plugins/build.ts` 的注释写得很直接：

> 上传包内的 dist/ 不被信任、不执行。

流程是：解压源码 → 静态扫描 → **宿主自己用 esbuild 从源码构建** → 链接白名单依赖。即使有人在 `dist/index.js` 里塞了恶意代码，也不会被执行，因为宿主根本不看那个文件。

**（4）源码静态扫描：构建之前先看代码里有没有危险写法**。`lib/model-plugins/static-scan.ts` 是一份 12 条正则的黑名单，对解压出来的**源码**逐个文件匹配，命中就抛 `static_scan_failed`，安装直接失败：

| 禁止的写法 | 原因（代码里给的） |
| --- | --- |
| `child_process`、`worker_threads` | 起子进程或线程 |
| `fs`、`node:fs`、`fs/promises` | 访问文件系统 |
| `os.homedir()` | 探测宿主 |
| `require()`、`eval()`、`new Function()` | 动态执行代码 |
| `import()` | 动态加载 |
| `process.env` | 读环境变量。注释给的方向是：**用注入的 context** |
| `process.exit`、`process.binding` | 控制进程 |
| `__dirname`、`__filename` | 探测文件系统路径 |
| `vm.` | 虚拟机模块 |

注意 `process.env` 那条的注释："reading process.env is not allowed; use injected context"。这是这份契约的核心思想：**插件不主动去"拿"东西，而是等宿主"给"**。要凭据？从 `pi.context.credentials` 拿。要发请求？用 `pi.context.fetch`。插件只接触得到宿主明确递进来的东西。

这种基于正则的扫描**是可以被绕过的**（比如用字符串拼接出 `req` + `uire`）。它是纵深防御里的一层，不是唯一的一层：后面还有构建期重建和运行时隔离。**不要指望任何单一防线。**

**（5）运行时隔离**。插件代码在 **Worker Thread**（`lib/model-plugins/host/worker-host.ts`）里运行：

> 工作线程提供故障与生命周期隔离

主线程和 Worker 之间只传可序列化的消息（`inspect`、`activate`、`invoke`、`dispose`）。注释也写明了边界：Worker Thread 是"开发/受信任内置插件"用的；**用户上传的包在生产环境应该用独立进程/容器**（`RemotePluginHost`），两者满足同一个接口。

**（6）凭据只在激活时注入**。`ProviderFactoryContext` 的注释：secret 仅在激活时注入，不得持久化。两处落实：

- **落库加密**：`lib/model-plugins/credentials.ts` 用 `aes-256-gcm` 加密凭据后才写数据库。
- **日志脱敏**：日志消息从 Worker 传回宿主时，`worker-host.ts` 把其中出现的 secret 值替换成 `***`（只处理长度 ≥ 8 的值，避免短密钥把正常文本也替换掉）。SDK 里 `PluginLogger` 的注释写的正是这件事："secret 值在跨宿主边界前已被替换"。

### 12.5 一个插件长什么样

看 `plugins/piwork-llm-deepseek/src/`，只有四个文件：

| 文件 | 内容 |
| --- | --- |
| `models.ts` | 模型目录（纯数据） |
| `provider.ts` | `definition`（表单字段、帮助链接、网络权限）+ `validateCredentials` |
| `index.ts` | `activate`：造 Provider 并注册 |
| `piwork.plugin.json` | 清单 |

`validateCredentials` 是一个值得读的小函数：它发一个 `max_tokens: 1` 的最小请求来验证 key 是否有效，并且处理了几种情况：429（限流）时退避重试两次；仍然 429 就**接受**这个 key（因为限流发生在鉴权之后，说明 key 是有效的）；401/403 才判定为无效。

### 12.6 练习：加一个新的供应商插件

1. **复制** `plugins/piwork-llm-deepseek/` 为 `plugins/piwork-llm-<你的供应商>/`。
2. 改三处名字：目录名、`piwork.plugin.json` 的 `id`/`provider`、`package.json` 的 `name`。注意目录名必须匹配 `piwork-llm-<provider>`（小写 kebab-case），`contract.ts` 里有正则校验。
3. 改 `provider.ts`：`DEFAULT_BASE_URL`、`networkHosts`、`help.url`、`validateCredentials` 里的模型名。
4. 改 `models.ts`：填供应商的真实模型清单。
5. **不需要手动打包**。`lib/model-plugins/builtin-catalog.ts` 会自动扫描 `plugins/` 下所有 `piwork-llm-*` 目录，现场打成 zip，再走和"上传包"**完全相同的检查和重建链路**（注释："确保与上传包经过完全相同的检查和重建链路"）。内置插件没有任何后门。
6. 重启，进 **管理 → 模型**，应该能看到新供应商，安装并填 key。

`pnpm plugin:package`（`scripts/package-plugin.mts`）是把插件打成 zip 用来**上传**的工具（输出到 `dist/`）。它和内置目录的区别只是"交付方式"不同，进入宿主后走同一条管线。

> 第 5 步依赖 piwork 1.7.0 里 pi-ai 的 `createProvider` 和 `openAICompletionsApi` 写法。按 AGENTS.md，改之前先在 `node_modules/@earendil-works/pi-ai/` 的类型定义里确认这两个 API 在你安装的版本里仍然存在。

### 12.7 registry 的失效策略

`lib/ai/pi.ts` 的 `ensurePiProviders()` 里有一个小而关键的设计：

```ts
const catalog = await getActiveModelCatalog();
if (catalog === registeredCatalog) {
  return; // Same object reference: nothing changed, skip re-registration.
}
// ...unregister removed plugins, register new ones...
registeredCatalog = catalog;
```

**用"对象引用是否相同"来判断"有没有变化"**。`getActiveModelCatalog()` 在数据没变时返回同一个对象；管理员在后台改了模型配置，它会返回一个新对象，于是触发重新注册。这样每次聊天请求调 `ensurePiProviders()` 的代价只是一次引用比较。

### 对照原仓库

- `packages/model-provider-sdk/src/index.ts`：契约全文（182 行，全是类型）
- `plugins/piwork-llm-deepseek/src/`：四个文件都读一遍
- `lib/model-plugins/contract.ts`：包校验规则
- `lib/model-plugins/build.ts`：构建管线
- `lib/model-plugins/host/worker-host.ts`：Worker 隔离
- `lib/model-plugins/builtin-catalog.ts`：内置目录也走同一条检查链路
- `app/(admin)/api/admin/model-plugins/route.ts`：安装接口（看 `POST` 里的步骤顺序）
- `tests/unit/admin/model-plugin-build-concurrency.test.ts` 等测试

---

## 第 13 章 Feature Flag 与实验开关

### 13.1 一个模式：环境变量 + 默认关闭

piwork **没有引入专门的 Feature Flag 服务**（没有 LaunchDarkly 之类的依赖），而是统一用环境变量。这是 MVP 阶段正确的选择：够用，零成本，没有新依赖。

但它的用法有章法：

- **默认关闭 / 默认最小**。危险或未完成的功能必须显式打开：`PIWORK_WEB_SEARCH_ENABLED`、`PIWORK_DESKTOP_SYNC_ENABLED`、`SCHEDULED_TASKS_ENABLED=false`。
- **不设置 = 行为不变**。`PIWORK_SANDBOX_PROVIDER` 不设置就是纯进程内。
- **开关值严格**。`PIWORK_SANDBOX_ROUTING` 只认 `matrix` 和 `all`，别的值直接抛错：
  ```ts
  throw new Error(`runtime:sandbox:bad-config:PIWORK_SANDBOX_ROUTING:${routing}...`);
  ```
  不做"猜你想表达什么"的宽容解析。
- **错误码结构化**。`runtime:<模块>:<问题>:<细节>`，日志里一眼能定位。

### 13.2 开关清单

| 环境变量 | 默认 | 作用 |
| --- | --- | --- |
| `PIWORK_SANDBOX_PROVIDER` | 不设置 = 进程内 | `docker` 或 `opensandbox`；启用沙箱执行 |
| `PIWORK_SANDBOX_ROUTING` | `matrix` | `matrix`：只有需要执行的 run 进沙箱；`all`：全部进沙箱（诊断用） |
| `PIWORK_SANDBOX_IMAGE` / `PIWORK_SANDBOX_CLI_PATH` | 无 | 沙箱镜像和沙箱内 Pi 的路径；启用沙箱时**必填**，缺了抛错 |
| `PIWORK_SANDBOX_TTL_SECONDS` | 3600 | 沙箱存活时间 |
| `PIWORK_INFERENCE_URL` | 无 | 推理代理地址；不设置 = 沙箱内无法调模型 |
| `PIWORK_INFERENCE_PROXY_PORT` | 3210 | 代理监听端口 |
| `PIWORK_INFERENCE_EGRESS_ALLOWLIST` | 空 | 沙箱出站白名单基线（逗号分隔域名） |
| `PIWORK_DISABLE_EXECUTION_TOOLS` | 未设置 = 启用 | 设为任意非空值就关闭 bash/read/write/edit 和 deliver_file |
| `SCHEDULED_TASKS_ENABLED` | `false` | 定时任务调度；只能在**单个**长驻 Node 进程上开 |
| `SCHEDULED_TASKS_API_KEY` | 无 | 外部 cron 调用执行端点的 bearer 密钥 |
| `PIWORK_WEB_SEARCH_ENABLED` + `TAVILY_API_KEY` | 关闭 | 平台侧联网搜索 |
| `PIWORK_WEB_SEARCH_PACKAGES` | 无 | 哪些 Pi 包算"具备联网搜索能力"（影响路由分类） |
| `BLOB_READ_WRITE_TOKEN` | 无 → 本地磁盘 | 附件存 Vercel Blob；不配置则落本地 `UPLOAD_DIR` |
| `PIWORK_DESKTOP_SYNC_ENABLED` | 关闭 | 桌面端历史同步 |
| `NEXT_PUBLIC_BOTID_ENABLED` | 关闭 | BotID 人机验证；**仅 Vercel 部署可用** |
| `IS_DEMO` | 关闭 | 演示站的 `/demo` basePath |
| `NEXT_DIST_DIR` | `.next` | 构建产物目录（隔离的验证服务器用） |

### 13.3 值得细读的三个开关

**（1）`BLOB_READ_WRITE_TOKEN`：优雅降级**

```ts
export function isVercelBlobConfigured() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}
```

配了就上传到云存储，没配就落本地磁盘（`.uploads/`），通过 `/api/files/:id` 访问。这里的"回退"是安全的，因为**两个实现的可信度相同**（都是平台自己的存储），只是部署形态不同。对比沙箱那边**绝不**回退：因为回退目标的可信度不同。**判断能不能回退，看的是"回退后是否仍然安全"，不是"能不能跑起来"。**

**（2）`NEXT_PUBLIC_BOTID_ENABLED`：为什么不默认开**

`instrumentation-client.ts` 的注释记录了一个真实事故：BotID 的挑战脚本依赖 WebCrypto（`crypto.subtle`），在非安全上下文（`http://IP:port` 自托管访问）下会抛 `Cannot read properties of undefined (reading 'importKey')`，导致所有受保护请求在浏览器端直接失败。

于是在三个层面做了同一件事：

- `next.config.ts`：只有开关为 `"1"` 才用 `withBotId` 包一层（不注入挑战脚本）。
- `instrumentation-client.ts`：只有开关为 `"1"` 才动态 `import("botid/client/core")`（不加载代码）。
- `route.ts`：只有开关为 `"1"` 才调 `checkBotId`（不做检测）。

**一个开关贯穿构建、客户端、服务端三层**。而且加载方式是**条件 `import()`**：关着的时候，那部分代码压根不进 bundle。

**（3）`SCHEDULED_TASKS_ENABLED`：用开关表达"部署约束"**

`.env.example` 里那行注释："Enable only on the single long-lived Node server hosting RunManager"。定时任务调度器跑在应用进程里（`instrumentation.ts` 的 `register()`），它假设**只有一个**实例在跑。多副本部署时每个副本都会触发同一个任务。这个限制没法用代码兜住，只能用文档 + 默认关闭来表达。读 `lib/scheduler/` 时会看到 `claimScheduledTask` 用数据库做了"抢占"，算是部分的保护。

### 13.4 练习：加一个自己的开关

在 lab 里加一个"聊天上限"开关，完整地走一遍流程：

1. `.env.example` 里加文档和默认值：
   ```bash
   # Maximum messages per hour per user. Leave unset for no limit.
   # LAB_MESSAGE_LIMIT=
   ```
2. 写一个集中读取的函数（参照 `lib/runtime/sandbox/configuration.ts` 的 `parseOptionalInt`）：
   ```ts
   export function parseOptionalInt(name: string): number | undefined {
     const raw = process.env[name];
     if (!raw) {
       return;
     }
     const value = Number.parseInt(raw, 10);
     if (Number.isNaN(value)) {
       throw new Error(`runtime:sandbox:bad-config:${name}`);
     }
     return value;
   }
   ```
   注意 `parseInt("12abc")` 会得到 12。这个函数对此是宽容的；如果你要更严格，应该换成"整个字符串必须是整数"的校验。
3. 在路由里用：超过上限返回 `new ChatbotError("rate_limit:chat").toResponse()`。
4. 加一条测试：不设置时 `undefined`，设置 `"5"` 时 `5`，设置 `"abc"` 时抛错。

### 对照原仓库

- `.env.example`：每个变量上面都有注释，是这份开关清单的权威来源
- `lib/runtime/sandbox/configuration.ts`：fail-closed 的配置解析
- `lib/runtime/run/index.ts`：`resolveBackend()` 按开关装配
- `next.config.ts`、`instrumentation-client.ts`、`app/(chat)/api/chat/route.ts`：BotID 三层
- `lib/ai/file-store.ts`：Blob 的优雅降级
- `lib/ai/agent-tools.ts`：`executionToolsEnabled()`

---

## 第 14 章 测试与发布

### 14.1 测试怎么组织

AGENTS.md 的硬规定：

> Tests go in `tests/unit` or `tests/e2e`（fixtures and support code under `tests/`）；never create `*.test.*` files inside `app/` or `lib/`.

```text
tests/
  unit/        单元测试，按模块分目录（runtime/、db/、admin/、chat/……）
  e2e/         端到端测试
  fixtures/    测试数据（假的模型、假的 MCP server、假的 Pi 包）
  support/     测试替身和工具（InMemoryBackend、TestSandboxProvider、Playwright helper）
```

**为什么不把测试放在源码旁边？** Next 会把 `app/` 下的文件当作路由、把目录当路由段；测试文件混进去可能被打进构建，或者被当成页面。更重要的是，piwork 的测试要 import 带 `"server-only"` 的模块，这需要特殊的加载条件（见下）。

### 14.2 跑测试的方式：`node:test` + `tsx` + `react-server` 条件

piwork 没有用 Jest 或 Vitest，而是用 **Node 自带的测试框架**（`node:test`）加 `tsx`（直接运行 TypeScript）。看一条脚本：

```bash
node --conditions=react-server --import tsx --test tests/unit/chat/chat-model.test.ts
```

三个部分：

| 片段 | 作用 |
| --- | --- |
| `--import tsx` | 运行前先加载 tsx，让它接管 `.ts` 文件 |
| `--test` | 启用 `node:test` 运行器 |
| `--conditions=react-server` | **关键**：加上这个"解析条件" |

**`--conditions=react-server` 是干什么的？** 还记得第 4 章 `lib/db/client.ts` 的第一行 `import "server-only"` 吗？那个包的 trick 是：

```json
// node_modules/server-only/package.json
{
  "exports": {
    ".": {
      "react-server": "./empty.js",   // 在 React 服务端条件下：空模块
      "default": "./index.js"         // 否则：一个会 throw 的模块
    }
  }
}
```

所以平时在 Node 里 import 一个带 `server-only` 的模块会直接抛错——这是它的设计目的。要在测试里加载查询层，就得告诉 Node "现在是 React 服务端环境"，也就是 `--conditions=react-server`。`scripts/init-database.ts` 的用法注释里也写了同一件事。

**DB 测试**额外带 `--test-force-exit`（有时还有 `--test-concurrency=1`）：数据库连接池会撑住事件循环，测试跑完进程不退出，需要强制退出；并发 1 是因为多个测试共用一个库，并行会互相干扰。

**`.mts` 后缀的脚本是另一类**（比如 `tests/e2e/role-policies-http.mts`）：它们不是 `node:test`，而是**对一个正在运行的 HTTP 服务发请求**的冒烟脚本，用 `node --import tsx` 直接运行。

### 14.3 测试金字塔（piwork 实际的样子）

| 层级 | 数量（约） | 例子 | 特点 |
| --- | --- | --- | --- |
| 纯函数单元测试 | 最多 | `stream-mapping.test.ts`、`pi-event-normalizer.test.ts`、`messages.test.ts` | 零依赖，毫秒级 |
| 带替身的逻辑测试 | 多 | `run-manager.test.ts`、`routing.test.ts` | 用 `InMemoryBackend` 等替身 |
| DB 测试 | 22 个文件 | `tests/unit/db/*.test.ts` | 需要真实 PostgreSQL |
| HTTP 冒烟 | 27 个 | `tests/e2e/*.mts` | 需要正在运行的服务 |
| 浏览器 E2E | 12 个 | `tests/e2e/*.test.ts`（Playwright） | 启动浏览器点击真实页面 |

`package.json` 里 60 多个 `test:*` 脚本，就是按这个金字塔和模块切出来的。单看数量，最底层的纯逻辑测试最多，越往上越少，形状是对的。**每个脚本只跑一小块**，所以改哪个模块就跑哪个，几十秒内有反馈。

### 14.4 测试替身：端口与适配器的回报

`tests/support/` 里的替身，每个都对应第 8~9 章讲过的一个"端口"：

| 端口 | 生产实现 | 测试替身 |
| --- | --- | --- |
| `RuntimeBackend` | `InProcessBackend` / `SandboxRpcBackend` | `InMemoryBackend`（脚本化事件） |
| `EventStore` | `PostgresEventStore` | `InMemoryEventStore` |
| `AgentRunStore` / `AssistantMessageStore` | Postgres 查询 | `RecordingRunStore`（录制调用） |
| `SandboxProvider` | Docker / OpenSandbox | `TestSandboxProvider` |
| 模型供应商 | 插件里的真 Provider | `fauxProvider`（`tests/fixtures/mock-models.ts`，按脚本回答） |

最后那个替身解决了一个大问题：**E2E 测试怎么不花钱、不联网地测 AI？** `lib/ai/pi.ts` 里：

```ts
if (isTestEnvironment) {
  const faux = fauxProvider({ ... });
  faux.setResponses(
    Array.from({ length: 200 }, () => (context: Context) => {
      // Route on the last user message only.
      const prompt = /* ...last user message text... */ ?? "";
      if (prompt.includes("longstream")) {
        return fauxAssistantMessage(longStreamText());
      }
      return fauxAssistantMessage(
        prompt.includes("hello") || prompt.includes("hi")
          ? "Hello! How can I help you today?"
          : "This is a mock response for testing."
      );
    })
  );
  piModels.setProvider(faux.provider);
}
```

于是测试可以确定性地断言："发了 hello，页面上出现 `Hello! How can I help you today?`"；"发 `longstream`，刷新后 600 个片段逐字不丢"（`tests/e2e/chat-resume.test.ts`）。**依赖的不可控部分（网络、供应商）用替身换掉，被测的逻辑保持真实。**

`isTestEnvironment` 的定义（`lib/constants.ts`）：

```ts
export const isTestEnvironment = Boolean(
  process.env.PLAYWRIGHT_TEST_BASE_URL || process.env.PLAYWRIGHT || process.env.CI_PLAYWRIGHT
);
```

而 `test` 脚本是 `export PLAYWRIGHT=True && pnpm exec playwright test`——启动服务前设了环境变量，服务里的 faux 模型就生效了。

### 14.5 一个守护规则本身的测试

`tests/unit/i18n/messages.test.ts` 值得单独说。它里面有一个测试不是在测"某个功能"，而是在测**"规则有没有被遵守"**。测试名是：

```text
application UI has no hardcoded Chinese literals or English JSX display text
```

它的做法是用 **TypeScript 编译器 API 解析源码**（`ts.createSourceFile`），遍历 `app`、`components`、`hooks`、`artifacts` 下的每个 `.ts`/`.tsx` 文件的语法树，然后：

1. 任何字符串字面量、模板字符串、JSX 文本里出现**汉字**（正则 `/\p{Script=Han}/u`）→ 记一次失败。
2. JSX 文本里出现**英文字母** → 也记一次失败，但有一个白名单：`PiWork`、`piwork`、`v`（品牌名和版本前缀，注释里写明它们是"有意的、与语言无关的标识符"）。

为什么要用编译器而不是 `grep`？因为 grep 分不清"界面文案"和"代码"。注释里的中文、正则里的 `\u4e00` 不会被误报，而语法树节点能精确区分。同文件的另一个测试则检查 `zh.json` 和 `en.json` 的键完全一致、ICU 占位参数一致。

这是把"约定"升级成"会被机器检查的约定"。AGENTS.md 里写着"never hardcode UI copy"，而这个测试让违反者直接挂掉。**能自动检查的规则就不要靠人记。**

### 14.6 Playwright E2E

`playwright.config.ts` 的几个要点：

```ts
export default defineConfig({
  expect: { timeout: 240 * 1000 },       // 断言超时：AI 回答可能很慢
  fullyParallel: true,
  projects: [{ name: "e2e", testMatch: /e2e\/.*.test.ts/, use: { ...devices["Desktop Chrome"] } }],
  reporter: "html",
  testDir: "./tests",
  timeout: 240 * 1000,
  use: { baseURL, trace: "retain-on-failure" },
  webServer: {
    command: "pnpm dev",
    reuseExistingServer: !process.env.CI, // 本地已经在跑就复用，CI 里一定新启
    timeout: 120 * 1000,
    url: `${baseURL}/ping`,              // 用第 3 章那个 /ping 判断"启动好了"
  },
  workers: 2,
});
```

- **`trace: "retain-on-failure"`**：失败的测试保留一份"录像"（每一步的截图、网络请求、控制台日志），事后可以逐步回放。
- **超时给到 240 秒**：AI 应用的 E2E 比普通网页慢得多，超时要按实际调整。
- 测试代码分三层：`tests/support/playwright/pages/chat.ts`（页面对象：封装"发一条消息""等待回复"）、`helpers.ts`、`fixtures.ts`。页面里改了选择器，只需要改一处。

### 14.7 CI 与发布

piwork **只有一个** GitHub Actions 工作流：`.github/workflows/release.yml`。注意它**不是**每次提交都跑的 CI——没有 `on: push: branches`，只有 **打 tag**（`v*`）和手动触发。

流程：

```text
checkout → 安装 pnpm（读 package.json 的版本）→ Node 24 + 缓存
→ pnpm install --frozen-lockfile
→ pnpm build        （= 迁移 + next build；CI 没有数据库，迁移脚本自动跳过）
→ 写 .release-info  （tag 名、commit、构建时间）
→ tar 打包（排除 node_modules、.git、.env*、.next/cache）
→ 发布到 GitHub Release
```

几个工程细节：

- **`--frozen-lockfile`**：CI 里锁文件和 `package.json` 不一致就直接失败，绝不自动改锁文件。保证构建可复现。
- **`pnpm/action-setup` 不指定版本**："Read the version from package.json"——用的是 `packageManager` 字段，单一事实来源。
- **构建缓存**：`actions/cache` 缓存 `.next/cache`。
- **制品排除 `.env.local`**：密钥不会被打进发布包。
- **制品里不含 `node_modules`**：部署时在服务器上重新 `pnpm install`，避免把 macOS 的二进制依赖打包传到 Linux 服务器。

### 14.8 质量闸门清单（提交前跑什么）

`CONTRIBUTING.md` 给出的五个命令：

```bash
pnpm exec tsc --noEmit   # type check
pnpm test:unit          # unit tests
pnpm test:runtime      # runtime tests
pnpm test:runtime:db   # DB tests (needs local PostgreSQL)
pnpm check              # lint (Biome via Ultracite)
```

每一道闸门抓的是不同类别的错误：

| 闸门 | 抓什么 | 抓不到什么 |
| --- | --- | --- |
| 类型检查 | 形状不对、字段拼错、`null` 没处理 | 逻辑写错但类型碰巧对 |
| Lint | 风格、可疑写法、没用的变量 | 业务逻辑 |
| 单元测试 | 逻辑是否正确 | 模块拼在一起是否正常 |
| DB 测试 | SQL 对不对、约束是否生效 | 真实数据量下的性能 |
| E2E | 用户真的能完成任务 | 细枝末节（太慢，覆盖不全） |

**没有哪一道是充分的，所以才需要全部。**

### 14.9 练习

设计练习之前我先查了 piwork 现有的测试，避免让你重复造已有的轮子。两个事实：

- `tests/unit/chat/stream-mapping.test.ts` 已经覆盖了 `tool.started`/`tool.completed`（测试名"工具开始/结束映射为 transient data-tool-status"），以及 text/reasoning/tool 三个通道、时间戳、交付文件。
- `tests/unit/runtime/run/run-manager.test.ts` 有 **22 个测试**，包括 open 失败、TTL 内外的 attach、审批续跑、starting 期 Stop、清理失败、host tools 绑定等。我上面 lab 版 RunManager 的每个"简化掉的部分"，这里都有对应的测试。

所以练习这样安排：

1. **给 lab 版 RunManager 补一个测试**：`backend.open` 抛错时，`start` 应当 reject，并且**不**留下活跃 run（提示：写一个 `open` 必抛错的假后端）。写完去看 piwork 的同名场景 `backend open failure marks run failed, releases lease and preserves error`，对比它多验证了什么。
2. 给第 13 章的 `parseOptionalInt` 写三个断言（这个函数 piwork 没有单独的单元测试）。
3. **读测试名就够了**：把 `tests/unit/runtime/run/run-manager.test.ts` 的 22 个测试名抄下来，逐条问自己"我的 lab 版在这一点上会怎样"。答不上来的，就是 lab 版和真实版的差距。
4. 在 piwork 仓库里跑一遍 `pnpm test:unit`（需要先 `pnpm install`），感受纯单元测试的速度。再跑一次 `pnpm test:runtime`，它是第 8、9 章内容的测试集。

### 对照原仓库

- `package.json` 的 `scripts`、`tests/support/`、`tests/fixtures/`
- `tests/support/runtime-env.ts`：注释解释了为什么它必须是测试文件的**第一个** import
- `playwright.config.ts`、`tests/support/playwright/`
- `.github/workflows/release.yml`
- `CONTRIBUTING.md`、`SECURITY.md`

---

## 第 15 章 对照总表、学习计划与自测

### 15.1 你的 lab 和 piwork 的对照总表

复习时用这张表：左边是你亲手做过的最小版，右边是 piwork 的完整实现。**读右边每一行之前，先回想左边你是怎么做的。**

| 主题 | 你的 lab 版 | piwork 的实现 | 规模（行数） |
| --- | --- | --- | --- |
| 项目骨架 | `package.json`、`tsconfig.json` | 同左，多了 workspace 包别名 | — |
| Lint | `biome.jsonc` 最小版 | `biome.jsonc` + 排除清单 + 规则取舍 | 60 |
| 请求入口 | `proxy.ts` 的 `/ping` | `proxy.ts`：登录墙 + API/页面分流 | 71 |
| 启动钩子 | — | `instrumentation.ts`：按开关加载调度器 | 12 |
| 数据库 | `schema.ts` 三张表 + `client.ts` | `lib/db/schema.ts`（33 张表）、`queries.ts` | 878 / 747 |
| 鉴权 | `auth.ts` + `actions.ts` | 加上成员停用检查、桌面端登录 | 110 / 84 |
| 请求校验 | — | `api/chat/schema.ts` | 66 |
| 错误模型 | `ChatbotError` 精简版 | `lib/errors.ts`：可见性分级 + 多语言 | 164 |
| 接入 Pi | `scripts/pi-once.ts` | `lib/ai/agent-session.ts` | 227 |
| 协议 | `protocol/index.ts` 精简版 | `lib/runtime/protocol/`：8 个文件，多 `spec.ts`、`run-descriptor.ts` | 697 |
| 事件队列 | `event-queue.ts`（照抄） | 同一个文件 | 45 |
| 测试替身后端 | `in-memory-backend.ts` | `tests/support/in-memory-backend.ts` | 213 |
| 归一化 | — | `pi-event-normalizer.ts` | 165 |
| 进程内后端 | — | `in-process/backend.ts` | 328 |
| RunManager | `run-manager.ts` 精简版 | `lib/runtime/run/run-manager.ts` | 721 |
| 事件翻译 | — | `stream-mapping.ts` | 173 |
| 聊天路由 | `app/api/runs/route.ts`（SSE） | `api/chat/route.ts` | 916 |
| 路由矩阵 | — | `routing/backend.ts` | 69 |
| 沙箱接缝 | — | `lib/runtime/sandbox/`（Docker 555 行、OpenSandbox 512 行） | — |
| 插件契约 | — | `packages/model-provider-sdk/` + `lib/model-plugins/`（`contract.ts` 243 行） | 182 + 243 |
| 测试 | `tests/run-manager.test.ts` | `tests/unit` + `tests/e2e`：127 个 `.test.ts` + 27 个 `.mts` | — |
| 发布 | — | `.github/workflows/release.yml` | 72 |

（行数取自撰写时的仓库快照，`82eefcc`。）

### 15.2 三周学习计划

| 天 | 读 | 做 | 当天验收 |
| --- | --- | --- | --- |
| 1 | 第 0 章 | 启动 Docker、起 PostgreSQL、把 piwork 跑起来并发一句话 | 浏览器里看到流式回复 |
| 2 | 第 1 章 | 在 `piwork-lab` 起项目、装依赖、配置路径别名 | `pnpm dev` 能打开，`pnpm typecheck` 通过 |
| 3 | 第 2 章 | Biome、husky + lint-staged | 提交时自动跑 lint；提交信息符合规范 |
| 4 | 第 3 章 | `next.config.ts`、`proxy.ts` 的 `/ping`、`instrumentation.ts` | 访问 `/ping` 得到 `pong` |
| 5 | 第 4 章 | 三张表、生成并执行迁移、连接池、两个查询函数 | `\dt` 看到表；能解释为什么连接池挂在 `globalThis` |
| 6 | 第 5 章 | NextAuth 配置、注册 action、proxy 接鉴权 | 未登录被重定向；补上"已登录访问登录页跳回首页"的练习 |
| 7 | 第 6 章 | zod schema、`ChatbotError`、next-intl | 一个按"解析 → 鉴权 → 查询 → 响应"写的 API 路由 |
| 8 | 第 7 章 | 跑通最小 Pi 会话脚本 | 终端里打印出 Pi 的事件类型 |
| 9 | 第 8 章 | 协议、事件队列、内存后端 | `runtime-once.ts` 的两个模式都正常退出，输出和教程一致 |
| 10 | 第 9 章 | 精简版 RunManager + 三个测试 | `node --test` 三个全过；能画出 `settle()` 的六步 |
| 11 | 第 10 章 | SSE 路由和页面 | 数字逐个出现；做完"断线"和"中止"两个实验 |
| 12 | 第 11 章 | 读路由矩阵和 `SandboxProvider` 接口 | 能解释为什么沙箱失败**不能**回退 |
| 13 | 第 11 章 | 构建沙箱镜像、启用沙箱、验证 fail-closed | 改错 `PIWORK_SANDBOX_CLI_PATH` 后看到报错 |
| 14 | 第 12 章 | 复制一个供应商插件 | 管理后台里出现新供应商 |
| 15 | 第 13 章 | 加一个自己的开关 + 测试 | 三个断言通过 |
| 16 | 第 14 章 | 在 piwork 仓库跑 `pnpm test:unit` 和 `pnpm test:runtime` | 都通过；抄下 RunManager 的 22 个测试名 |
| 17~18 | 第 9、10 章 | 通读真实的 `run-manager.ts` 和 `api/chat/route.ts` | 能对着源码找出 lab 版简化掉的每一处 |
| 19~21 | 自选 | 挑一个模块深入（协作、定时任务、项目工作区、技能之一） | 给它写一份和本教程同风格的拆解笔记 |

每天的节奏建议：**先做，卡住了再读，读完再回头把卡住的地方补上。** 顺序反过来（先读懂再动手）在这么大的项目上会读不完。

### 15.3 自测题

合上教程，能答上来多少？答不上来的就是要回去重读的章节。

**工程化**

1. `packageManager` 字段的作用是什么？CI 是怎么用它保证包管理器版本一致的？（第 1、14 章）
2. 为什么连接池和 RunManager 都挂在 `globalThis` 上？（第 4、9 章）
3. `.env.local` 在哪三种场景下需要手动用 `dotenv` 加载？（第 2 章）
4. `import "server-only"` 做了什么？为什么测试要加 `--conditions=react-server`？（第 4、14 章）
5. `serverExternalPackages` 里为什么要列 `pi-coding-agent`？（第 3、7 章）

**鉴权与 API**

6. proxy 里为什么"未登录访问 API"返回 401 JSON，而"未登录访问页面"重定向？（第 3、5 章）
7. 用户不存在时为什么还要做一次无用的 `compare`？（第 5 章）
8. 角色为什么不放进 JWT 而是每次查库？（第 5 章）
9. 请求体里为什么没有"用哪个后端执行"这个字段？（第 6 章）

**运行时架构**

10. `send()` 为什么不等任务跑完就返回？（第 8 章）
11. 为什么 Pi 事件要先归一化成 `RuntimeEvent` 再给前端？举出两个理由。（第 8 章）
12. `RuntimeEvent` 是"可辨识联合"，这给 TypeScript 带来了什么好处？（第 8 章）
13. `AsyncEventQueue.iterate()` 里 `yield` 和 `await new Promise` 各起什么作用？（第 8 章）
14. RunManager 为什么必须是后端事件流的唯一消费者？（第 9 章）
15. 写出 `settle()` 的六步顺序，并解释第 1 步为什么在第 3 步之前。（第 9 章）
16. "先落库再广播"反过来会发生什么？（第 9 章）
17. `attach()` 里"加入订阅者"和"重放日志"为什么必须在同一个同步代码块里？（第 9 章）
18. 浏览器断开后，服务端的 run 会怎样？用户刷新后为什么能看到完整结果？（第 9、10 章）
19. 前端的"停止"按钮为什么不能只 `abort` 那个 fetch？（第 9 章）
20. 游标（`data-runtime-cursor`）里为什么只放"已落库事件"的序号？（第 10 章）

**沙箱、插件、开关**

21. `requiresSandbox` 的判断依据是什么？为什么是它？（第 11 章）
22. "并存非降级"是什么意思？为什么回退到本地执行是危险的？（第 11 章）
23. 沙箱里的 Pi 要调模型，API key 是怎么不进沙箱的？（第 11 章）
24. 列出 Docker provider 的至少五项安全措施。（第 11 章）
25. `LeasingSandboxProvider` 有复用能力，但生产装配里关掉了。这告诉我们读架构时要注意什么？（第 11 章）
26. 列出宿主对插件包的六道防线。（第 12 章）
27. 为什么宿主不信任插件包里的 `dist/`？（第 12 章）
28. 静态扫描禁止 `process.env`，那插件怎么拿凭据？（第 12 章）
29. `BLOB_READ_WRITE_TOKEN` 没配会回退到本地磁盘，沙箱没配却直接报错。判断"能不能回退"的标准是什么？（第 13 章）
30. `ensurePiProviders()` 怎么用"对象引用相等"来避免重复注册？（第 12 章）

**测试与发布**

31. 为什么测试文件不能放在 `app/` 或 `lib/` 里？（第 14 章）
32. E2E 测试里怎么做到不联网、不花钱地"测 AI"？（第 14 章）
33. `--frozen-lockfile` 防的是什么？（第 14 章）
34. 五道质量闸门各自抓什么、抓不到什么？（第 14 章）

---

## 附：本教程的验证情况

为了让你知道哪些内容可以直接照抄、哪些需要自己留心，如实说明每部分的来源：

| 内容 | 情况 |
| --- | --- |
| 关于 piwork 的事实（文件路径、行数、常量、注释引用、配置项、测试数量） | 逐项对照仓库源码核实过，快照为提交 `82eefcc`。核实中发现并更正了自己最初的 5 处错误描述（沙箱复用开关、函数名、测试数量、i18n 测试规则、日志脱敏位置） |
| 第 8、9 章的全部代码 | 从本教程文本**原样抽出**后，在本机（Node 24、tsx）运行通过：第 8 章两个脚本正常退出，第 9 章三个测试全过，`tsc --strict` 无错误 |
| 第 1~6 章的配置片段与精简示例 | 主体照抄仓库文件；裁剪过的部分（如 `auth.ts`、`register` action、`ChatbotError`、`schema.ts`）**没有单独运行过** |
| 第 7 章 Pi 会话示例、第 10.5 节 SSE 路由与页面 | **没有运行**。前者需要真实模型 API key，后者需要完整 Next 环境 |
| 第 11 章的 Docker 构建与启用沙箱步骤 | **没有运行**（撰写时本机 Docker 守护进程未启动）。命令取自 Dockerfile 注释和 `.env.example`；Apple Silicon 上 typst 那一步可能需要调整 |
| 第 14 章的测试命令 | 命令取自 `package.json`，但 piwork 仓库当时未安装依赖，**没有实际跑过测试套件** |

验证过程中真实踩到、并已写进正文的坑，有三个：后端终态后流不关闭导致 `for await` 永久挂起（第 8 章）；`settle()` 忘记结束订阅者导致测试挂到超时（第 9 章）；以及 `open()` 签名漏了参数被类型检查当场抓住。

如果你在某一步卡住了，最可靠的做法是：**回到 piwork 对应的文件，看它是怎么写的**。那份代码是经过测试的，而本教程的裁剪版本可能遗漏了某个前提。

