# piwork AI 编程实操教程：用对话把项目一步步"要"出来

> 配套教程：先读 [`learning-path.zh-CN.md`](learning-path.zh-CN.md)（下称「上手教程」），它解释 piwork 的每个模块**为什么**这样设计。本篇只回答一个问题：**怎样把那些设计意图翻译成一段段对话，让 AI 编程工具替你写出来，并且每一步都由你亲自验证。**
>
> 读完你能做到：拆任务 → 写任务书 → 审查计划 → 控制改动范围 → 验证结果 → 提交。这个循环转起来之后，同样的方法可以直接用于你的真实项目。

## 先读：这套方法适合谁、用什么工具

- **假设你会什么**：会开终端、能看懂上手教程第 1~2 章（`pnpm`、TypeScript、Git 基本操作）。很会写代码不是必须的，但**必须会跑命令、看输出、判断通过还是失败**。这是贯穿全文的底线：AI 写、你验，其中一步都不能省。
- **工具**：本篇以 **Claude Code** 为主。撰写时本机安装的是 2.1.332 版；不同版本的按键和命令名可能不同，以你安装的版本为准。Codex CLI、Cursor 的思路相同，只是命令名不同，见第 14 章。
- **工作目录**：和上手教程同一个 `piwork-lab`。如果你已经按上手教程做到某一章，就带着现有代码继续；如果还没开始，从本篇第 3 章起项目。所有改动都在 lab 目录里做，piwork 仓库只读、用来对照。

> 本篇正文用中文讲述，但**发给 AI 的指令用英文写**。原因见 2.4。

---

## 第 1 章 核心方法：一个对话 = 一个可验证的小任务

上手教程把 piwork 拆成了 15 章，每章又拆成小节。用 AI 编程工具来做，最容易犯的错只有两个：

- **一次要得太多**："帮我把这个项目做出来"。AI 会一口气生成几十个文件，其中大多数你没看过，出了一个错也分不清是哪一步引入的。
- **自己完全不看**：AI 说"做完了"，你就信了。上手教程的附录里列了哪些代码是真正运行过的、哪些没有，那份清单说明一个事实：**没跑过的代码不能算完成**，对 AI 的输出也一样。

所以整套方法就一句话：

> **一个对话 = 一个可验证的小任务。** 每次只让 AI 做一件 2~3 分钟能做完的事，做完你立刻验证；验证不过就当场修，修不好就回滚；一次对话里绝不放两个任务。

### 1.1 拆到多大算"小"

piwork 自己的组织方式就是现成的标尺。上手教程第 9 章的 lab 版 `run-manager.ts` 是 190 行左右，带着 3 个测试；第 8 章的 `event-queue.ts` 只有 45 行。一个任务的合适大小是：

| 尺度 | 例子 | 适合交给 AI 吗 |
| --- | --- | --- |
| 一两个文件、几十行、一个明确的验收命令 | 写 `AsyncEventQueue`，测试"两个订阅者都能收到全部事件" | 适合，这是理想大小 |
| 三五个文件、围绕一个概念 | 协议类型 + 内存后端 + 一个脚本 | 可以，但要先让 AI 出计划 |
| 一整章 | "实现 RunManager" | 太大，先拆成 4~6 个任务 |
| 整个项目 | "做一个 piwork" | 不行 |

一个简单的判断方法：**如果你说不出"做完以后跑什么命令、看到什么算通过"，这个任务就还没拆好。**

### 1.2 循环的五个步骤

每个任务都走同样的五步，后面的章节会逐步展开每一步：

```text
 ① 拆任务     →  ② 写任务书   →  ③ 审查计划   →  ④ 看改动并验证   →  ⑤ 提交
 说清验收标准    目标/边界/约束    先看计划再动手    看够了再信            一次任务一次提交
      ↑                                                                        │
      └────────────────── 验证不过：当场修，修不好就回滚 ──────────────────────────┘
```

这五步和上手教程"先做 → 看结果 → 想一想为什么"的节奏是一回事，只是"做"的那一步换成了 AI，"看结果"和"想一想"仍然归你。

---

## 第 2 章 循环的五个步骤

### 2.1 第一步：拆任务——先写验收标准

拆任务的要点是**从验收倒推**，而不是从代码正推。先写下"做完要跑什么、看到什么"，再决定让 AI 做什么。

以"起项目"为例。上手教程第 1 章一共做了六件事，每件都有验收：

| 小节 | 做什么 | 验收命令 | 通过的标志 |
| --- | --- | --- | --- |
| 1.1 | `git init`、`pnpm init`、补 `type` 和 `packageManager` | `git status`、`cat package.json` | 仓库已初始化，两个字段都在 |
| 1.2 | 装依赖 | `pnpm ls next react` | 版本号符合预期 |
| 1.3 | `tsconfig.json` | `pnpm exec tsc --noEmit` | 无报错 |
| 1.4~1.5 | 目录骨架、`layout.tsx`、`page.tsx`、`scripts` | `pnpm dev` | 浏览器里看到页面文字 |
| 1.6 | 类型检查 | `pnpm typecheck` | 无报错 |

这些就可以合并成两个对话：**"初始化项目并装依赖"** 和 **"写最小页面并跑起来"**。前者验收是 `pnpm ls` 的输出，后者验收是浏览器里的页面加 `pnpm typecheck`。

注意这种表不需要你一次写全。**一次只拆眼前的一两个任务就够了**，做完再看下一个。

### 2.2 第二步：写任务书

任务书是发给 AI 的第一段话。一段合格的任务书包含四样东西，缺一样都会让 AI 自己去猜：

| 部分 | 回答的问题 | 不写的后果 |
| --- | --- | --- |
| **目标** | 做什么、为什么 | AI 按最常见的做法实现，未必是你要的 |
| **验收** | 跑什么命令、看到什么算通过 | AI 自己选一个"看起来对"的标准 |
| **边界** | 只许改哪些文件，不许碰什么 | 顺手重构无关代码，改动里混进你看不懂的东西 |
| **约束** | 必须遵守的规则（来自 AGENTS.md） | 违反项目架构，后期返工 |

第 4 章有一个可以照抄的模板。

### 2.3 第三步：审查计划

任务稍大（涉及三个以上文件）时，**先让 AI 出计划，不要直接动手**。你只看计划，觉得不对就改计划，这比改代码便宜得多。

Claude Code 里这个步骤用**计划模式**完成：在计划模式下，AI 只读代码、写出方案，不改任何文件；你同意之后它才开始写。具体操作见第 5 章。

审查计划时只看三件事：

1. **文件的划分对不对**。对照 piwork 的目录职责：数据访问在 `lib/db`，路由只做鉴权和编排，测试在 `tests/`。计划把查询写进路由里，就要打回。
2. **有没有越界**。计划里出现了任务书没提的文件，问它为什么要改。
3. **验收命令能不能真的跑**。计划说"用浏览器验证"，但这个任务只是个纯函数，那验收应该是单元测试。

### 2.4 第四步：看改动并验证

AI 说"完成了"之后，你要做三件事，顺序不能变：

1. **看它改了哪些文件**。`git status` 和 `git diff` 是唯一可信的来源，不要只看 AI 的总结。
2. **自己跑验收命令**。让 AI 跑一遍不算数，你要在自己的终端里再跑一次。有的工具会把失败说成"基本通过"。
3. **读一遍看不懂的地方**。不必逐行读懂，但凡是你完全不明白的改动，要么问它解释，要么让它改写成你明白的写法。

这里也是"指令用英文写"的原因：piwork 的新代码注释、提交信息、`AGENTS.md` 都是英文，Claude Code 的系统提示和文档也是英文。用英文下指令，AI 写出的注释和提交信息更容易保持英文，不会在中英文之间混用。

### 2.5 第五步：提交

一个任务一个提交，提交信息用 piwork 的规范（英文、Conventional Commits，见 `CONTRIBUTING.md`）。例如：

```text
chore: scaffold next app
feat(runtime): add in-memory runtime backend
test(runtime): cover run manager attach and settle
```

每个任务做完就提交，好处是：**下一个任务搞砸了，可以直接回滚到上一个提交**，不用在一堆改动里找哪一步出的问题。

---

## 第 3 章 开工：第一个任务

### 3.1 准备工作（约 5 分钟）

确认工具能运行。在终端里：

```bash
claude --version
```

应该输出类似 `2.1.332 (Claude Code)` 的一行。如果没有这个命令，说明还没安装 Claude Code，先按官方文档安装后再继续。

然后建 lab 目录。把它放在 piwork 仓库的**旁边**，而不是里面：

```bash
cd <piwork 仓库的上级目录>
mkdir piwork-lab && cd piwork-lab
```

