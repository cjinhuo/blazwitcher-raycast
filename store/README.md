# Blazwitcher - Fuzzy Browser Search

Search Google Chrome profiles and ego lite Spaces together. Type a title, domain, Pinyin, or initials in **Search Browser**. In this example, `xmzb` finds 项目周报 (weekly project report) across two Chrome profiles, an ego lite tab, two Spaces, and history.

![One query across both browsers, narrowed to Chrome, then ego lite, then restored to all six results](media/filter-by-browser.gif)

**Just for this search**, press **⌘K → Filter by Browser** and choose **Google Chrome** or **ego lite**. **All Selected Browsers** restores the combined list. The query stays in place. The demos use sample data.

## Enable both browsers

Launch each browser once. Open **Search Browser → ⌘K → Browsers and Profiles**. Only Chrome is enabled initially, with bookmarks and history from the most recent profile. Set Chrome to **All Profiles**, change ego lite from **Off** to **Most Recent Profile**, and press **⌘↵** to save.

![Enable ego lite alongside Chrome and return to the same query with results from both browsers](media/enable-browsers.gif)

Want just a few accounts? Choose **Selected Profiles**, then add names under **Profiles**. Here, keeping Work and Personal removes the Lab tab while leaving ego lite results in the list.

![Choose Work and Personal from three Chrome profiles and save](media/select-profiles.gif)

Each browser has its own setting. Your choices apply to bookmarks, history, and Chrome tabs with known profiles. Unknown Chrome tabs and all accessible ego lite tabs and Spaces remain visible for enabled browsers.

## Find a Space by a recent title

Keep ego lite running and install [ego-browser](https://github.com/citrolabs/ego-lite) at `~/.local/bin/ego-browser` or on Raycast’s `PATH`. The CLI is optional for tabs, bookmarks, and history.

Type `/s` to list Spaces. In the demo, `/s xmzb` matches two Spaces by recent tab title. Press **⌘D** and move between them to compare titles, pin status, and control. Type `/s #4` to isolate the one you want.

![Compare Design Studio with Product Launch, then find just Space 4](media/find-spaces.gif)

**↵** on a Space shows ego lite. Press **⌥S** and choose **Open Space** in the grid. The [Space interface](https://github.com/citrolabs/ego-lite/issues/843) cannot activate arbitrary background Spaces directly. Blazwitcher never takes control of a Space. Run **Refresh Tabs and Spaces** to pick up changes.

## Choose a source and a destination

| Search      | What it finds                  |
| :---------- | :----------------------------- |
| `/t launch` | Live tabs and related Spaces   |
| `/b launch` | Bookmarks in both browsers     |
| `/h launch` | History in both browsers       |
| `/s launch` | Spaces by name or recent title |

![Switch sources for the same keyword and check which browser will open a bookmark](media/switch-sources.gif)

- **↵** switches to a live tab by ID, even when another profile has the same URL open. For bookmarks and history, it opens the page in the original browser and profile.
- **⌘↵** opens a new tab in the source browser window captured at launch. **⇧↵** replaces the captured tab. These targets may belong to another profile.
- **⌘C** copies the full URL or a named Space’s name.

## Customize shortcuts and matching

Open **⌘K → Shortcut Settings**. Try `cmd+opt+s` for **Search ego lite Spaces** and `cmd+opt+f` for **Filter by Browser**, then choose **Save Shortcuts**. Both fields start empty. If macOS uses **⌘⇧3** for screenshots, use `/h` or rebind **Search History**.

![Configure two shortcuts and use them to show Spaces and the browser filter](media/configure-shortcuts.gif)

Under **⌘K → Extension Preferences**, **Match Chrome Blaz** searches titles and domains. **Full URL Search** includes paths, query strings, and fragments. Here, `weekly` finds two tabs by path. Use **⌘D** to check which account you need.

![Compare the same URL in Work and Personal with the matching path highlighted in the preview](media/profile-preview.gif)

## Local data and access

- Allow Raycast to control each browser under **System Settings → Privacy & Security → Automation** to list and switch live tabs. Check **Source Status** for missing sources.
- History defaults to 14 days and 1,000 recent entries across all profiles. Searches show up to 10 history entries and 10 bookmarks by default, including promoted results. Adjust these limits in **Extension Preferences**.
- Search runs locally. **Incognito Tabs** is off by default. **Startup Cache** can reuse up to 100 bookmarks and 100 history entries per profile for five minutes within a shared 512 KiB budget. It excludes tabs, Spaces, and page text. Run **Clear Startup Cache** or disable it in preferences.
- With ego lite enabled, previews show metadata because browser tab IDs can overlap. Chrome-only mode can show page text for supported tabs with the [Raycast Browser Extension](https://www.raycast.com/browser-extension).
