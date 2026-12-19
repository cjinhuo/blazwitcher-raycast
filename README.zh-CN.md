# Blazwitcher for Raycast

[English](README.md) · [Raycast 商店](https://www.raycast.com/julian0197/blazwitcher) · [开发指南](CONTRIBUTING.md)

**记得页面叫「项目周报」，忘了开在哪儿？** 在 Mac 上打开 Raycast 的 **Search Browser**，输入 `xmzb`。一次搜索就能查 Google Chrome 和 ego lite 的标签、书签与历史，也能根据近期页面标题找到 ego lite 的 Space。

支持中文、拼音首字母、全拼、英文和域名混搜。比如 `sxw` 和 `shangxiawen` 都能搜「上下文」，`skills github.com` 可以按域名缩小范围。

![在 Raycast 中用拼音首字母查找中文页面](media/pinyin-search.gif)

## 在另一台 Mac 上用起来

多浏览器功能在本分支，商店版可能不同。安装 Raycast 和 Node.js 22.22.2 或更高版本，进入仓库目录运行以下命令。

```sh
npm ci
npm run dev
```

1. 每款浏览器至少启动一次。打开 Raycast，选 **Development** 下的 **Search Browser**。
2. 按 `⌘K` 选择 **Browsers and Profiles**。默认使用 Chrome 最近的 Profile。要一起搜，可以把 ego lite 设为 **All Profiles**，Chrome 设为 **Selected Profiles**，再勾选工作和个人配置。
3. 选择 **Save Browser Settings** 保存，下次打开会沿用选择。需要读取和切换标签时，按 macOS 提示允许 Raycast 控制对应浏览器。

要搜 Space，请保持 ego lite 运行，并确保 [ego-browser CLI](https://github.com/citrolabs/ego-lite) 在 `~/.local/bin/ego-browser` 或 Raycast 可访问的 `PATH` 中。没有 CLI 时仍能使用其他来源。

## 想找什么就搜什么

| 输入            | 搜索范围                                  |
| --------------- | ----------------------------------------- |
| `xmzb`          | 全部已启用来源，包括 Space                |
| `/s 设计`       | 只搜 ego lite 的 Space 名称和近期标签标题 |
| `/t github.com` | 实时标签和 Space                          |
| `/b docs`       | 已选 Profile 中的书签                     |
| `/h react`      | 最近访问过的页面                          |

切换来源时下拉框会保留关键词。`⌘⇧0` 到 `⌘⇧3` 依次切换全部、标签、书签、历史，可在 **Shortcut Settings** 改键。默认的 **Match Chrome Blaz** 搜标题和域名。要查 URL 路径、参数或片段，在 **Extension Preferences** 里选 **Full URL Search**。

## 按回车会去哪儿

| 选中的结果     | 回车行为                                                                                      |
| -------------- | --------------------------------------------------------------------------------------------- |
| 实时标签       | 按浏览器和标签 ID 切回原标签。同一个网址开了两次，也会保留两条结果。                          |
| 书签或历史     | 用来源浏览器和 Profile 打开原始网址。                                                         |
| ego lite Space | 调到 ego lite 前台。按 `⌥S`，在网格里选 **Open Space**。在 Raycast 里按 `⌘D` 可先看近期标题。 |

**一个 Profile 可以有多个 Space。** 同名 Space 用编号区分。[ego lite 公开接口](https://github.com/citrolabs/ego-lite/blob/main/docs/native-bindings-api.md#task-spaces)允许只读列出 Space 和近期标题。标题不能唯一确定标签，扩展不会接管 Space 或猜测跳转。macOS 自动化能读到真实 ID 的标签可以直接切换，[后台 Space 仍需手动选择](https://github.com/citrolabs/ego-lite/issues/843)。

Profile 选择始终限制书签和历史。保存浏览器设置后，可确认归属的 Chrome 标签也按所选 Profile 筛选。归属未知的 Chrome 标签和 ego lite 可读取的标签会保留。无痕标签默认关闭。

页面结果支持 `⌘C` 复制完整链接。`⌘↵` 在来源浏览器新建标签，`⇧↵` 替换当前标签。这两个动作使用命令打开时捕获的窗口，该窗口可能属于另一个 Profile。要沿用书签或历史所属的 Profile，直接按 `↵`。捕获的目标失效时会停止操作。

## 加载、隐私和排查

- 双浏览器模式下，先到的结果可以先搜，其他来源继续加载。历史默认读取最近 14 天，跨浏览器合计最多保留 1,000 条。
- **Startup Cache** 默认开启，每个 Profile 最多缓存 100 条书签和 100 条历史，五分钟过期，共用 512 KiB 空间。`⌘K` → **Clear Startup Cache** 可清除。标签、Space 标题和网页正文不写入启动缓存。
- 只启用 Chrome 时，安装 [Raycast Browser Extension](https://www.raycast.com/browser-extension) 后可用 `⌘D` 预览网页正文。启用 ego lite 后，预览仅展示基础信息和 Space 近期标题，避免两款浏览器的标签 ID 重复时读取错误页面。
- 标签缺失时检查「系统设置 → 隐私与安全性 → 自动化 → Raycast」下的对应浏览器，再选择 **Recheck … Tab Access**。Space 缺失时先看 **Source Status** 和 CLI 安装位置。搜索与索引都在本机完成。

## 本地验证

`npm run check` 运行构建、类型检查、测试和代码规范检查。`npm run test:local` 测文件读取和索引。`npm run test:live` 还会读取真实标签和 Space，可能触发自动化授权，只输出数量和耗时。这里的耗时不包含 Raycast 窗口渲染。

[多浏览器技术方案](docs/多浏览器技术方案.md) · [验证记录](docs/验证记录.md) · [浏览器扩展](https://github.com/cjinhuo/blazwitcher) · [搜索引擎](https://github.com/cjinhuo/text-search-engine) · [MIT 许可证](LICENSE) · [第三方声明](THIRD_PARTY_NOTICES.md)