如果之前已经按上手教程建过 `piwork-lab`，直接 `cd` 进去即可，跳到 3.4。

### 3.2 第一个对话该长什么样

很多新手的第一句话是"帮我做一个 Next.js 项目"。这句话的结果通常是：AI 按它最常见的习惯生成一套东西，然后问你十几个你答不上来的问题。问题出在任务书缺了四样东西里的三样（见 2.2）。

换成下面这段。**整段复制，粘贴到对话框，回车发送**：

```text
Initialize this directory as a new project. This is a learning lab where I am rebuilding a Next.js app from scratch, one small step at a time.

Goal:
- Make this directory a git repository.
- Create package.json with pnpm, then set three fields:
  - "type": "module"
  - "packageManager": "pnpm@10.32.1"
  - "scripts": with "typecheck": "tsc --noEmit"

Acceptance:
- `git status` works and shows an empty repository.
- `cat package.json` shows all three fields above.

Scope:
- Only create package.json and .gitignore. Do not create any other files.
- Do not install any dependencies yet.
- Do not make any git commits; I will commit myself.

Stop when the acceptance checks pass and tell me exactly which commands you ran.
```

```text
中文对照（仅供你理解，发给 AI 时用上面的英文）：

把这个目录初始化成一个新项目。这是一个学习用的 lab，我在这里从零开始重建一个 Next.js 应用，每次一小步。

目标：
- 把这个目录变成一个 git 仓库。
- 用 pnpm 创建 package.json，然后设置三个字段：
  - "type": "module"
  - "packageManager": "pnpm@10.32.1"
  - "scripts"：里面放 "typecheck": "tsc --noEmit"

验收：
- `git status` 能运行，并显示这是一个空仓库。
- `cat package.json` 能看到上面三个字段。

范围：
- 只创建 package.json 和 .gitignore。不要创建任何其他文件。
- 先不要安装任何依赖。
- 不要做任何 git 提交；我自己来提交。

验收检查通过时就停下，并准确告诉我你运行过哪些命令。
```

逐段看它在说什么：

| 段落 | 对应 2.2 的哪一项 | 这段话起了什么作用 |
| --- | --- | --- |
| 开头两句 | 目标 | 告诉 AI 这是个"一步一步重建"的学习项目，它就不会倾向于大包大揽 |
| `Goal` | 目标 | 三件具体的事，没有一句是模糊的 |
| `Acceptance` | 验收 | 两条命令和预期输出。AI 做完可以自己核对，你也可以 |
| `Scope` | 边界 | 三个"不要"。每一条都堵住一个常见的自作主张：多建文件、顺手装依赖、替你提交 |
| 最后一句 | — | 要求列出执行过的命令，方便你对照 |

### 3.3 在 lab 目录里启动

```bash
claude
```

第一次在一个新目录里启动，会出现是否信任这个目录的提示，选择信任。然后看到输入框，把上面那段任务书粘贴进去发送。

> 提示词保持一行一段的纯文本。从本教程复制时，只复制代码框里的内容，不要带前后的三个反引号。

### 3.4 你会看到什么，以及怎么核对

AI 会执行几条命令（`git init`、`pnpm init`、修改 `package.json`），过程中可能弹出权限确认，问你是否允许它运行某条命令或修改某个文件。**每一条都看清楚命令内容再同意**。前几次建议全部手动确认，等你了解了它通常要做什么，再考虑放宽（见第 9 章）。

它报告"完成"之后，按 2.4 的顺序做三件事。**另开一个终端标签页**，在 `piwork-lab` 目录里：

```bash
git status
cat package.json
```

对照验收标准：

- `git status` 输出 `On branch main`（或 `master`）之类的分支信息，并且 `package.json` 出现在未跟踪文件里。
- `package.json` 里有 `"type": "module"`、`"packageManager": "pnpm@10.32.1"`，`scripts` 里有 `typecheck`。

再检查它有没有越界：

```bash
ls -a
```

应该只有 `.git`、`.gitignore`、`package.json`（可能还有编辑器或系统生成的 `.DS_Store`）。如果多出了 `app/`、`node_modules/` 或别的文件，说明它违反了 `Scope`，在对话里指出并让它删掉：

```text
You created files outside the agreed scope (list them). Remove them. Do not do more than the task brief asks.
```

```text
中文对照（仅供你理解，发给 AI 时用上面的英文）：

你创建了约定范围之外的文件（把它们列出来）。删掉它们。不要做任务书要求之外的事。
```

### 3.5 没通过怎么办

三种常见情况：

| 现象 | 原因 | 怎么处理 |
| --- | --- | --- |
| 某条命令报错，AI 卡住了 | 多半是环境问题，比如 pnpm 没装 | 把报错原文发给它，或者自己装好后让它继续 |
| AI 问了你一堆问题 | 任务书有歧义，或者它想超出范围 | 只回答任务书范围内的问题；范围外的回答 `Not in this task.`（中文意思：这不在本次任务范围内） |
| 结果和验收不符 | 它误解了目标 | 把验收命令的**真实输出**贴给它，说明你期望看到什么 |

关键做法是**贴真实输出，而不是描述你的印象**。"好像不对"没法修，`cat package.json` 的完整输出可以。

如果改了两三轮还不对，放弃这个对话：在对话框输入 `/clear` 另起一个对话，把任务书写得更具体再来一遍。

### 3.6 提交

验收通过后你自己提交：

```bash
git add -A
git commit -m "chore: initialize project"
```

在 2.5 里说过让 AI 不要替你提交。等你确认自己能看懂 `git diff` 了，再考虑把提交也交给它。

---

## 第 4 章 任务书模板

### 4.1 可复用的模板

以后每个任务都用这个骨架，填空即可：

```text
## Goal
<One or two sentences: what to build and why.>

## Acceptance
- `<command>` → <expected output>
- `<command>` → <expected output>

## Scope
- May create or modify: <files or directories>
- Do not touch: <files, directories, or concerns>

## Constraints
- <Rules this task must obey.>

## Reference
- <Path to an example in the real piwork repo, marked read-only.>

When done, list every file you changed and the commands you ran for acceptance.
```

```text
中文对照（仅供你理解，填任务书时用上面的英文模板）：

## 目标
<一两句话：要做什么、为什么。>

## 验收
- `<命令>` → <预期输出>
- `<命令>` → <预期输出>

## 范围
- 可以创建或修改：<文件或目录>
- 不要碰：<文件、目录，或某类事情>

## 约束
- <这个任务必须遵守的规则。>

## 参考
- <真实 piwork 仓库里示例的路径，标明只读。>

做完时，列出你改过的每一个文件，以及你为验收跑过的命令。
```

每一项的填写要点：

- **Goal**：用"做什么"而不是"怎么做"来写。写"提供一个异步事件队列"，不写"用一个数组加 Promise 来实现"，给它留出实现空间，也给你留出阅读空间。
- **Acceptance**：每条都是"命令 → 预期"。写你等一下**真的会去跑**的命令。
- **Scope**：正向列出允许改的路径，再加一句总的禁止事项。"Do not touch anything else without asking me first."
- **Constraints**：把 `AGENTS.md` 里和这个任务相关的规则抄过来一两句，不要整份贴。
- **Reference**：这一项是本教程的特色，下一节单独讲。

### 4.2 用 piwork 当参考答案

piwork 的代码是经过测试的，让 AI 把它当参考，比让 AI 凭记忆写要可靠得多。但要防止两件事：AI 直接把 piwork 的文件整份复制过来（你学不到东西），或者反过来改了 piwork 仓库。

做法分三步。

**第一步：给 AI 只读的访问权限。** lab 和 piwork 是两个目录，默认 AI 只能看 lab。启动时加上 `--add-dir`：

```bash
claude --add-dir ../piwork
```

`--add-dir` 让 Claude Code 能访问指定目录。如果当前会话已经开着，退出后用这条命令重新启动，再继续对话。

**第二步：在任务书里指定参考文件，并写明只读。** 例如：

```text
## Reference
- Read ../piwork/lib/runtime/backends/event-queue.ts for how the real project implements this. It is read-only: never create, modify, or delete anything under ../piwork.
- Do not copy it blindly. Type the structure in your own words and explain each design decision.
```

```text
中文对照（仅供你理解，发给 AI 时用上面的英文）：

## 参考
- 读 ../piwork/lib/runtime/backends/event-queue.ts，看真实项目是怎么实现这个的。它是只读的：不要在 ../piwork 下面创建、修改或删除任何东西。
- 不要原样照抄。用你自己的话把结构写出来，并解释每一处设计决定。
```

**第三步：事后核对 piwork 没被改动。** 在 piwork 目录里跑：

