<p align="center">
  <img src="assets/extension-icon.png" width="68" alt="">
</p>
<h1 align="center">Blazwitcher for Raycast</h1>
<p align="center">
  <strong>Remember the page. Forget which window it was in.</strong><br>
  Search across Google Chrome profiles and ego lite Spaces in one Raycast command.
</p>
<p align="center">
  <a href="README.zh-CN.md">简体中文</a>　·　<a href="#enable-both-browsers">Setup</a>　·　<a href="#find-an-ego-lite-space">Spaces</a>　·　<a href="#assign-your-own-shortcuts">Shortcuts</a>　·　<a href="#tune-your-search">Search settings</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="media/multi-browser.png">
    <img src="media/filter-by-browser.gif" width="820" alt="One xmzb query across both browsers, narrowed to Chrome, then ego lite, then back to all six results">
  </picture>
</p>
<p align="center">
  <kbd>xmzb</kbd>　6 results　→　3 in Chrome　→　3 in ego lite　→　6 together
  <br><sub>Step-by-step captures of Raycast with sample data. <a href="media/multi-browser.png">View the combined list</a></sub>
</p>

You opened the weekly report in two accounts. Now you need the design review. Open **Search Browser** and type `xmzb`, the Pinyin initials of 项目周报. The labels on the right tell you which account each page belongs to. Press <kbd>⌘ K</kbd> → **Filter by Browser** → **ego lite** to narrow the list.

| Google Chrome                                                                                                                | ego lite                                                                                                            |
| :--------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------ |
| ![Two Chrome profiles have the same weekly URL open, with one more match in history](media/filter-chrome.png)                | ![A Studio tab and two Spaces with the report in their recent titles](media/filter-ego.png)                         |
| **Work** and **Personal** each have a tab open at `/weekly`. Select either one and press <kbd>↵</kbd> to switch to that tab. | **Studio** has a live tab. **Design Studio** and **Product Launch** both mention the report in their recent titles. |

The browser filter lasts for this command session. Choose **All Selected Browsers** to bring both back without retyping the query.

To search Chrome alongside one ego lite Space, press <kbd>⌘ K</kbd> → **Filter by Space** and choose a Space such as **Space #2 · Design Studio**. The list keeps Chrome matches plus foreground and background tabs and the summary for that Space. The filter hides ego lite bookmarks and history because those belong to a profile. Choose **All Spaces** to reset.

## Enable both browsers

