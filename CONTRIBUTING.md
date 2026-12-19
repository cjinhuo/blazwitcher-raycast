# 本地开发与调试指南

本项目是运行在 Raycast 内的 Blazwitcher 扩展，用于搜索 Google Chrome 和 ego lite 的标签页、书签、历史记录与 ego lite Space。以下命令均在项目根目录执行。

## 环境准备

- macOS、Raycast，以及 Google Chrome 或 ego lite。先启动一次需要搜索的浏览器，确保本地配置目录已生成。
- Node.js：建议使用本项目已验证的 `22.22.2`，通过 npm 安装依赖。
- 项目包含 `package-lock.json`，首次安装或恢复依赖使用 `npm ci`，避免无意更新依赖版本。
- Raycast CLI 随 `@raycast/api` 安装，无须全局安装。项目使用 macOS 自带的 `/usr/bin/osascript` 和 `/usr/bin/sqlite3` 读取浏览器数据。

可以先检查终端环境：

```bash
node --version
npm --version
```

终端中的 Node.js 用于依赖安装、构建和测试；扩展界面实际运行在 Raycast 提供的运行时中。

## 本地安装与启动

进入包含 `package.json` 的 `blazwitcher-raycast` 目录，执行：

```bash
npm ci
npm run dev
```

`npm run dev` 对应 `ray develop`，会构建代码、将扩展导入本机 Raycast，并持续监听修改。出现 `ready - built extension successfully` 后，打开 Raycast 搜索 `Blazwitcher`，只保留“Search Browser”命令，入口文件为 `src/search-all.tsx`。来源通过下拉框、`/t`／`/s`／`/b`／`/h` 和命令内快捷键切换。旧入口的 Raycast 启动热键需要改绑。