```bash
git status --short
```

输出应该和你开工前一样。这是把"边界"变成可验证的命令：说了只读不算，`git status` 干净才算。

### 4.3 好与不好的任务书对照

同一个任务，两种写法：

| 不好的写法 | 问题 | 改成 |
| --- | --- | --- |
| "写一个数据库查询层" | 没有验收，没有范围 | "在 `lib/db/queries.ts` 里写两个函数：……；验收：`pnpm typecheck` 通过" |
| "照着 piwork 的 queries.ts 写" | 没说哪些要、哪些不要，它会把 747 行全抄过来 | "只参考其中 `getUserByEmail` 和 `upsertMessage` 两个函数" |
| "顺便把 lint 也配一下" | 两个任务混在一起 | 拆成两个对话，各自验收 |
| "不要改别的文件" | 只有限制，没有正向清单 | "只能创建或修改：`lib/db/queries.ts`、`tests/queries.test.ts`" |
| "代码要规范一点" | 无法验证 | "注释用英文；导出函数要有 JSDoc 注释；类型全部显式标注" |

### 4.4 把任务书存档

建议在 lab 里建一个 `tasks/` 目录，每个任务一份文件：

```text
tasks/
  01-init.md
  02-install-deps.md
  03-minimal-page.md
  ...
```

这样做有三个好处：

1. **写任务就是拆任务**。写不下去，说明任务还没想清楚。
2. **可以原样重放**。AI 搞砸了、或者你想换个工具重做一遍，拿同一份文件重来即可。
3. **留下一份学习记录**。回头看 `tasks/` 就是你重建 piwork 的完整轨迹。

用法是在对话框里发一句：

```text
Read tasks/02-install-deps.md and do exactly what it says. Do not modify that file.
```

```text
中文对照（仅供你理解，发给 AI 时用上面的英文）：

读 tasks/02-install-deps.md，严格照它说的做。不要修改那个文件。
```

任务书较长时，用文件比往终端里粘贴多行文本更稳妥。

`tasks/` 的文件名编号要连续，一个任务一个文件，不要在同一个文件里写两个任务。

---

## 第 5 章 计划模式：先看方案，再动手

### 5.1 什么时候用

任务涉及三个以上文件时，先让 AI 出计划。第 2.3 节讲了看计划时看什么，这一节讲怎么操作。

### 5.2 进入和退出

Claude Code 有一个**计划模式**：在这个模式下，AI 只读文件、查代码、写方案，不改任何文件。三种进入方式：

| 方式 | 适用场景 |
| --- | --- |
| 在输入框按 `Shift+Tab` | 切换权限模式，每按一次换一种，循环到显示计划模式为止 |
| 启动时加参数 `claude --permission-mode plan` | 你事先就知道这个任务要先出计划 |
| 输入 `/plan` 后接一句话描述 | 在当前对话里临时进入 |

`Shift+Tab` 的循环顺序是：默认模式 → 自动接受编辑 → 计划模式，再往后是某些环境里才有的其他模式。看输入框下方的模式提示，确认当前在计划模式再发任务书。

退出时也按 `Shift+Tab` 切回去，或者等 AI 提交计划给你确认。

### 5.3 一次完整的计划对话

以"运行时协议层"为例。这是上手教程第 8 章的内容，按 1.1 的尺度属于"三五个文件、围绕一个概念"，正适合先出计划。

**第一步：进入计划模式**，把任务书发出去。注意任务书里的验收命令，这次要写成 AI 在计划阶段就能核对的命令：

```text
Plan this task, do not implement it yet.

## Goal
Add the runtime protocol to this lab: the types for a runtime backend, its commands, and its events, plus an in-memory backend used only by tests and scripts.

## Acceptance
- `pnpm typecheck` passes.
- `pnpm exec tsx scripts/runtime-once.ts basic` prints `run.settled` with reason `completed` and exits.

## Scope
- May create: lib/runtime/protocol/, lib/runtime/backends/event-queue.ts, lib/runtime/in-memory-backend.ts, scripts/runtime-once.ts
- Do not touch: app/, package.json (ask me first if a new script is needed)

## Reference
- ../piwork/lib/runtime/protocol/ is read-only. Read the installed source there; do not guess the event shape.
- ../piwork/lib/runtime/backends/event-queue.ts is read-only.

## Constraints
- No database, no real AI model. Everything runs in memory.

In your plan, list every file you will create and what goes in each one.
```

```text
中文对照（仅供你理解，发给 AI 时用上面的英文）：

先看这个任务，先不要实现。

## 目标
给这个 lab 加上运行时协议：运行时后端的类型、它的命令和事件，再加一个只给测试和脚本用的内存后端。

## 验收
- `pnpm typecheck` 通过。
- `pnpm exec tsx scripts/runtime-once.ts basic` 打印 `run.settled`，reason 为 `completed`，然后退出。

## 范围
- 可以创建：lib/runtime/protocol/、lib/runtime/backends/event-queue.ts、lib/runtime/in-memory-backend.ts、scripts/runtime-once.ts
- 不要碰：app/、package.json（如果需要加新脚本，先问我）

## 参考
- ../piwork/lib/runtime/protocol/ 是只读的。读那里已安装的源码；不要猜事件的形状。
- ../piwork/lib/runtime/backends/event-queue.ts 是只读的。

## 约束
- 不用数据库，不用真实的 AI 模型。全部在内存里运行。

在计划里列出你要创建的每一个文件，以及每个文件里放什么。
```

**第二步：审查计划。** AI 会给出一个方案，通常包含：要新建哪些文件、每个文件放什么、实现顺序。按 2.3 的三条去核对。对照 piwork 的目录职责，正确的划分应该是：

- `protocol/` 里只有类型，不放实现。
- `backends/` 里是各种后端的适配器，实现同一个接口。
- 测试和脚本不放在 `app/` 或 `lib/` 里。

**第三步：有问题就改计划，不要批准。** 在计划对话框里选择"继续计划"，然后发：

```text
Keep planning. Changes to the plan:
1. <What is wrong and what you want instead>
2. <...>
```

```text
中文对照（仅供你理解，发给 AI 时用上面的英文）：

继续做计划。计划要改的地方：
1. <哪里不对，你希望改成什么>
2. <……>
```

改到满意为止。在计划阶段改一句话，比写完代码再改便宜得多。

**第四步：批准计划，开始实现。** AI 再次提交计划时，会让你选择如何继续。各选项的含义：

| 选项 | 含义 | 什么时候选 |
| --- | --- | --- |
| 同意，并自动接受后续的文件修改 | AI 改文件时不再逐个征求同意 | 你已经信任这份计划，想让它一口气做完 |
| 同意，但每次修改仍然手动确认 | AI 每改一个文件都先问你 | **新手建议选这个**。你能看到它每次改什么 |
| 不同意，继续计划 | 回到计划阶段 | 方案还有问题 |

计划模式下 `Shift+Tab` 的作用是同意当前计划。如果你想退出计划模式而不是同意，先按 `Esc`。

### 5.4 批准之后你仍然要做的事

批准计划不等于任务完成。AI 写完以后，照常做 2.4 的三步：`git status`、自己跑验收命令、读不懂的地方问清楚。

一个额外的检查：**实际改动的文件是不是计划里列的那些**。

```bash
git status --short
```

把输出和计划里的文件清单对一遍。多出来的文件要问原因，少了的文件要问是不是漏了。

---

## 第 6 章 管理上下文：什么时候清、什么时候压缩

### 6.1 为什么需要管

AI 每次回答都要重读整个对话。对话越长，它读得越多，速度变慢，而且早期的内容会被稀释，出现"忘了你前面说过的规则"这种现象。

这和上手教程讲的 RunManager 是一个道理：事件日志越长，重放越贵。解决办法也一样：**及时收尾，另起新的一段。**

### 6.2 两条规则

**规则一：一个任务结束就 `/clear`。**

`/clear` 清空对话，开始一段全新的对话，之前的上下文全都不带入。每提交一个任务，就 `/clear` 一次，再发下一个任务的任务书。这样每个任务都从干净的状态开始，前一个任务的讨论不会干扰后一个。

**规则二：一个任务做到一半，对话已经很长，用 `/compact`。**

`/compact` 把现有对话压缩成一份摘要，保留对话的连续性，释放空间。它适合"同一个任务还没做完、但中间试了很多轮"的情况。

也可以带一句指令，告诉它摘要里重点保留什么：

```text
/compact Keep the task brief, the acceptance criteria, and every decision we made. Drop the failed attempts.
```

```text
中文对照（仅供你理解，发给 AI 时用上面的英文）：

/compact 保留任务书、验收标准和我们做过的每一个决定。丢掉失败的尝试。
```

