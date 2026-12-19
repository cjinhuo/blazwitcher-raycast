# README and Store media

## Current multi-browser set

The README media was recorded on 2026-12-19 from the development extension at bd96bf9 plus the current working-tree UI fix. The Raycast window was captured without another app behind it. The search service and list components are the real extension code. The fixture data is synthetic and public-looking so no private browser titles, URLs, profile names, Space names, or clipboard content enter the repository.

The fixture contains three Chrome profiles named Work, Personal, and Lab, one ego lite profile named Studio, two Chrome tabs at the same /weekly URL, a Studio tab, four Spaces, bookmarks, and history. The examples keep that same data set throughout the English and Simplified Chinese README.

| Asset                           | What it demonstrates                                                                                                                   |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `media/filter-by-browser.gif`   | One `xmzb` query shown together, then Google Chrome, ego lite, and all selected browsers                                               |
| `media/enable-browsers.gif`     | Open **Browsers and Profiles**, enable ego lite, and save without losing the query                                                     |
| `media/select-profiles.gif`     | Change Chrome to **Selected Profiles**, add Work and Personal, and remove Lab                                                          |
| `media/find-spaces.gif`         | `/s`, recent-title matching, `⌘D`, `/s #4`, and Space detail                                                                           |
| `media/switch-sources.gif`      | `/t`, `/b`, `/h`, `/s`, browser-specific bookmark actions, and refresh                                                                 |
| `media/configure-shortcuts.gif` | Add `cmd+opt+s` and `cmd+opt+f`, then use the two shortcuts                                                                            |
| `media/profile-preview.gif`     | Full URL mode, two same-URL profiles, `⌘D`, and path matching                                                                          |
| `media/*.png`                   | Key states for combined results, browser filters, profile settings, Space details, shortcuts, preferences, and source-specific actions |

The GIFs are step-by-step native-window captures. Each transition has a reading pause. They are not interface mockups or rewritten frames. A small amount of motion reduction is honored in the README hero with a static PNG fallback.

## Verification

- Every GIF was encoded from the captured Raycast frames with a loop count of zero and its frame count and per-frame delay were checked with sharp.
- `work/preview.mjs` rendered `README.md`, `README.zh-CN.md`, and `store/README.md` with GitHub Markdown CSS in headless Chrome at 1050px and 390px widths. It checked every image decode, local anchor, horizontal overflow, and table overflow.
- Store README references only `media/*.gif` and `media/*.png`, which matches `scripts/prepare-production.mjs`.
- The README examples are deliberately separate from [真机验证记录](验证记录.md). Real Chrome and ego lite access, profile attribution, Space IDs, refresh, navigation, and failure handling were checked without fixture data.
- Older `pinyin-search.gif`, `domain-search.gif`, `english-search.gif`, `source-filters.gif`, and `page-preview.gif` remain as a collapsed historical Chrome-only appendix. They are labeled as older recordings in both README files.

The screenshots are documentation assets. They do not claim that the upstream ego lite API can directly activate an arbitrary background Space. The README calls out the required `⌥S` selection in ego lite.