开发期间保持该终端运行。保存代码后会重新构建；自动重载由 Raycast 的 Developer 设置中的 **Auto-reload on save** 控制。如果界面未更新，先确认构建成功，再退出当前命令并重新打开。CLI 的导入和重载行为参见 [Raycast CLI 文档](https://developers.raycast.com/information/developer-tools/cli)。

在终端按 `Ctrl+C` 停止开发进程，只会停止监听和日志输出，不等于卸载扩展。下次开发重新执行 `npm run dev` 即可；不要同时启动多个相同项目的开发进程。

### 构建与安装的区别

```bash
npm run build
```

本项目的构建脚本是 `ray build -e dist`；`dist` 指构建环境，并非输出目录。当前 CLI 在未传 `-o` 时写入本机 Raycast 扩展目录并通知构建刷新，不发布到商店。首次导入或重新注册命令使用 `npm run dev`；仅需独立产物时可执行 `npx ray build -e dist -o dist`。不同 checkout 若使用同一个扩展名称，会写入同一个默认目录，验证时要确认实际加载的版本。

### 设置与权限

在扩展中按 `⌘K`，选择“Extension Preferences”：

- **History Reading Limit**：默认 `1000`，最高 `100000`。切换到“All Profiles”后仍受合并后的总上限约束。
- **Incognito Tabs**：默认关闭，需要时自行开启。

快捷键通过 `⌘K` → “Shortcut Settings”修改，保存后立即生效。来源切换默认使用 `⌘⇧0/1/2/3`，可分别自定义或留空停用额外绑定。启用 ego lite 时可给 Space 搜索单独设快捷键，启用两款浏览器后还可给 **Filter by Browser** 设快捷键。

在 **Browsers and Profiles** 中分别选择浏览器和 Profile。选择写入 Raycast LocalStorage，关闭命令后仍有效。没有保存过设置时，保留 Chrome 最近配置和临时的 **Switch Chrome Profile** 菜单。保存配置后，书签、历史和可确定归属的 Chrome 普通标签按选择过滤。无法确认归属的标签以及 ego lite 实时标签保留。

在另一台 Mac 上确认 `ego-browser` 位于 `~/.local/bin/ego-browser` 或 Raycast 可访问的 `PATH`。保持 ego lite 运行，输入 `/s` 列出 Space，再试近期标题和拼音。单个 Space 结果仅提供 **Show ego lite** 和复制名称等操作。按 `⌥S` 进入浏览器网格，手动选择 Space。验证时不要接管用户或其他任务的 Space。

重装时，如果卸载曾选择保留设置，旧的历史上限和无痕偏好会继续生效，不一定是默认值。修改历史上限或无痕偏好后，重新打开命令以确认配置生效；命令内快捷键设置无需重新打开。

首次读取或切换标签页时，macOS 可能询问是否允许 **Raycast 控制 Google Chrome 或 ego lite**。若此前拒绝，可按界面提示到“系统设置 → 隐私与安全性 → 自动化”检查 Raycast 对所选浏览器的授权，然后退出并重新打开命令。

文件读取失败时，先查看列表底部“Source Status”的错误提示，检查浏览器是否已初始化、所选配置是否正确，以及 Raycast 的文件访问权限。不要通过删除或修改浏览器原始数据库来排查。

## 日常调试

### 查看日志与错误

运行 `npm run dev` 的终端会显示构建信息以及扩展的 `console.log`、`console.debug`、`console.error` 输出。需要临时埋点时，优先记录请求序号、数据版本、记录数、错误分类和耗时，避免打印真实标题、完整 URL、搜索词或完整结果对象。

调试时结合三处信息：

1. **开发终端**：检查编译失败、运行日志和堆栈。
2. **Raycast 错误界面**：未捕获异常会展示错误，开发模式包含定位信息。
3. **“Source Status”和操作提示**：单来源加载失败会保留其他可用结果；打开或复制失败会显示提示。此类已处理错误不一定出现在异常界面。

日志与错误界面的说明参见 [Raycast 调试文档](https://developers.raycast.com/basics/debug-an-extension)。提交问题时保留复现步骤和必要错误分类，不附完整浏览历史或未经脱敏的日志。

### 定位代码

| 需要排查的问题                             | 优先查看                                                                                                |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| 列表、来源筛选、快捷键、打开和复制动作     | `src/components/search-browser.tsx`                                                                     |
| 输入更新、取消旧查询、分页与配置切换       | `src/hooks/use-browser-search.ts`                                                                       |
| 数据加载、刷新、来源错误隔离、结果版本校验 | `src/browser/service.ts`                                                                                |
| 拼音匹配、排序与原文命中范围               | `src/search/engine.ts`、`src/search/rows.ts`、`src/search/ranked-results.ts`、`src/search/highlight.ts` |
| `/t`、`/s`、`/b`、`/h` 来源前缀            | `src/search/query.ts`                                                                                   |
| 标签页读取、按真实标签 ID 跳转             | `src/browser/chrome.ts`、`src/browser/chrome-scripts.ts`                                                |
| 浏览器配置、书签与历史读取                 | `src/browser/profiles.ts`、`src/browser/bookmarks.ts`、`src/browser/history.ts`                         |
| SQLite 只读访问与锁冲突快照                | `src/browser/sqlite.ts`                                                                                 |

### 断点调试（可选）

Raycast 官方文档推荐通过 VS Code 扩展 [Raycast（tonka3000.raycast）](https://marketplace.visualstudio.com/items?itemName=tonka3000.raycast) 附加调试器：

1. 用 VS Code 打开本项目，安装上述编辑器扩展。
2. 在终端执行 `npm run dev`。
3. 在 VS Code 命令面板运行 `Raycast: Attach Debugger`。
4. 在源码中设置断点，然后在 Raycast 中打开目标命令并触发相应操作。

该流程引用自 [官方调试指南](https://developers.raycast.com/basics/debug-an-extension)，本项目尚未单独验证当前 Raycast 版本的断点附加流程。不要把只调试构建 CLI 的 Node 进程当作已附加到扩展运行时。

### 检查 React 状态（可选）

需要查看组件树和 props 时，可按照官方当前说明全局安装 React Developer Tools：

```bash
npm install -g react-devtools@6.1.1
react-devtools
```

同时保持 `npm run dev` 运行，并在 Raycast 中打开扩展命令。这里使用全局安装，不修改项目依赖；这只是排查组件状态的可选工具，不是使用扩展的前置条件。连接方式与版本要求以 [官方调试指南](https://developers.raycast.com/basics/debug-an-extension) 为准，本项目尚未实测此流程。

## 检查与验证

| 命令                  | 检查内容                                          |
| --------------------- | ------------------------------------------------- |
| `npm run typecheck`   | TypeScript 类型检查                               |
| `npm test`            | 搜索、数据读取、服务状态和内存回归测试            |
| `npm run lint`        | Raycast 官方 lint、ESLint 与 Prettier 检查        |
| `npm run format`      | 格式化项目文件，会修改文件                        |
| `npm run build`       | Raycast 发行构建，写入本机扩展目录                |
| `npm run check`       | 依次执行构建、类型检查、测试和完整 lint           |
| `npm run test:local`  | 读取两款浏览器的本机文件并输出统计                |
| `npm run test:live`   | 双浏览器实时标签、Space、首次出结果及全部来源耗时 |
| `npm run test:spaces` | 两种搜索模式的 Space ID、近期标题和控制权检查     |

修改代码后，按影响范围运行测试；完成改动后运行 `npm run check`。该命令先构建并生成 `raycast-env.d.ts`，确保全新检出后也能使用生成的偏好类型。仅修改 Markdown 时，可以先做针对性的格式检查：

```bash
npx prettier --check CONTRIBUTING.md
```

`npm run test:local` 遍历两款浏览器的常规 Profile，读取书签及最近 14 天的历史，跨浏览器保留最新 1,000 条历史。可用 `npm run test:local -- 20000` 加大样本。它会测量读取、索引、固定查询和内存，不访问实时标签。

`npm run test:live` 使用真实 BrowserService，开启两款浏览器的全部常规 Profile 并禁用启动预览。它会并行捕获各浏览器的窗口，读取文件、实时标签及 Space，只打印数量和时间。终端可能请求自动化权限。终端授权与 Raycast 分开判断，计时不含 Raycast 界面和用户操作。两项检查都不会记录页面标题、URL 或 Profile 名称。

`npm run test:spaces` 需要正在运行的 ego lite 和可用的 CLI。建议事先准备两个含相同标题的 Space。脚本先按精确编号逐个检查，再用每个 Space 的近期标题检索，最后再次读取清单比较编号和控制状态。输出 sharedTitles 统计可在其他 Space 找到相同标题的「Space 与标题」组合数。纯 `#数字` 保留给精确编号查询。检查期间如果有人新建、关闭或接管了 Space，清单变化会使验证失败。

涉及 OpenSpec 变更时，在已安装 OpenSpec CLI 的环境中额外执行：

```bash
openspec validate restore-raycast-single-list --strict --no-interactive
```

OpenSpec CLI 不属于本项目 npm 依赖；普通本地安装和运行不需要它。

### 在真实界面中验收

自动化检查之后，按本次改动选择以下场景进行人工验证，并在 [验证记录](docs/验证记录.md) 中区分“逻辑测试通过”和“真实界面已验证”：

- 打开统一搜索入口并切换来源，并尝试 `/t`、`/s`、`/b`、`/h` 前缀。
- 双浏览器模式下用 **Filter by Browser** 缩小范围，再输入 `/s #4`（替换为真实编号）。验证 **Refresh Tabs and Spaces** 不会改变已捕获窗口，临时筛选不写入持久设置。
- 搜索已知记录，覆盖中文、全拼、首字母、混合查询、URL 和空查询；例如准备“上下文层级”和“上下文类型”两个页面，输入 `sxw` 后再用 `sxwcj` 缩小范围。
- 连续输入、删除、快速切换查询，确认旧结果不会覆盖新结果；滚动超过一页，检查分页。
- 用上下键选择，Enter 打开，`⌘Enter` 新建标签，`⇧Enter` 在捕获标签打开，`⌘C` 复制原始完整地址，`⌘K` 打开操作菜单。
- 切换 Chrome 配置；修改历史上限和无痕偏好后重新进入命令。
- 关闭或移动标签页后尝试跳转，确认不会误开其他标签；失败时应保留界面并提示重试或重新打开命令。
- 改动权限处理时，单独验证拒绝与恢复；改动界面时，检查明暗主题、长标题和长 URL。

## 常见问题

| 现象                             | 排查方式                                                                                                                |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Raycast 搜不到扩展               | 确认在正确项目目录执行了 `npm run dev`，终端构建成功，并在 Raycast 设置中确认“Blazwitcher”及对应命令已启用。            |
| 保存后仍显示旧界面               | 检查构建错误和 Developer 的自动重载设置；退出命令重新打开。必要时停止当前开发进程，再启动一次。                         |
| Chrome 标签页为空或无法切换      | 确认 Chrome 正在运行，并检查 Raycast 控制 Chrome 的自动化权限；重新打开命令。                                           |
| 书签或历史缺失                   | 检查所选 Chrome 配置、历史上限和“Source Status”。终端诊断与 Raycast 的权限需分别判断。                                  |
| 提示“结果已更新，请重新选择”     | 这是过期结果保护。等待新结果后重新选择；不要绕过请求序号或数据版本校验。                                                |
| 能搜索到拼音结果，但文字没有高亮 | 当前公开 `List.Item` 接口尚未实现所需的彩色命中高亮，这不是安装失败。参见 [高亮能力调查](docs/Raycast列表高亮调查.md)。 |

## 卸载与重新安装

1. 先在开发终端按 `Ctrl+C`，停止 `npm run dev`。
2. 打开 Raycast 设置，找到 **Blazwitcher**。
3. 右键扩展，选择 **Uninstall Extension**。
4. 需要保留配置时选择 **Uninstall but Keep Settings**；需要清除扩展配置和数据时选择 **Uninstall and Delete Settings**。

卸载不会删除项目源码。之后重新安装，回到项目根目录执行 `npm run dev`；如果依赖已删除，则先执行 `npm ci`。不要通过修改 Raycast 私有数据库或应用安装包来注册、重置或移除扩展。

## Store 发布

账号、截图、检查及官方审核 PR 的操作步骤见 [Store 提交指南](docs/store-submission.md)。开发仓库会阻止直接发布。仅生成的生产目录包含官方发布命令。

## 协作约定

- 提交改动前阅读 [AGENTS.md](AGENTS.md) 与 [实施计划](docs/实施计划.md)，说明本次变更和验证范围。
- 保持 Raycast 默认单栏列表，可通过 `⌘D` 主动展开原生详情。正文加载独立于搜索、仅驻留内存；独立 Electron 历史方案位于忽略目录 `.local/rejected-desktop/`，不属于当前运行或构建流程。
- 使用 `text-search-engine` 的匹配结果，不重复实现拼音算法；不以括号、图片标题或右侧详情代替列表行内高亮。
- 依赖变更同步更新 `package-lock.json`。不手工修改生成的 `raycast-env.d.ts`，不纳入 `node_modules/`、`dist/`、真实浏览数据或调试日志。
- 涉及行为变化时同步更新说明和相应 OpenSpec；如尚未实测某个场景，明确记录，不用构建通过代替验收。