| 命令 | 做什么 | 之后 | 什么时候用 |
| --- | --- | --- | --- |
| `/clear` | 开始全新对话 | 之前的内容全部不保留 | 一个任务提交之后 |
| `/compact` | 把对话压缩成摘要 | 还是同一段对话，保留要点 | 同一个任务做太久 |
| `claude -c` 或 `claude -r` | 恢复之前的对话 | 回到某次历史对话 | 中途关了终端，想接着做 |

`claude -c` 接着当前目录最近的一次对话；`claude -r` 列出历史对话让你选。这两个是终端命令，不是对话框里的命令。

### 6.3 上下文清掉了，规则不能丢

`/clear` 之后 AI 不记得前面的事。所以**不能靠对话历史来传递规则**，要靠文件。有两种文件：

- **任务书文件**（4.4 的 `tasks/` 目录）：每次发任务时让它读。
- **项目指令文件**（第 12 章的 `CLAUDE.md`）：每次对话自动加载。

这就是为什么规则要尽早写进文件，而不是每次在对话里重复一遍。

### 6.4 顺手用的几个命令

| 命令 | 用途 |
| --- | --- |
| `@` 加文件路径，例如 `@lib/db/schema.ts` | 把这个文件的内容附进你的消息 |
| `/status` | 查看当前模型、版本、账号信息 |
| `/cost` | 查看本次会话的用量 |
| `/config` | 打开设置 |

`@` 只带单个文件的内容。写 `@目录/` 只会得到那个目录的文件清单，不包含文件内容。单个文件太长时也不会完整带入。

---

## 第 7 章 验证与回滚：出了问题怎么退回去

### 7.1 三道防线

改动出问题时，按从轻到重的顺序退：

| 防线 | 做什么 | 能退多远 | 代价 |
| --- | --- | --- | --- |
| 对话里指出错误 | 告诉 AI 哪里不对，让它改 | 改动很小的时候用 | 最小，但要消耗对话长度 |
| 撤销检查点 | 用 `/rewind` 回到之前某个时刻 | 本次会话里它做过的文件修改 | 丢掉那之后的对话 |
| 回滚 Git 提交 | `git` 命令退到上一个提交 | 整个任务 | 丢掉这个任务的全部改动，但之前提交的都在 |

### 7.2 第一道：在对话里改

见第 8 章。

### 7.3 第二道：`/rewind`

Claude Code 会给会话保存**检查点**。在输入框里输入 `/rewind`（输入框为空时连按两次 `Esc` 也可以），会列出可以回到的时刻，让你选择恢复什么：

- 代码和对话都恢复
- 只恢复对话
- 只恢复代码
- 从某个时刻开始压缩

选择之后，会回到那个时刻的状态。

有两个限制要知道：

- 它只管 AI 用编辑工具做的文件修改。AI 通过命令行改的文件（比如 `pnpm add` 装的依赖、脚本生成的迁移文件）、多数子代理做的修改，不在恢复范围内。
- 所以它**不能代替 Git**。两者的分工是：小范围的撤销用 `/rewind`，任务级的回滚用 Git。

### 7.4 第三道：Git 回滚

每个任务一个提交（2.5），所以回滚的单位也是任务。三种常见情况，**先看清楚状态再选命令**。

**情况一：AI 改了文件，还没提交，想全部丢掉。**

```bash
git status --short          # 看有哪些改动
git diff                    # 看具体改了什么
git restore .               # 丢掉所有已跟踪文件的改动
git clean -n                # 预览会删掉哪些未跟踪文件，-n 表示只预览
```

确认预览里的文件确实是你不想要的，再执行：

```bash
git clean -f
```

> `git clean` 会直接删除文件，不经过回收站。先跑带 `-n` 的预览，看清了再去掉 `-n`。`node_modules/` 和 `.env.local` 这类未入库的东西如果没写进 `.gitignore`，也会出现在预览里，所以 `.gitignore` 要先写好（上手教程第 2.4 节）。

**情况二：已经提交了，想退回上一个提交。**

```bash
git log --oneline -5        # 找到你想回到的那个提交
git reset --hard <commit>   # 例如 git reset --hard a1b2c3d
```

`--hard` 会丢掉工作区里所有未提交的改动，执行前先跑 `git status` 看清楚。

**情况三：已经推送到远端了。**

这时不要用 `reset`，改用一个"反向提交"把改动撤销：

```bash
git revert <commit>
```

学习阶段你只在本地操作，前两种情况就够了。

### 7.5 一个完整的回滚练习

建议在 lab 里真的做一次，比读十遍都有用。前提是你已经做完了第 3 章的初始化任务并提交。

**第一步：故意让 AI 做一个破坏性改动。**

```text
Add a file named BREAK.md at the project root with the text "this is a mistake".
```

```text
中文对照（仅供你理解，发给 AI 时用上面的英文）：

在项目根目录新建一个名为 BREAK.md 的文件，内容是 "this is a mistake"。
```

**第二步：确认改动存在。**

```bash
git status --short
```

应该看到 `?? BREAK.md`。

**第三步：撤销。** 输入 `/rewind`，选一个做这个改动之前的时刻，恢复代码。

**第四步：验证。**

```bash
git status --short
```

输出为空，说明撤销成功。

**第五步：如果 `/rewind` 没有恢复这个文件**（比如 AI 是用命令行建的文件），用 Git：

```bash
git clean -n
git clean -f
```

做完这个练习，你就知道两道防线各自靠不靠得住了。

---

## 第 8 章 修错的对话：怎么告诉 AI 哪里不对

### 8.1 一条原则：给证据，不给评价

AI 改错的时候，最容易说的两句是"不对"和"还是不对"。这两句话里没有任何可以用来的信息。要给的是**证据**：命令是什么、输出是什么、你期望的是什么。

| 不要这样说 | 要这样说 |
| --- | --- |
| 报错了 | `pnpm typecheck` 输出：`lib/db/queries.ts(12,7): error TS2345: Argument of type 'string' is not assignable to parameter of type 'number'.` |
| 页面不对 | 打开 `http://localhost:3000/ping`，显示 404。期望看到 `pong` |
| 不是我想要的 | 我要的是每条消息单独一个事件，你现在把所有文本合成一条了 |
| 你改多了 | 任务书里只允许改 `lib/db/queries.ts`，你还改了 `app/page.tsx`。恢复它 |

### 8.2 修错对话的模板

```text
The acceptance check failed. Here is the evidence.

Command I ran: <command>
Output: <paste the full output>
What I expected: <expected output from the task brief>

Fix it so the acceptance check passes.
Constraints from the task brief still apply: only modify <files>.
If you need to change something outside the scope to fix this, stop and ask me first.
```

```text
中文对照（仅供你理解，发给 AI 时用上面的英文）：

验收检查没有通过。下面是证据。

我运行的命令：<command>
输出：<粘贴完整输出>
我期望的结果：<任务书里的预期输出>

把它修到验收检查通过为止。
任务书里的约束依然有效：只修改 <files>。
如果为了修复它需要改范围之外的东西，先停下来问我。
```

```text
中文对照（仅供你理解，发给 AI 时用上面的英文）：

运行 `pnpm typecheck`。如果失败，修掉错误再跑一次。通过时停下，或者试满 3 次之后停下。只修改任务范围内的文件。
```

三处要点：

- **贴完整输出**，从第一行报错贴到最后一行。AI 需要看完整的调用过程才能定位。
- **重申范围**。修错的时候 AI 最容易越界：改着改着顺手把别处也改了。
- **越界要先问**。这一句给了一个明确的停止点。

### 8.3 让 AI 自己先查

有一种更省事的办法：不贴输出，直接让它自己跑验收命令并修到通过。

```text
Run `pnpm typecheck`. If it fails, fix the errors and run it again. Stop when it passes, or after 3 attempts. Only modify files inside the task scope.
```

```text
中文对照（仅供你理解，发给 AI 时用上面的英文）：

运行 `pnpm typecheck`。如果失败，修掉错误再运行一次。通过时停下，或者尝试满 3 次后停下。只修改任务范围内的文件。
```

设一个次数上限很重要，不设的话它可能无限地试下去。上限到了还没修好，它会停下来报告，这时你再介入。

**但是：它说修好了，你仍然要自己跑一遍验收命令。** 让它修可以，让它验收不行。

### 8.4 什么时候该放弃这个对话

出现下面任何一种情况，不要再修了，换一种做法：

- 同一个错误修了三轮以上。
- AI 开始为了通过验收而改验收本身，比如修改测试的断言、给类型加 `any`、跳过某个检查。
- 改动范围越来越大，你已经看不懂它改了什么。