This guide covers the multi-browser development build. The [Raycast Store](https://www.raycast.com/julian0197/blazwitcher) hosts the published version. To run this checkout, install [Raycast for macOS](https://www.raycast.com/) and Node.js 22.22.2 or later, then run these commands in the project directory.

```sh
npm ci
npm run dev
```

1. Launch Chrome and ego lite at least once. Open the **Development** copy of **Search Browser** in Raycast.
2. Press <kbd>⌘ K</kbd> → **Browsers and Profiles**. Initially, only Chrome is enabled. Bookmarks and history come from its most recent profile.
3. Set **Google Chrome** to **All Profiles** and change **ego lite** from **Off** to **Most Recent Profile**. Press <kbd>⌘ ↵</kbd> to save. Your current query now searches both browsers.

![Starting with three Chrome results, enable ego lite in Browsers and Profiles and return to six results for the same query](media/enable-browsers.gif)

Allow Raycast to control each browser when macOS asks for Automation access. This enables listing and switching live tabs. Bookmarks and history load independently. Space search also needs the [ego-browser CLI](#find-an-ego-lite-space).

### Pick the profiles you want

Each browser has its own setting. Choose **Selected Profiles**, then add names one at a time in **Profiles**. Keep at least one browser enabled and select at least one profile for each enabled browser.

![Search for /t launch, pick Work and Personal, then save. Launch experiments from Lab disappears and five results remain](media/select-profiles.gif)

| Search every Chrome profile                                                             | Keep Work and Personal                                                                          |
| :-------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------- |
| ![All Chrome profiles and the most recent ego lite profile](media/browser-settings.png) | ![Two Chrome profiles selected by name, with ego lite unchanged](media/selected-profiles.png)   |
| **All Profiles** includes `Launch experiments` from Lab.                                | **Selected Profiles** leaves Lab out. The same `/t launch` query goes from six results to five. |

**Most Recent Profile** follows the last profile used. **Off** disables the browser. Saved choices filter bookmarks, history, and Chrome tabs with known profiles. Chrome tabs with unknown profiles stay visible. Enabling ego lite includes all accessible ego lite tabs and Spaces.

## Find an ego lite Space

Keep ego lite running and install [ego-browser](https://github.com/citrolabs/ego-lite) at `~/.local/bin/ego-browser` or on Raycast’s `PATH`. You can skip this for tabs, bookmarks, and history.

**Remember the report but forgot the Space name?** Type `/s xmzb`. Search matches foreground and background tabs, Space names, and recent titles. Each linked tab shows its Space number on the right. Look for **Background** on tabs from a saved session.

![Four Spaces narrow to two recent-title matches. Compare their details and enter /s #4 to isolate Design Studio](media/find-spaces.gif)

| #4　Design Studio                                                                                         | #9　Product Launch                                                                                 |
| :-------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------- |
| ![User-controlled, pinned Design Studio with Design Review in its recent titles](media/space-preview.png) | ![Agent-controlled Product Launch with Release notes in its recent titles](media/space-launch.png) |
| **Design Review** and **Mobile layouts** point to the design work.                                        | **Release notes** and **Rollout plan** point to the launch announcement.                           |

- **Browse the tabs.** Use `/s` or choose **ego lite Spaces** at the top right to see tabs and Space summaries. Type `/s #4` or press <kbd>↵</kbd> on a summary with a tab count to see one Space. Run **Refresh Tabs and Spaces** from <kbd>⌘ K</kbd> after opening or closing tabs.
- **Return to a page.** Press <kbd>↵</kbd> on a tab to switch to it. For a background tab, Raycast uses the native ego lite Space picker, waits for the original window and activates the saved tab by ID. <kbd>⌘ C</kbd> copies the URL on a tab or the name on a named Space summary.

Switching Spaces needs **System Settings → Privacy & Security → Accessibility → Raycast**. If multiple cards share the same Space and profile names, choose the Space manually with <kbd>⌥ S</kbd> and run **Refresh Tabs and Spaces**. A missing tab never triggers a fresh navigation.

Blazwitcher reads the current local session and the [Space list](https://github.com/citrolabs/ego-lite/issues/843) without taking control. Background snapshots may lag. Tabs from indistinguishable Spaces remain searchable in `/s` but stay out of numbered filters. If session data is unavailable, live tabs and Space summaries still work. Site icons come from the matching browser profile’s cache. Missing icons use a generic fallback.

## Search tabs, bookmarks, and history

Leave a space after a prefix. The source menu at the top right also lets you switch sources while keeping your keywords. With a Chinese input method, `、s` and `／s` work too.

| What you remember                | Type        | What the demo finds                                      |
| :------------------------------- | :---------- | :------------------------------------------------------- |
| A launch checklist you left open | `/t launch` | Live tabs and related Spaces                             |
| Brand assets you saved           | `/b launch` | Two Chrome bookmarks and one ego lite bookmark           |
| A launch retrospective           | `/h launch` | One history entry from each browser                      |
| A workspace for the launch       | `/s launch` | Product Launch by name and Engineering by a recent title |

![Switch among tabs, bookmarks, history, and Spaces for launch, check the bookmark action and refresh the Space list](media/switch-sources.gif)

### One bookmark list, two destinations

| Select Launch calendar                                                                      | Select Launch kit                                                                     |
| :------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------ |
| ![Launch calendar is selected with Open in Chrome at the bottom](media/chrome-bookmark.png) | ![Launch kit is selected with Open in ego lite at the bottom](media/ego-bookmark.png) |
| <kbd>↵</kbd> opens in **Chrome · Work**                                                     | <kbd>↵</kbd> opens in **ego lite · Studio**                                           |

When accounts matter, use plain <kbd>↵</kbd> for bookmarks and history. It opens the page in the original browser and profile.

| Page action     | Default        | Destination                                                                      |
| :-------------- | :------------- | :------------------------------------------------------------------------------- |
| Switch to a tab | <kbd>↵</kbd>   | The original tab, located by browser and tab ID even after a reorder             |
| Open a new tab  | <kbd>⌘ ↵</kbd> | The source browser window captured at launch. If there was no window, create one |
| Replace a page  | <kbd>⇧ ↵</kbd> | The tab captured at launch, which may belong to another profile                  |
| Copy URL        | <kbd>⌘ C</kbd> | The full address goes to the clipboard                                           |

If a captured target closes, the action stops. Reopen **Search Browser** to capture a new window and tab.

## Assign your own shortcuts

Press <kbd>⌘ K</kbd> → **Shortcut Settings**. With ego lite enabled, **Search ego lite Spaces** is prefilled with `cmd+opt+s`. You can keep it or change it, then press <kbd>⌘ ↵</kbd> to **Save Shortcuts**.

| Field                      | Enter       | Try it                                                             |
| :------------------------- | :---------- | :----------------------------------------------------------------- |
| **Search ego lite Spaces** | `cmd+opt+s` | <kbd>⌘ ⌥ S</kbd> keeps `xmzb` and searches Spaces and their tabs   |
| **Filter by Browser**      | optional    | <kbd>⌘ K</kbd> → **Filter by Browser** narrows the current session |
| **Filter by Space**        | action only | <kbd>⌘ K</kbd> → **Filter by Space** keeps Chrome plus one Space   |

![Assign shortcuts to Space search and the browser filter. Use them to narrow six results to two Spaces and bring up the browser menu](media/configure-shortcuts.gif)

<kbd>⌘ ⇧ 0</kbd> through <kbd>⌘ ⇧ 3</kbd> select all sources, tabs, bookmarks, and history. If macOS uses <kbd>⌘ ⇧ 3</kbd> for screenshots, type `/h` or rebind **Search History**. Clear a field to disable its extra shortcut. The action stays in the menu. This shortcut only changes Blazwitcher’s search scope. ego lite’s own Space picker remains <kbd>⌥ S</kbd>. [View the shortcut form](media/shortcut-settings.png)

## Tune your search

**Only remember the word `weekly` in the URL?** Open <kbd>⌘ K</kbd> → **Extension Preferences** and change **Search Mode**. [View the preferences window](media/extension-preferences.png)

| Match Chrome Blaz · Default                                                                              | Full URL Search                                                                |
| :------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------- |
| ![No results when weekly appears only in a URL path](media/title-domain.png)                             | ![Full URL Search finds the weekly path in two profiles](media/full-url.png)   |
| Searches titles and domains. In the example, `weekly` only appears in the path, so there are no matches. | Also searches paths, query strings, and fragments. Both `/weekly` tabs appear. |

Press <kbd>⌘ D</kbd> to see which part of the URL matched and check the profile and tab group.

![Move between Work and Personal. The detail panel highlights weekly in the path for both profiles](media/profile-preview.gif)

| Extension Preferences                                  | Default | When to change it                                                                                          |
| :----------------------------------------------------- | :------ | :--------------------------------------------------------------------------------------------------------- |
| **Strict Search**                                      | Off     | Require consecutive English characters. `rct` stops matching React. Pinyin and Chinese initials still work |
| **History Date Range (Days)**                          | 14 days | Increase for older pages. Enter `0` to remove the date cutoff                                              |
| **History Reading Limit**                              | 1,000   | Read more recent records across all profiles, up to 100,000                                                |
| **History Result Count** and **Bookmark Result Count** | 10 each | Show 1–20 results per source                                                                               |
| **Top Suggestions**                                    | 2       | Promote 1–10 matches. Promoted results still count toward their source limits                              |

<details>
<summary><strong>More searches</strong>　Pinyin, English, and domains</summary>

These earlier Chrome-only recordings show how `sxw` and `shangxiawen` both find 上下文. Add a domain or another word, separated by a space, to narrow the list.

| Pinyin and initials                                                                                       | English and a domain                                                     |
| :-------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------- |
| ![Use sxw and shangxiawen to find Chinese titles, then refine with another word](media/pinyin-search.gif) | ![Start with skills github.com and add openai](media/english-search.gif) |

[Combine Pinyin and a domain](media/domain-search.gif) · [Preview Chrome page content](media/page-preview.gif)

</details>

## Local data and troubleshooting

Search runs locally. **Incognito Tabs** is off by default. If enabled, incognito tabs stay in memory. **Startup Cache** is on by default and can reuse up to 100 bookmarks and 100 history entries per profile for five minutes across a shared 512 KiB budget. It excludes tabs, Spaces, and page text. Run **Clear Startup Cache** or turn it off in preferences.

| Symptom                      | First check                                                                                                                                                                                                 |
| :--------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Only Chrome appears          | Open the development build and enable ego lite in **Browsers and Profiles**. **Filter by Browser** appears when both are enabled                                                                            |
| No Spaces                    | Start ego lite, check the CLI path, then run **Refresh Tabs and Spaces**. Try the Space name if an older title has dropped off the recent list                                                              |
| No live tabs                 | Check **System Settings → Privacy & Security → Automation → Raycast** and recheck tab access in the action panel                                                                                            |
| Missing bookmarks or history | Check **Source Status**, your profiles, and the reading limit. Temporary filters search within the records already loaded                                                                                   |
| No page text in the preview  | With ego lite enabled, previews show metadata because tab IDs can overlap. Chrome-only mode can preview supported live tabs with the [Raycast Browser Extension](https://www.raycast.com/browser-extension) |

## Development and verification

`npm run check` builds, type-checks, tests, and lints the extension. Run `npm run test:local` for local files and indexing, `npm run test:live` for running browsers, and `npm run test:spaces` for real tabs, icons, combined filters in both search modes, and Space ownership. Local checks may trigger macOS Automation prompts.

[Contributing](CONTRIBUTING.md) · [Verification notes](docs/验证记录.md) · [Demo guide](docs/media-guide.md) · [Changelog](CHANGELOG.md) · [Browser edition](https://github.com/cjinhuo/blazwitcher) · [Search engine](https://github.com/cjinhuo/text-search-engine) · [MIT](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)
