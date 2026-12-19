# Changelog

## [Multi-Browser Search] - {PR_MERGE_DATE}

- Search Google Chrome and ego lite together. Save a separate profile selection for each browser.
- Use `/s` to search Space names and recent titles with the optional ego-browser CLI. Use `/s #4` for an exact ID, preview recent titles with `⌘D`, and choose the Space in ego lite with `⌥S`.
- Filter by browser for the current session, refresh live tabs and Spaces, and keep your query when changing settings. Assign shortcuts to Space search and browser filtering.
- Keep same-URL tabs separate and show known profile names on results.
- Show early results while other sources load, reuse unchanged index rows, and retry failed sources independently.
- Avoid scanning history during Space search and reduce peak memory when loading large histories from multiple profiles.
- Fix opening a new tab without an existing window and distinguish closed tabs from closed windows.

## [Initial Version] - {PR_MERGE_DATE}

- Search Chrome tabs, bookmarks, and history with Chinese, Pinyin, initials, and English.
- Combine domains and space-separated words, with optional full-URL and strict search modes.
- Filter results by source or Chrome profile and customize result counts and shortcuts.
- Reuse an unavailable preview shortcut without hidden conflicts blocking settings saves.
- Focus existing tabs or open pages in a new tab or the captured current tab.
- Preview page content with the official Raycast Browser Extension, including matched title/URL highlights and source badges.
- Keep previous results visible while debounced searches load.
