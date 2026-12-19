# Blazwitcher for Raycast

[简体中文](README.zh-CN.md) · [Raycast Store](https://www.raycast.com/julian0197/blazwitcher) · [Development guide](CONTRIBUTING.md)

**Find a page even when you forget where you left it.** Run **Search Browser** on macOS and type a title, a domain, or Pinyin initials. One list brings together open tabs, bookmarks, and history from Google Chrome and ego lite. You can also look up an ego lite Space by a recent page title.

Try `xmzb` for “项目周报”, `shangxiawen` for “上下文”, or `skills github.com` to narrow a title by domain.

![Finding Chinese pages with Pinyin initials in Raycast](media/pinyin-search.gif)

## Set up the development build

The multi-browser features described here are in this checkout. The [Store release](https://www.raycast.com/julian0197/blazwitcher) may differ. With Raycast installed and Node.js 22.22.2 or later, run these commands in the repository.

```sh
npm ci
npm run dev
```

1. Launch each browser you want to search at least once. Open the **Development** copy of **Search Browser** in Raycast.
2. Press `⌘K` and choose **Browsers and Profiles**. Chrome's most recent profile is the default. For a combined search, choose **All Profiles** for ego lite and **Selected Profiles** for Chrome, then select your work and personal profiles.
3. Choose **Save Browser Settings**. Raycast remembers the selection. When macOS requests Automation access for a browser, allow it if you want to list and switch tabs.

For Space search, keep ego lite running and make its [ego-browser CLI](https://github.com/citrolabs/ego-lite) available at `~/.local/bin/ego-browser` or on Raycast's `PATH`. Other sources work independently.

## Search by what you remember

| Type            | Search                                          |
| --------------- | ----------------------------------------------- |
| `xmzb`          | All enabled sources, including Spaces           |
| `/s design`     | Only ego lite Space names and recent tab titles |
| `/t github.com` | Live tabs and Space results                     |
| `/b docs`       | Bookmarks from selected profiles                |
| `/h react`      | Recently visited pages                          |

Use the dropdown to switch sources without retyping. `⌘⇧0` through `⌘⇧3` select all sources, tabs, bookmarks, and history. Change bindings in **Shortcut Settings**. The default **Match Chrome Blaz** mode searches titles and domains. Choose **Full URL Search** in **Extension Preferences** for paths, parameters, and fragments.

## Where Enter takes you

| Selected result     | What happens                                                                                               |
| ------------------- | ---------------------------------------------------------------------------------------------------------- |
| Live tab            | Focuses the tab by ID in its own browser. Two tabs with the same URL stay separate.                        |
| Bookmark or history | Opens the original URL with its source browser and profile.                                                |
| ego lite Space      | Shows ego lite. Press `⌥S` and choose **Open Space** in the grid. `⌘D` in Raycast shows the recent titles. |

**Spaces and profiles are independent.** Several Spaces can share one profile. Space results carry a numeric ID so duplicate names remain distinct. [ego lite's public API](https://github.com/citrolabs/ego-lite/blob/main/docs/native-bindings-api.md#task-spaces) provides recent titles without taking control. A recent title cannot identify an individual tab. Only tabs exposed by macOS Automation support direct focus. [Opening a background Space](https://github.com/citrolabs/ego-lite/issues/843) still requires the grid.

Profile selection applies to bookmarks and history. With saved browser settings, Chrome also filters tabs whose profile can be identified. Unidentified Chrome tabs and accessible ego lite tabs remain visible. Incognito tabs are off by default.

For page results, `⌘C` copies the full URL. `⌘↵` opens a new tab and `⇧↵` replaces the current tab in the source browser's window captured when the command opened. That window may use a different profile. Use `↵` on a bookmark or history result to keep its original profile. If a captured target disappears, the action stops.

## Loading, privacy, and troubleshooting

- In combined searches, the first available results appear while other sources load. History defaults to the last 14 days, with a combined limit of 1,000 rows. A slow or unavailable source has its own status.
- The optional **Startup Cache** holds up to 100 bookmarks and 100 history rows per profile for five minutes, subject to a shared 512 KiB budget. Use **Clear Startup Cache** to remove it. Tabs, Space titles, and page content stay out of this cache.
- In Chrome-only searches, the optional [Raycast Browser Extension](https://www.raycast.com/browser-extension) adds page text to `⌘D`. With ego lite enabled, preview shows metadata to avoid mixing tab IDs between browsers.
- Missing tabs? Check **System Settings → Privacy & Security → Automation → Raycast** for that browser, then choose **Recheck … Tab Access**. Missing Spaces? Check the CLI and **Source Status**. Search and indexing run locally.

## Verify locally

`npm run check` runs the build, type checks, tests, and lint. `npm run test:local` measures profile files and indexing. `npm run test:live` also reads live tabs and Spaces, may request Automation access, and prints counts and timings only. It does not measure the Raycast window opening.

[Engineering notes](docs/多浏览器技术方案.md) · [Verification](docs/验证记录.md) · [Browser edition](https://github.com/cjinhuo/blazwitcher) · [Search engine](https://github.com/cjinhuo/text-search-engine) · [MIT](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)