放弃的步骤：

1. 用 Git 回到上一个提交（7.4 的情况一或情况二），不要带着半成品进入下一个对话。
2. `/clear`。
3. 看一下任务书，想想是不是哪里写得有歧义，改一下。
4. 把任务拆得更小一点，重新发。

回头再看上手教程的附录，里面记着写那份教程时真实踩到的三个坑：流不关闭导致挂起、忘了结束订阅者、函数签名漏参数。这三个都是靠**跑验收命令**发现的，不是靠读代码发现的。你用 AI 写代码时也一样，验收命令是你的底线。

---

## 第 9 章 权限：哪些可以放行，哪些必须自己按

### 9.1 权限提示是什么

AI 每做一件事（运行命令、改文件、读某个目录），Claude Code 都可能弹出一个确认，问你允许不允许。每一项都属于一个**工具**：运行命令是 `Bash`，改文件是 `Edit`，读文件是 `Read`。

**新手的做法：全部手动确认，每一条都看清楚再按。** 这是你知道 AI 在做什么的唯一机会。等你对一个任务里它通常会做什么有了概念，再考虑对特定的安全命令放行。

### 9.2 哪些可以放行，哪些不要

| 类别 | 例子 | 建议 |
| --- | --- | --- |
| 只读操作 | 读文件、`git status`、`git diff`、`git log`、`ls` | 可以放行 |
| 项目内的检查命令 | `pnpm typecheck`、`pnpm check`、跑测试 | 可以放行 |
| 修改项目内的源码文件 | 改 `lib/`、`app/`、`tests/` 下的文件 | 熟悉之后可以放行，早期手动 |
| 安装依赖 | `pnpm add …` | 手动。装了什么决定了项目的供应链 |
| Git 提交、分支操作 | `git commit`、`git reset`、`git push` | **手动**。提交由你来做（2.5） |
| 删除文件 | `rm`、`git clean`、`git reset --hard` | **手动**，每次都看清楚 |
| 访问网络或外部服务 | `curl`、`git push`、调用外部接口 | **手动** |
| 带密钥的文件 | `.env.local`、`.env` | **不让读**。里面是你的模型 API key |

最后一条要单独说：`.env.local` 里有 `AUTH_SECRET` 和模型 API key。AI 读到了，这些内容就会进入对话，可能被写进别的文件或输出里。做法是两步：

1. 确认 `.gitignore` 里有 `.env.*`（piwork 自己就是这样，并且用 `!.env.example` 保留了模板）。
2. 弹出读取 `.env.local` 的确认时选拒绝。如果它需要某个变量的值，由你判断要不要告诉它。

### 9.3 放行一条规则

确认框里通常有"允许并且以后不再询问"之类的选项，选它就会保存一条规则。也可以用 `/permissions` 打开规则管理界面，查看、添加、删除规则。

规则存在 `.claude/settings.json`（项目共享，可入库）或 `.claude/settings.local.json`（个人，不入库）里，形如：

```json
{
  "permissions": {
    "allow": [
      "Bash(pnpm typecheck)",
      "Bash(pnpm check)",
      "Bash(pnpm test:*)"
    ]
  }
}
```

`Bash(pnpm test:*)` 表示允许所有以 `pnpm test:` 开头的命令。

建议新手只放行只读和检查两类，并且放在个人的 `settings.local.json` 里。**不要把 `settings.json` 提交进 piwork 仓库**，那是你只读参考的仓库。

> 提醒：piwork 的 `.gitignore` 里有一行 `.claude/`，所以即使你在 piwork 目录里开过 Claude Code，它生成的本地设置也不会入库。但你仍然不要在 piwork 目录里让 AI 改代码，所有改动都在 lab 里做。

### 9.4 不要用的几个开关

下面这些能让 AI 不再询问，但对新手都是危险的，学习阶段不要用：

| 开关 | 作用 | 为什么不要用 |
| --- | --- | --- |
| `--dangerously-skip-permissions` | 跳过全部权限检查 | 一条错误的命令就能删掉文件或泄露密钥 |
| `--permission-mode bypassPermissions` | 同上 | 同上 |
| `--permission-mode dontAsk` | 该询问时一律自动拒绝，不弹窗 | 听起来安全，但它会直接导致任务失败，而你不知道原因 |

"自动接受编辑"模式（`acceptEdits`，`Shift+Tab` 可以切到）会跳过文件修改的确认，命令的确认照旧。这个在你熟悉了之后可以用，前提是每个任务都做完 `git diff` 检查。

---

## 第 10 章 用任务清单重建整个项目

这一章把上手教程的每一章翻译成任务清单。每一项都是一个对话，都写了验收命令。**不要一次读完再做，而是做完一项再看下一项。**

每个任务的做法都一样：

1. `/clear`
2. 发任务书（按第 4 章的模板，或直接读 `tasks/` 里的文件）
3. 涉及三个以上文件的，先按第 5 章出计划
4. 做完按 2.4 验证
5. 提交

### 10.1 任务清单

表里的"上手教程"一列是每项对应的讲解，卡住时去读那一节。

| # | 任务 | 验收命令 | 通过的标志 | 上手教程 |
| --- | --- | --- | --- | --- |
| 1 | 初始化项目、装依赖 | `pnpm ls next react` | 版本号符合预期 | 1.1~1.2 |
| 2 | `tsconfig.json` | `pnpm exec tsc --noEmit` | 无报错 | 1.3 |
| 3 | 最小页面和 `scripts` | `pnpm dev`、`pnpm typecheck` | 浏览器看到页面；类型检查通过 | 1.4~1.6 |
| 4 | Biome（通过 Ultracite） | `pnpm check` | 无报错 | 2.1 |
| 5 | husky + lint-staged | 提交一次，看钩子是否运行 | 提交时自动跑 lint | 2.2 |
| 6 | `.env.example` 与 `.gitignore` | `git status --short` | `.env.local` 不在列表里 | 2.4 |
| 7 | `next.config.ts`、`proxy.ts` 的 `/ping` | `curl http://localhost:3000/ping` | 输出 `pong` | 3.1~3.2 |
| 8 | `instrumentation.ts` | `pnpm dev` 的启动日志 | 启动时打印一次 | 3.3 |
| 9 | 数据库三张表 | `pnpm db:generate` | 生成一个迁移文件 | 4.1~4.3 |
| 10 | 执行迁移、连接池 | `pnpm db:migrate`、`\dt` | 表已建好 | 4.4~4.5 |
| 11 | 查询层 | `pnpm typecheck` | 通过 | 4.6 |
| 12 | NextAuth 配置和登录接口 | `curl http://localhost:3000/api/auth/session` | 返回 JSON | 5.2~5.3 |
| 13 | 注册 Server Action | 页面上注册一个账号 | 数据库里多了一个用户 | 5.4 |
| 14 | 鉴权接进 `proxy.ts`、登录页 | 未登录访问 `/` | 被重定向到 `/login` | 5.5~5.6 |
| 15 | zod 校验 + 错误模型 | `pnpm typecheck` | 通过 | 6.2~6.3 |
| 16 | next-intl | `pnpm typecheck`、`pnpm dev` | 通过；页面显示中文 | 6.4 |
| 17 | 一个规范的 API 路由 | `curl` 带合法和非法参数 | 合法返回数据，非法返回统一错误 | 6.5 |
| 18 | 最小 Pi 会话脚本 | `pnpm exec tsx scripts/pi-once.ts` | 终端打印出 Pi 的事件类型 | 7.5 |
| 19 | 运行时协议和事件队列 | `pnpm typecheck` | 通过 | 8.2~8.4 |
| 20 | 内存后端 | `pnpm exec tsx scripts/runtime-once.ts basic` | 打印 `run.settled completed` 并正常退出 | 8.6 |
| 21 | 中止命令 | `pnpm exec tsx scripts/runtime-once.ts abort` | 打印 `run.settled aborted` 并正常退出 | 8.6 |
| 22 | 精简版 RunManager | `node --import tsx --test --test-timeout=15000 tests/run-manager.test.ts` | 3 个测试全过 | 9.6~9.7 |
| 23 | SSE 路由 | `curl` 访问运行接口 | 数字逐个出现 | 10.3~10.5 |
| 24 | 前端页面接流 | 浏览器打开页面 | 数字逐个出现；中止按钮可用 | 10.4~10.5 |
| 25 | 加 Feature Flag | 第 13 章练习里的断言 | 断言通过 | 13.4 |

几个说明：

