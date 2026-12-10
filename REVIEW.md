# Pull Request & AI Review Checklist

Use this checklist for both human and automated AI reviews before merging into `master`.

## 1. Security & Data Boundaries

- Never interpolate URLs, titles, queries, or profile directory names into executable scripts or shell commands; pass all external inputs as parameter arrays (`execFile`).
- Never inject JavaScript into web pages or modify browser source databases (`History`, `Favicons`, `Bookmarks`, `Local State`, `Sessions`).
- Validate `profile.id` strictly as a single-level directory name (no `/`, `\`, `..`, control chars, or leading `-`).
- Never leak page titles, full URLs, search queries, or incognito data into logs, toasts, warnings, or persisted startup caches.

## 2. Concurrency & Result Integrity

- Verify `generation`, `version`, `requestId`, and `ResultRef` checks cannot be bypassed; stale search results must never execute open/copy actions.
- Keep single-source failure isolation intact: failure or timeout in one browser/source must not wipe or block other healthy sources.
- Captured browser window/tab operations must not silently fall back to another window when the captured target disappears.

## 3. Multi-Browser & ego lite Guardrails

- Keep search/indexing strictly **read-only**: never call mutating/control-taking ego lite APIs (`taskSpace`, `claimTaskSpace`, `takeOverTaskSpace`, `finish`) during search or background refresh.
- Keep `targetId` (CDP / ego SDK) strictly separate from native JXA `tabId`.
- Enforce ownership guards on AI-controlled spaces (`ownership === "agent"` must not silently overwrite active pages via "Open in Current Tab").

## 4. Performance & Compatibility

- Do not launch non-running browsers during search or status checks.
- Preserve zero-regression UX for single-Chrome + single-profile users (no redundant badges or extra subprocesses).
- Avoid unbounded in-memory caches and verify memory budget tests pass cleanly.

## 5. Verification Honesty

- Ensure `npm run check` passes cleanly (`build`, `typecheck`, `test`, `lint`).
- Separate unit/logic test evidence from real Raycast UI and live browser verification in `docs/验证记录.md`.
