# Changelog

## [Multi-Browser Search] - {PR_MERGE_DATE}

- Search Google Chrome and ego lite together. Save a separate profile selection for each browser.
- Use `/s` to find ego lite Spaces by name or recent tab title with the optional ego-browser CLI. Open a Space from the browser's grid with `⌥S`.
- Keep same-URL tabs separate and show known profile names on results.
- Show early results while other sources load, reuse unchanged index rows, and retry failed sources independently.

## [Initial Version] - {PR_MERGE_DATE}

- Search Chrome tabs, bookmarks, and history with Chinese, Pinyin, initials, and English.
- Combine domains and space-separated words, with optional full-URL and strict search modes.
- Filter results by source or Chrome profile and customize result counts and shortcuts.
- Reuse an unavailable preview shortcut without hidden conflicts blocking settings saves.
- Focus existing tabs or open pages in a new tab or the captured current tab.
- Preview page content with the official Raycast Browser Extension, including matched title/URL highlights and source badges.
- Keep previous results visible while debounced searches load.