- **第 1 项和第 3 章的第一个对话不同**：第 3 章只建了 `package.json`，这一项才真正装依赖。
- **第 8 项的验收比较弱**：`instrumentation.ts` 的作用是服务启动时执行一次，日志能证明它执行了，但证明不了它执行得对。更严格的做法见 10.3。
- **第 18 项需要真实的模型 API key**，没有 key 可以先跳过，不影响后面。
- **第 23、24 项**：上手教程 10.5 的代码撰写时没有运行过（见那份教程的附录）。让 AI 写的时候更要用计划模式，并且做好多修几轮的准备。
- **沙箱（上手教程第 11 章）、模型插件（第 12 章）、测试与发布（第 14 章）没有列进清单**。前两个依赖 Docker 和外部服务，最后一个是在 piwork 仓库里跑测试。这三章建议先读、再对照，等前面 25 项做完之后再决定要不要在 lab 里重建。

### 10.2 两个完整的任务书示例

下面两份可以直接存进 `tasks/` 目录。验收命令和参考文件都是核对过的。

**任务书 A：任务 7，`/ping` 健康检查。**

```text
## Goal
Add a health check endpoint at GET /ping to this Next.js app, using the file `proxy.ts` (the request entry point). It is used to tell whether the server has started.

## Acceptance
- `pnpm typecheck` passes with no errors.
- With `pnpm dev` running, `curl -i http://localhost:3000/ping` returns status 200 and the body `pong`.

## Scope
- May create or modify: proxy.ts, package.json (only if `next.config.ts` needs a setting).
- Do not touch: app/, lib/.

## Reference
- ../piwork/proxy.ts is read-only. Look at how it handles `/ping`.

## Constraints
- Keep this minimal: do not add authentication or redirects in this task.

When done, list every file you changed and the commands you ran for acceptance.
```

```text
中文对照（仅供你理解，发给 AI 时用上面的英文）：

## 目标
给这个 Next.js 应用加一个健康检查接口 GET /ping，通过 `proxy.ts`（请求的入口文件）实现。它用来判断服务是否已经启动。

## 验收
- `pnpm typecheck` 通过，无错误。
- 在 `pnpm dev` 运行的情况下，`curl -i http://localhost:3000/ping` 返回状态码 200，响应体为 `pong`。

## 范围
- 可以创建或修改：proxy.ts、package.json（仅当 `next.config.ts` 需要某项设置时）。
- 不要碰：app/、lib/。

## 参考
- ../piwork/proxy.ts 是只读的。看它是怎么处理 `/ping` 的。

## 约束
- 在这个任务里保持最小：不要加鉴权，也不要加重定向。

做完时，列出你改过的每一个文件，以及你为验收运行过的命令。
```

**任务书 B：任务 19~21，运行时协议层。**

```text
Plan this first, do not implement until I approve the plan.

## Goal
Add the runtime protocol to this lab: the types for a runtime backend, its commands, and its events. Then add an in-memory backend that replays a scripted run, and a script that runs it once.

## Acceptance
- `pnpm typecheck` passes with no errors.
- `pnpm exec tsx scripts/runtime-once.ts basic` prints a `run.settled` event with reason `completed` and exits by itself.
- `pnpm exec tsx scripts/runtime-once.ts abort` prints a `run.settled` event with reason `aborted` and exits by itself.

## Scope
- May create: lib/runtime/protocol/, lib/runtime/backends/event-queue.ts, lib/runtime/in-memory-backend.ts, scripts/runtime-once.ts
- Do not touch: app/

## Reference
- ../piwork/lib/runtime/protocol/ is read-only. Take the type definitions from the installed source there.
- ../piwork/lib/runtime/backends/event-queue.ts is read-only.

## Constraints
- No database, no real AI model. Everything runs in memory.
- New code comments in English.

In your plan, list every file you will create and what goes in each one.
```

```text
中文对照（仅供你理解，发给 AI 时用上面的英文）：

先做计划，在我批准计划之前不要实现。

## 目标
给这个 lab 加上运行时协议：运行时后端的类型、它的命令和事件。然后加一个按脚本重放一次运行的内存后端，以及一个把它运行一次的脚本。

## 验收
- `pnpm typecheck` 通过，无错误。
- `pnpm exec tsx scripts/runtime-once.ts basic` 打印一个 `run.settled` 事件，reason 为 `completed`，并且自行退出。
- `pnpm exec tsx scripts/runtime-once.ts abort` 打印一个 `run.settled` 事件，reason 为 `aborted`，并且自行退出。

## 范围
- 可以创建：lib/runtime/protocol/、lib/runtime/backends/event-queue.ts、lib/runtime/in-memory-backend.ts、scripts/runtime-once.ts
- 不要碰：app/

## 参考
- ../piwork/lib/runtime/protocol/ 是只读的。类型定义取自那里已安装的源码。
- ../piwork/lib/runtime/backends/event-queue.ts 是只读的。

## 约束
- 不用数据库，不用真实的 AI 模型。全部在内存里运行。
- 新代码注释用英文。

在计划里列出你要创建的每一个文件，以及每个文件里放什么。
```

任务书 B 里特意写了"脚本要自己退出"。上手教程的附录记着，写第 8 章 lab 时真实踩到的坑就是：后端到了终态之后流没有关闭，脚本永远不退出。把"能正常退出"写进验收，这个问题就会被验收命令抓住。

### 10.3 把验收写强

任务清单里有几项的验收偏弱，可以用下面的办法加强。一个通用的思路是：**让 AI 在写功能之前或之后，先写一个会失败的检查。**

例如任务 8（`instrumentation.ts`）：

```text
## Acceptance
- `pnpm dev` prints `[boot] instrumentation ran` exactly once at startup.
- Run `pnpm dev` three times. It prints the line exactly once each time.
```

```text
中文对照（仅供你理解，发给 AI 时用上面的英文）：

## 验收
- `pnpm dev` 在启动时恰好打印一次 `[boot] instrumentation ran`。
- 运行 `pnpm dev` 三次。每次都恰好只打印这一行一次。
```

例如任务 4（Biome）：

```text
## Acceptance
- `pnpm check` passes on the current code.
- Add a temporary file `tmp-lint-check.ts` containing `const x = 1` (unused variable). `pnpm check` must fail and report that file. Then delete the file and confirm `pnpm check` passes again.
```

```text
中文对照（仅供你理解，发给 AI 时用上面的英文）：

## 验收
- `pnpm check` 在当前代码上通过。
- 新建一个临时文件 `tmp-lint-check.ts`，内容为 `const x = 1`（未使用的变量）。`pnpm check` 必须失败并报告该文件。然后删除该文件，确认 `pnpm check` 再次通过。
```

第二个例子的思路是**验证检查器本身在工作**：一个从不报错的 lint，和一个没装的 lint 没有区别。上手教程第 14.5 节讲的"一个守护规则本身的测试"就是这个思路，对应 piwork 里检查 i18n 文案的那组测试。

---

## 第 11 章 读懂 AI 写的代码：这是学习本身

### 11.1 为什么不能跳过这一步

你的目标是学会这个项目。如果代码全是 AI 写的、你一行都没读，项目做完了，学习却没有发生。所以 2.4 的第三条"读一遍看不懂的地方"不是可选项，**它就是学习本身**。

好消息是不需要逐行读。做法是分层：先看结构，再看关键处，最后才看细节。

### 11.2 三层读法

**第一层：结构。** 做完一个任务，先问 AI 要一张地图：

```text
List the files you created or changed in this task. For each file, give me: its path, its responsibility in one sentence, and what it exports.
```

```text
中文对照（仅供你理解，发给 AI 时用上面的英文）：

列出这个任务里你创建或修改的文件。对每个文件告诉我：它的路径、用一句话说明它的职责，以及它导出了什么。
```

然后对照 piwork 的目录职责（`AGENTS.md` 里的 Directory map）核对。路由只做鉴权和编排、数据访问在 `lib/db`、测试在 `tests/`。结构对了，后面的细节才有意义。

**第二层：关键处。** 每个任务都有一两处是"这个任务的核心"。比如：

| 任务 | 核心处 | 要问的问题 |
| --- | --- | --- |
| 事件队列 | 订阅者怎么拿到事件、流怎么结束 | 为什么用一个 Promise 数组而不是直接 push？ |
| 内存后端 | 终态之后流关不关 | 为什么这里故意不关？ |
| RunManager | `attach` 和 `settle` 两个函数 | 为什么先把订阅者加进去、再补历史事件？ |
| 连接池 | 为什么挂在 `globalThis` 上 | 开发模式热更新时会发生什么？ |

问的时候**带上"为什么"**，而不是"这是什么"：

```text
In lib/runtime/run/run-manager.ts, explain the attach function. Why does it add the subscriber first and then replay the log? What would break if the order were reversed?
```

```text
中文对照（仅供你理解，发给 AI 时用上面的英文）：

