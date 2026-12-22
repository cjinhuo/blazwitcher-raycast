<p align="center">
  <img src="assets/extension-icon.png" width="68" alt="">
</p>
<h1 align="center">Blazwitcher for Raycast</h1>
<p align="center">
  <strong>记得页面叫什么，就能找到它在哪。</strong><br>
  一个搜索框，同时查 Chrome 的多个 Profile 和 ego lite 的多个 Space。
</p>
<p align="center">
  <a href="README.md">English</a>　·　<a href="#启用双浏览器">安装与配置</a>　·　<a href="#找回-ego-lite-里的-space">Spaces</a>　·　<a href="#自定义快捷键">快捷键</a>　·　<a href="#调整搜索范围">搜索设置</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="media/multi-browser.png">
    <img src="media/filter-by-browser.gif" width="820" alt="搜索 xmzb，先显示双浏览器的 6 条结果，再只看 Chrome、只看 ego lite，最后恢复全部">
  </picture>
</p>
<p align="center">
  <kbd>xmzb</kbd>　全部 6 条　→　Chrome 3 条　→　ego lite 3 条　→　全部 6 条
  <br><sub>Raycast 原生界面分步演示，使用示例数据。<a href="media/multi-browser.png">查看合并列表原图</a></sub>
</p>

上周在两个账号里都打开过「项目周报」，今天想接着改设计稿。在 **Search Browser** 输入 `xmzb`，看每行右侧的来源，就能分清同一网址下的工作账号和个人账号。要找设计稿，按 <kbd>⌘ K</kbd> → **Filter by Browser** → **ego lite**。

| 只看 Google Chrome                                                                            | 只看 ego lite                                                                           |
| :-------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------- |
| ![Work 与 Personal 各有一个 /weekly 标签，另有一条 Work 历史](media/filter-chrome.png)        | ![Studio 的实时标签及两个包含周报近期标题的 Space](media/filter-ego.png)                |
| 两个 `/weekly` 标签分别属于 **Work** 和 **Personal**。选中一行按 <kbd>↵</kbd>，切回对应标签。 | **Studio** 有一个实时标签。**Design Studio** 和 **Product Launch** 都有周报的近期记录。 |

这个筛选只在本次命令中生效。选 **All Selected Browsers** 即可恢复合并列表，搜索词会保留。

要同时查 Chrome 和一个 ego lite Space，按 <kbd>⌘ K</kbd> → **Filter by Space**，选择例如 **Space #2 · Design Studio**。列表保留 Chrome 的匹配结果，以及所选 Space 的前后台标签和摘要。书签和历史按 Profile 归属，选中 Space 时会隐藏 ego lite 的这两类结果。选择 **All Spaces** 清除限制。

## 启用双浏览器