在 lib/runtime/run/run-manager.ts 里，解释 attach 函数。为什么它先加入订阅者、然后才重放日志？如果顺序反过来，什么会出问题？
```

**第三层：细节。** 只读你将来会改的地方，以及你完全看不懂的地方。后者有两条路：让它解释，或者让它改写成你看得懂的写法。

```text
I don't understand this part: <paste the lines>. Explain it as if I am new to TypeScript. Then tell me: is there a simpler way to write it that does the same thing?
```

```text
中文对照（仅供你理解，发给 AI 时用上面的英文）：

我看不懂这一部分：<粘贴那几行>。请像对 TypeScript 新手那样解释它。然后告诉我：有没有更简单的写法能做同样的事？
```

### 11.3 让 AI 当老师：三句最好用的问话

这三句比任何详细的指令都管用，因为它们逼 AI 给出**可核对**的回答，而不是泛泛的解释。

**第一句：要我预测。** 不让它直接讲，而是先让你猜。

```text
Don't explain the code yet. Ask me three questions about how it works. I will answer, then you tell me what I got wrong.
```

```text
中文对照（仅供你理解，发给 AI 时用上面的英文）：

先不要解释代码。问我三个关于它怎么工作的问题。我来回答，然后你告诉我哪些答错了。
```

**第二句：要反例。** 理解一个设计，最快的办法是看没有它会怎样。

```text
Show me one concrete scenario that would break if we removed <the design decision>. Write the scenario as a sequence of steps.
```

```text
中文对照（仅供你理解，发给 AI 时用上面的英文）：

给我看一个具体的场景：如果去掉<那项设计决定>，它会出问题。把这个场景写成一串步骤。
```

上手教程里每章的"想一想为什么"都是这个套路，比如 9.5 节讲"为什么不能用断开连接来表示停止"。让 AI 对着你自己那版代码再讲一遍，理解会深得多。

**第三句：要对照。** 让 AI 把你的 lab 版本和 piwork 的真实版本放在一起比较。

```text
Compare my lib/runtime/run/run-manager.ts with ../piwork/lib/runtime/run/run-manager.ts (read-only). List what the real version has that mine does not, grouped by the problem each one solves. One line per item. Do not change any files.
```

```text
中文对照（仅供你理解，发给 AI 时用上面的英文）：

把我的 lib/runtime/run/run-manager.ts 与 ../piwork/lib/runtime/run/run-manager.ts（只读）做比较。列出真实版本有、而我的版本没有的东西，按每一样所解决的问题分组。每项一行。不要修改任何文件。
```

对照完，你会得到一张"下一步可以学什么"的清单。上手教程第 15 章的对照总表就是这样整理出来的。

### 11.4 不要让 AI 替你思考

有一种用法看着像学习，其实没有用：让 AI 写一份"这个模块的讲解"，你读一遍就过了。读得懂和写得出是两回事。

检查自己是不是真的学会了，用上手教程第 15.3 节的 34 道自测题。**不要让 AI 替你回答**，自己先答，答完再让 AI 批改：

```text
Here is my answer to a question about this project: <your answer>. The question is: <question>. Grade it. Point out what is wrong or missing. Do not rewrite the answer for me.
```

```text
中文对照（仅供你理解，发给 AI 时用上面的英文）：

这是我关于这个项目一道题的答案：<你的答案>。题目是：<question>。请批改。指出哪里错了或漏了。不要替我重写答案。
```

最后一句很重要。不写它，AI 会直接给你一份标准答案，你就又只是读了一遍。

---

## 第 12 章 给工具立规矩：项目指令文件

### 12.1 它解决什么问题

每个对话开始时都要重复一遍"注释用英文""测试放在 tests 目录""不要碰 app 以外的地方"，很累，而且忘了说就会出问题。

**项目指令文件**是每次对话自动加载的一段说明。写进去一次，以后每个对话都生效。Claude Code 读的是项目根目录的 `CLAUDE.md`。

### 12.2 一个关于 `AGENTS.md` 的事实

piwork 根目录有一个 `AGENTS.md`，里面是给 AI 的仓库规则。你可能以为在 lab 里放一份 `AGENTS.md` 就够了。需要注意：

- Claude Code **会**读 `AGENTS.md`，但**默认只在没有 `CLAUDE.md` 的时候才读**。
- 也就是说，同一个目录下两个文件都有时，只有 `CLAUDE.md` 被加载，`AGENTS.md` 会被跳过，不提示。
- 要两个都加载，在 `/config` 里把 "Project instructions" 一项设为同时读取两者。

对 lab 的建议是：**只放一个 `CLAUDE.md`**，里面用 `@` 引用你想带入的其他文件。规则简单，就不会出错。

### 12.3 动手：生成并修改你的 `CLAUDE.md`

**第一步：让 AI 起草。** 在 lab 目录的对话里输入：

```text
/init
```

中文含义：初始化。让 AI 分析项目并生成 `CLAUDE.md`。

它会分析项目，生成一份 `CLAUDE.md`。如果已经有这个文件，它不会覆盖，而是建议改进之处。

**第二步：读一遍，删掉看不懂的。** 自动生成的内容通常有两类问题：写得太泛（"保持代码整洁"这类没有信息量的话），或者把你还没有的功能写成了已有的。**每一条规则都应该是你能说出来"违反了会怎样"的。** 说不出来的，删掉。

**第三步：补上 piwork 的规则。** 把 `AGENTS.md` 里对 lab 适用的几条抄过来。下面是一份可以直接用的起点：

```markdown
# piwork-lab

This is a learning lab. I am rebuilding a Next.js app one small task at a time, to learn how it works.

## How to work with me

- One task per conversation. Do only what the task brief asks.
- Do not make git commits. I commit myself.
- Never read .env.local or any file containing secrets.
- After finishing a task, list every file you changed and the commands you ran.

## Project rules

- New code comments are in English.
- User-facing strings go through the i18n catalogs; never hardcode UI copy.
- Tests live in tests/, never next to the code under app/ or lib/.
- Data access lives in lib/db; routes handle auth and orchestration only.
- The direction of a chat change is: route → RunManager → RuntimeBackend → runtime session. The UI only consumes runtime events.

## Commands

- Type check: `pnpm typecheck`
- Lint: `pnpm check`
- Tests: `node --import tsx --test --test-timeout=15000 <file>`
- Dev server: `pnpm dev`

## Reference

The real project is at ../piwork. It is read-only. Never create, modify, or delete anything there.
```

**第四步：引用上手教程。** 如果希望 AI 在做某个任务前读过对应的讲解，可以在 `CLAUDE.md` 末尾加一行引用：

```markdown
@../piwork/docs/learning-path.zh-CN.md
```

`@` 加路径表示"把这个文件的内容也带进来"。但要注意两点：那份教程有 3700 多行，每次对话都带上会占用不少上下文；而且引用工作目录之外的文件时，第一次会有一个确认提示。**更推荐的做法是不在这里引用，而是在需要的那一份任务书里写**（模板里的 `Reference` 一项），用哪个带哪个。

### 12.4 什么时候回来改它

出现下面任何一种情况，就往 `CLAUDE.md` 里加一条：

- 同一件事情你在对话里纠正了两次以上。
- AI 两次犯了同一个错（比如又把测试放错目录）。

反过来，一条规则你从没见过它被违反，可以删掉。**指令文件越短越有效**，写满了没人看的规则，重要的那几条反而会被忽略。

### 12.5 把重复的提示词做成自定义命令

有一类提示词你每个任务都要发，比如第 8 章的修错模板、11.3 的对照请求。可以把它做成一个斜杠命令。

在 lab 里建文件 `.claude/commands/compare.md`，内容是：

```markdown
Compare the file I name with the file at the same path under ../piwork (read-only). List what the real version has that mine does not, grouped by the problem each one solves. One line per item. Do not change any files.

File: $ARGUMENTS
```

保存后在对话框里输入：

```text
/compare lib/runtime/run/run-manager.ts
```

中文含义：比较 `lib/runtime/run/run-manager.ts` 这个文件。斜杠后面跟的是你要比较的文件路径。

`$ARGUMENTS` 会被你斜杠后面写的内容替换。自定义命令就是提示词文件，内容用英文写。

说明一下格式：`.claude/commands/<名字>.md` 是较早的格式，现在仍然有效，好处是一个文件就够，适合新手。Claude Code 目前更推荐的是 **skill** 格式：`.claude/skills/<名字>/SKILL.md`，适合需要附带多个文件或参考资料的复杂提示词。两种格式的调用方法相同，都是输入 `/<名字>`；同名两者都存在时，skill 优先。本篇的例子用简单格式即可。

每个命令只做一件事。如果一个命令文件超过二十来行，说明它承担了两个任务，拆开。

---

## 第 13 章 让 AI 审查代码

### 13.1 审查是验证的补充，不是替代

2.4 要求你自己跑验收命令。审查是另一个角度：验收命令只能证明"结果符合预期"，证明不了"实现方式没有隐患"。两者合起来才完整。

**先跑验收，再审查。** 一个连验收都没通过的改动，审查它没有意义。

### 13.2 三种审查，各管一类问题

| 命令 | 查什么 | 不查什么 |
| --- | --- | --- |
| `/review`（`/code-review` 是同一个命令的别名） | 代码缺陷、逻辑错误 | 文风 |
| `/security-review` | 当前分支改动里的安全漏洞 | 逻辑是否正确 |
| `/simplify` | 改动里可以清理、简化的地方并直接应用 | **缺陷**。它不做查错 |

三个要点：

- `/security-review` 需要 `origin` 远端，新建的 lab 仓库没有远端时它会失败。用法是先把审查范围提交到一个分支。
- `/simplify` 会**直接修改代码**。跑完以后重新跑一遍验收命令，它简化出来的代码同样可能出错。
- `/review` 可以只审某个文件或某次改动，不必审整个分支。

### 13.3 一次审查对话

**第一步：让 AI 审查当前没提交的改动。**

```text
/review
```

中文含义：审查。不带参数时审查当前未提交的改动。

它会读 `git diff`，给出一份问题清单，每条标明严重程度和所在文件行号。

**第二步：逐条核对。** 审查结果是 AI 给的，同样可能错。每一条都自己打开文件看一眼，分成三类：

| 类别 | 判断方法 | 处理 |
| --- | --- | --- |
| 真问题 | 你能复现，或者能说清楚它什么时候会出事 | 修 |
| 不确定 | 你看不出它说得对不对 | 让 AI 解释触发条件，见下面 |
| 不是问题 | 这是有意为之，或者和本次改动无关 | 不改，记下原因 |

对不确定的条目，要它给出具体场景而不是结论：

```text
You reported this issue: <paste the finding>. Give me a concrete sequence of inputs or steps that triggers it. If you cannot, say so.

```

```text
中文对照（仅供你理解，发给 AI 时用上面的英文）：

你报告了这个问题：<粘贴那条审查意见>。给我一串具体的输入或步骤来触发它。如果给不出来，就直说。
```

### 13.4 更有效的一招：带着清单审查

通用的审查容易挑出表面问题。把你真正关心的东西列出来让它逐条回答，效果更好。这份清单来自 piwork 的核心约束：

```text
Review the uncommitted changes against this checklist. For each item answer Pass, Fail, or Not applicable, and cite the file and line.

1. Data access is in lib/db. Routes only do auth and orchestration.
2. New code comments are in English.
3. No UI copy is hardcoded; strings come from the i18n catalogs.
4. Tests are under tests/, not under app/ or lib/.
5. Nothing reads secrets or writes them to logs.
6. If a runtime backend fails to start, the code fails closed. It never silently falls back.
7. No `any` types and no disabled tests were added to make checks pass.

Do not fix anything. Only report.
```

```text
中文对照（仅供你理解，发给 AI 时用上面的英文）：

按照这份清单审查未提交的改动。对每一项回答 Pass、Fail 或 Not applicable（通过、不通过、不适用），并引用文件和行号。

1. 数据访问在 lib/db 里。路由只做鉴权和编排。
2. 新代码注释用英文。
3. 没有硬编码界面文案；字符串来自 i18n 文案表。
4. 测试在 tests/ 下，不在 app/ 或 lib/ 下。
5. 没有任何代码读取密钥，或把密钥写进日志。
6. 运行时后端启动失败时，代码直接失败（fail-closed）。它绝不静默回退。
7. 没有为了让检查通过而添加 `any` 类型或禁用测试。

不要修改任何东西。只报告。
```

最后一句不要省。不写的话，AI 审查完会顺手把问题全改了，这又是一堆你没看过的改动。

第 7 项是专门针对 AI 写的代码的。8.4 节提到过，AI 为了让检查通过会改测试断言、加 `any`。审查清单里明确问这一条，就能把它抓出来。

**怎么写自己的清单**：把 `AGENTS.md` 里的 Core invariants 和 Language conventions 逐条改成问句即可。你后来往 `CLAUDE.md` 里加的每条规则，也都应该出现在这份清单里。

### 13.5 让 AI 审它自己的改动有用吗

有用，但有限。它擅长找出和上下文直接相关的错误（漏了一个分支、边界条件没处理），不擅长发现自己对需求理解错了，因为它的理解和它写代码时用的是同一份上下文。

所以分工是：**验收命令管"做对了没"，审查管"做得稳不稳"，读代码（第 11 章）管"你懂了没"。**

---

## 第 14 章 换一个工具，方法不变

### 14.1 相通的部分

本篇的方法里，下面这些和工具无关，换任何 AI 编程工具都一样：

- 一个对话一个可验证的小任务。
- 任务书四要素：目标、验收、边界、约束。
- 先计划后实现。
- 看了 `git diff` 再信，验收命令自己跑。
- 规则写进文件，不靠对话历史。
- 每个任务一个提交。

要换工具，只需要重新对应三件事：**怎么进入计划阶段、怎么清理上下文、怎么管权限**。

### 14.2 Codex CLI

你机器上装着 Codex CLI（撰写时是 `codex-cli 0.172.0`）。从它的帮助里确认了这些：

| 要做的事 | Claude Code | Codex CLI |
| --- | --- | --- |
| 启动 | `claude` | `codex` |
| 非交互执行 | `claude -p "…"` | `codex exec "…"` |
| 代码审查 | `/review` | `codex review`（非交互） |
| 恢复对话 | `claude -c`、`claude -r` | `codex resume` |
| 指定目录 | `--add-dir` | `-C/--cd`、`--add-dir` |
| 审批方式 | `--permission-mode` | `-a/--ask-for-approval` |

这些只确认到命令和参数存在。Codex 的各个取值、它的指令文件怎么写、斜杠命令有哪些，**我没有核实**，用之前请看它自己的帮助或官方文档。

### 14.3 Cursor

Cursor 是带界面的编辑器，对话在侧边栏里进行。它的具体按键和设置项我没有逐一核实，所以这里不列，请以它自带的文档为准。方法上的对应关系是：

- **任务书**：照第 4 章的模板写，贴进聊天框。
- **边界**：让它改之前先看它选中了哪些文件，改动超出预期就不要接受。
- **验证**：仍然在终端里自己跑验收命令。
- **规则文件**：Cursor 也读取项目根目录的规则文件，把 12.3 的内容放进去即可；用哪个文件名以它的文档为准。

### 14.4 一个练习：同一份任务书，两个工具

这个练习能让你清楚地看到"哪些是方法、哪些是工具"。

1. 按第 4 章写一份任务书，存进 `tasks/`。
2. 用 Claude Code 做一遍，提交。
3. 回滚到做之前，或者新建一个分支。
4. 用另一个工具读同一份任务书再做一遍。
5. 比较两次的结果：都通过验收了吗？各改了哪些文件？哪一次的改动更容易读懂？

做完你会发现，任务书写得越清楚，两个工具的结果越接近；结果差得远的时候，多半是任务书里留了让它们各自去猜的空间。

---

## 附：本篇的验证情况

和上手教程一样，如实说明每部分的来源：

| 内容 | 情况 |
| --- | --- |
| Claude Code 的命令行参数和取值 | 在本机用 `claude --help`（2.1.332 版）读到 |
| Claude Code 的斜杠命令、计划模式、`/rewind` 的限制、`AGENTS.md` 的读取规则、自定义命令格式 | 对照官方文档核实，**没有在交互界面里实际操作过**。界面上的按钮文字和按键顺序以你安装的版本为准 |
| Codex CLI 的命令和参数名 | 在本机用 `codex --help` 读到命令和参数存在，取值和细节未核实 |
| Cursor | 未核实具体操作，正文只写了方法层面的对应 |
| piwork 的事实（验收命令、脚本名、参考文件路径、i18n 测试、`.gitignore`） | 取自已对照过源码的上手教程和仓库的 `package.json` |
| 任务书示例 | **没有实际发给 AI 运行过**。它们是按文中讲的规则写的，你第一次使用时可能需要按实际情况微调 |

本篇里的 `tasks/` 任务清单和两份任务书示例，建议你边用边改：哪一份让 AI 一次做对了，就留下作为模板；哪一份出了问题，把修改后的版本存回去。