本文演示多浏览器开发版。[Raycast 商店](https://www.raycast.com/julian0197/blazwitcher)提供已发布版本。要运行当前代码，请在 Mac 上安装 [Raycast](https://www.raycast.com/) 和 Node.js 22.22.2 或更高版本，在项目目录执行以下命令。

```sh
npm ci
npm run dev
```

1. 各启动一次 Chrome 和 ego lite。在 Raycast 的 **Development** 分组打开 **Search Browser**。
2. 按 <kbd>⌘ K</kbd> → **Browsers and Profiles**。初次使用只启用 Chrome，书签和历史取自最近使用的 Profile。
3. 将 **Google Chrome** 设为 **All Profiles**，将 **ego lite** 从 **Off** 改为 **Most Recent Profile**。按 <kbd>⌘ ↵</kbd> 保存。刚才的查询会直接显示两款浏览器的结果。

![从只搜 Chrome 开始，打开浏览器设置，启用 ego lite，保存后同一查询从 3 条变成 6 条](media/enable-browsers.gif)

需要读取和切换实时标签时，按 macOS 提示允许 Raycast 控制相应浏览器。书签和历史可以单独加载。要搜索 Space，还需要下文的 ego-browser 命令行工具。

### 只保留常用的 Profile

在 **Browsers and Profiles** 里，两款浏览器可以各选一种规则。选择 **Selected Profiles** 后，在 **Profiles** 框里按名称逐个添加。至少保留一款浏览器，每款启用的浏览器至少选一个 Profile。

![输入 /t launch，从 Chrome 三个 Profile 中选 Work 和 Personal，保存后 Lab 的 Launch experiments 消失，另五条结果保留](media/select-profiles.gif)

| 搜索所有 Chrome 账号                                                                   | 只选 Work 和 Personal                                                                          |
| :------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------- |
| ![Chrome 选 All Profiles，ego lite 选 Most Recent Profile](media/browser-settings.png) | ![Selected Profiles 已添加 Work 和 Personal，ego lite 保持原设置](media/selected-profiles.png) |
| **All Profiles** 会搜到 Lab 的 `Launch experiments`。                                  | **Selected Profiles** 排除了 Lab，`/t launch` 从 6 条变成 5 条。                               |

**Most Recent Profile** 跟随最近使用的 Profile。**Off** 关闭整款浏览器。保存的选择会影响书签、历史和能识别归属的 Chrome 标签。归属未知的 Chrome 标签仍然可见。启用 ego lite 后，所有可访问的 ego lite 标签和 Space 都会参与搜索。

## 找回 ego lite 里的 Space

保持 ego lite 运行，将 [ego-browser](https://github.com/citrolabs/ego-lite) 安装在 `~/.local/bin/ego-browser`，或确保 Raycast 的 `PATH` 能找到它。只搜标签、书签和历史时可以跳过这一步。

**只记得周报标题？** 输入 `/s xmzb`。Raycast 会搜索前台和后台的标签，也会匹配 Space 名称和近期标题。每个已关联的标签右侧都有 Space 编号，后台标签标为 **Background**。

![从 /s 的四个 Space 中用 xmzb 找到两个，对比近期标题，再用 /s #4 精确定位](media/find-spaces.gif)

| #4　Design Studio                                                                        | #9　Product Launch                                                                    |
| :--------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------ |
| ![用户控制且已固定的 Design Studio，近期标题包含 Design Review](media/space-preview.png) | ![由 Agent 控制的 Product Launch，近期标题包含 Release notes](media/space-launch.png) |
| 看到 **Design Review** 和 **Mobile layouts**，就是要找的设计稿。                         | 这里有 **Release notes** 和 **Rollout plan**，适合接着写发布说明。                    |

- **查看标签**。输入 `/s` 或在右上角选 **ego lite Spaces**，可以同时看到标签和 Space 摘要。输入 `/s #4` 精确查看该空间，或在带标签数的摘要行按 <kbd>↵</kbd>。新开或关闭标签后可在 <kbd>⌘ K</kbd> 里执行 **Refresh Tabs and Spaces**。
- **返回页面**。选中标签按 <kbd>↵</kbd>。如果标签在后台，Raycast 会通过 ego lite 原生空间面板切到对应的 Space，再按标签 ID 激活原标签。<kbd>⌘ C</kbd> 复制标签网址，在有名称的摘要上复制空间名。

跨空间跳转需要在 **系统设置 → 隐私与安全性 → 辅助功能** 中允许 Raycast。若多个卡片的 Space 名称和 Profile 名称都相同，请在 ego lite 按 <kbd>⌥ S</kbd> 手动选中目标，再执行 **Refresh Tabs and Spaces**。找不到原标签时不会新开页面。

扩展只读本次启动后的本地会话文件，用 [ego-browser](https://github.com/citrolabs/ego-lite/issues/843) 的清单关联 Space，不接管空间。后台快照可能稍有延迟。遇到同名、同标题且无法区分的空间，标签仍可在 `/s` 中搜索，指定编号时只显示能确认归属的记录。会话不可读时保留实时标签和 Space 摘要。网站图标来自对应浏览器和 Profile 的本地缓存，没有缓存时显示默认图标。

## 用同一个词查标签、书签和历史

在前缀后留一个空格。也可以用右上角的来源菜单切换，保留已经输入的关键词。中文输入法下，`、s` 和 `／s` 也能用。

| 想找什么             | 输入        | 示例中会看到                                      |
| :------------------- | :---------- | :------------------------------------------------ |
| 还开着的发布清单     | `/t launch` | 实时标签和相关 Space                              |
| 收藏的品牌素材       | `/b launch` | Chrome 两条书签和 ego lite 一条书签               |
| 之前看过的发布回顾   | `/h launch` | 两款浏览器各一条历史                              |
| 有发布任务的工作空间 | `/s launch` | 名称命中 Product Launch，近期标题命中 Engineering |

![用 launch 搜索标签、书签、历史和 Space，查看书签来源对应的打开动作并刷新 Space](media/switch-sources.gif)

### 同一份书签列表，两个打开目标

| 选中 Launch calendar                                                        | 选中 Launch kit                                                                  |
| :-------------------------------------------------------------------------- | :------------------------------------------------------------------------------- |
| ![选中 Work 的日历书签，底部显示 Open in Chrome](media/chrome-bookmark.png) | ![选中 Studio 的品牌素材书签，底部显示 Open in ego lite](media/ego-bookmark.png) |
| <kbd>↵</kbd> 在 **Chrome · Work** 打开                                      | <kbd>↵</kbd> 在 **ego lite · Studio** 打开                                       |

涉及不同登录账号时，打开书签或历史记录优先用 <kbd>↵</kbd>。它会使用记录所属的浏览器和 Profile。

| 页面操作     | 默认按键       | 打开位置                                                   |
| :----------- | :------------- | :--------------------------------------------------------- |
| 切回实时标签 | <kbd>↵</kbd>   | 在来源浏览器按标签 ID 定位，拖动过标签也能找到             |
| 新建标签     | <kbd>⌘ ↵</kbd> | 在启动命令时记下的来源浏览器窗口中打开。当时没有窗口则新建 |
| 替换页面     | <kbd>⇧ ↵</kbd> | 替换启动命令时记下的标签，可能属于另一个 Profile           |
| 复制网址     | <kbd>⌘ C</kbd> | 复制完整 URL                                               |

如果记下的目标已关闭，操作会停止。重新打开 **Search Browser** 即可获取新的窗口和标签。

## 自定义快捷键

按 <kbd>⌘ K</kbd> → **Shortcut Settings**。启用 ego lite 后，**Search ego lite Spaces** 默认填入 `cmd+opt+s`。可以直接使用，也可以修改后按 <kbd>⌘ ↵</kbd> 选择 **Save Shortcuts**。

| 字段                       | 示例输入    | 效果                                                          |
| :------------------------- | :---------- | :------------------------------------------------------------ |
| **Search ego lite Spaces** | `cmd+opt+s` | <kbd>⌘ ⌥ S</kbd> 保留 `xmzb`，搜索 Space 及其标签             |
| **Filter by Browser**      | 可选动作    | <kbd>⌘ K</kbd> → **Filter by Browser** 临时缩小范围           |
| **Filter by Space**        | 仅动作菜单  | <kbd>⌘ K</kbd> → **Filter by Space** 保留 Chrome 和一个 Space |

![给 Space 搜索和浏览器菜单设快捷键，再用新按键从六条结果切到两个 Space 并展开浏览器菜单](media/configure-shortcuts.gif)

默认 <kbd>⌘ ⇧ 0</kbd> 到 <kbd>⌘ ⇧ 3</kbd> 依次选择全部、标签、书签、历史。如果 macOS 把 <kbd>⌘ ⇧ 3</kbd> 用于截图，输入 `/h` 或为 **Search History** 换一个组合。清空字段可以停用附加快捷键，菜单动作仍会保留。这个快捷键只切换 Blazwitcher 的搜索范围，ego lite 自己的 Space 选择器仍使用 <kbd>⌥ S</kbd>。[查看快捷键表单原图](media/shortcut-settings.png)

## 调整搜索范围

**只记得网址里的 `weekly`？** 按 <kbd>⌘ K</kbd> → **Extension Preferences**，在 **Search Mode** 中更改匹配范围。[查看偏好设置原图](media/extension-preferences.png)

| Match Chrome Blaz · 默认                                           | Full URL Search                                                    |
| :----------------------------------------------------------------- | :----------------------------------------------------------------- |
| ![默认模式没有找到只出现在路径中的 weekly](media/title-domain.png) | ![完整网址模式找到来自两个 Profile 的 /weekly](media/full-url.png) |
| 搜标题和域名。示例里的 `weekly` 只出现在路径里，得到 0 条。        | 也搜路径、查询参数和片段，找回两个账号下的 `/weekly`。             |

用 <kbd>⌘ D</kbd> 展开详情，就能核对网址里命中的部分，以及这个标签属于哪个 Profile 和标签组。

![在 Work 与 Personal 之间移动选择，两个详情里都高亮了网址路径 weekly](media/profile-preview.gif)

| 在 Extension Preferences 里调整                       | 默认值   | 什么时候改                                                                 |
| :---------------------------------------------------- | :------- | :------------------------------------------------------------------------- |
| **Strict Search**                                     | 关闭     | 希望英文字母连续匹配时打开。`rct` 将不再匹配 React，中文拼音和首字母仍可用 |
| **History Date Range (Days)**                         | 14 天    | 找更早的页面时增大，`0` 取消日期限制                                       |
| **History Reading Limit**                             | 1,000 条 | 所有 Profile 合计，最近访问的优先，最多 100,000 条                         |
| **History Result Count** 和 **Bookmark Result Count** | 各 10 条 | 分别设置每次搜索的展示上限，范围 1–20                                      |
| **Top Suggestions**                                   | 2 条     | 把最相关的结果移到顶部，范围 1–10，仍占用原来源的名额                      |

<details>
<summary><strong>更多搜法</strong>　拼音、英文与域名组合</summary>

下面是早期 Chrome 单浏览器实录。输入 `sxw` 或 `shangxiawen` 都能找到「上下文」。按空格加上域名或另一个关键词，可以继续缩小范围。

| 拼音与首字母                                                                 | 英文与域名                                                          |
| :--------------------------------------------------------------------------- | :------------------------------------------------------------------ |
| ![用 sxw 和 shangxiawen 搜索上下文，再加词缩小范围](media/pinyin-search.gif) | ![从 skills github.com 开始，加上 openai](media/english-search.gif) |

[中文拼音和域名混搜](media/domain-search.gif) · [Chrome 正文预览](media/page-preview.gif)

</details>

## 本地数据与排查

搜索在本机运行。**Incognito Tabs** 默认关闭。开启后，无痕标签只在内存中处理。**Startup Cache** 默认开启，最多复用 5 分钟内的书签和历史，每个 Profile 各 100 条，共享 512 KiB。缓存不含标签、Space 或页面正文。可以执行 **Clear Startup Cache**，也可以在偏好设置中关闭。

| 现象           | 先检查这里                                                                                                                                                                           |
| :------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 只有 Chrome    | 确认打开开发版，在 **Browsers and Profiles** 启用 ego lite。两款浏览器都启用后才有 **Filter by Browser**                                                                             |
| 没有 Space     | 启动 ego lite，检查 CLI 路径，再执行 **Refresh Tabs and Spaces**。较早的标题可能已移出近期列表，试试 Space 名称                                                                      |
| 没有实时标签   | 在 macOS「系统设置 → 隐私与安全性 → 自动化 → Raycast」检查权限，再从动作面板重新检查标签访问                                                                                         |
| 历史或书签太少 | 查看底部 **Source Status**、Profile 和读取上限。临时筛选只在已读入的记录里查找                                                                                                       |
| 详情没有正文   | 启用 ego lite 后只显示元数据，避免不同浏览器的标签 ID 冲突。仅启用 Chrome 并连接 [Raycast Browser Extension](https://www.raycast.com/browser-extension) 时，可预览支持的实时标签正文 |

## 开发与验证

`npm run check` 执行构建、类型检查、测试和代码检查。`npm run test:local` 检查本地文件和索引，`npm run test:live` 检查运行中的浏览器，`npm run test:spaces` 核对真实标签、图标、两种搜索模式下的组合筛选和 Space 控制状态。真机检查可能触发 macOS 自动化授权。

[开发指南](CONTRIBUTING.md) · [验证记录](docs/验证记录.md) · [演示素材](docs/media-guide.md) · [更新日志](CHANGELOG.md) · [浏览器版](https://github.com/cjinhuo/blazwitcher) · [搜索引擎](https://github.com/cjinhuo/text-search-engine) · [MIT](LICENSE) · [第三方声明](THIRD_PARTY_NOTICES.md)
