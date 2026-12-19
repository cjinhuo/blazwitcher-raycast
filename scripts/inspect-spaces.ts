import { readSpaces } from "../src/browser/ego-spaces";
import { SearchIndex } from "../src/search/engine";
import { defaultSearchParameters } from "../src/search/config";

// 对相同页面标题逐一验证原 Space ID。前后两次清单只比较编号与控制权。
async function inspectSpaces() {
  const before = await readSpaces();
  if (before.warnings.length || !before.entries.length) {
    throw new Error("Start ego lite and check the ego-browser CLI.");
  }
  const { entries } = before;
  for (const mode of ["chrome", "full-url"] as const) {
    const index = new SearchIndex(entries, mode, defaultSearchParameters);
    let exactIds = 0;
    let titles = 0;
    let sharedTitles = 0;
    for (const entry of entries) {
      const exact = await index.search(`#${entry.spaceId}`, "space");
      if (exact.length === 1 && exact[0].entry.id === entry.id) exactIds++;
      for (const title of new Set(entry.spaceRecentTitles)) {
        if (/^#\d+$/.test(title.trim())) continue;
        const matches = await index.search(title, "space");
        if (!matches.some((match) => match.entry.id === entry.id))
          throw new Error("Recent title did not resolve to its Space.");
        titles++;
        if (
          matches.some(
            (match) =>
              match.entry.id !== entry.id &&
              match.entry.spaceRecentTitles?.includes(title),
          )
        )
          sharedTitles++;
      }
    }
    console.log(
      JSON.stringify({
        mode,
        spaces: entries.length,
        exactIds,
        titles,
        sharedTitles,
      }),
    );
    if (exactIds !== entries.length)
      throw new Error("Invalid Space ID lookup.");
  }
  const after = await readSpaces();
  const stable =
    !after.warnings.length &&
    after.entries.length === entries.length &&
    entries.every((item) =>
      after.entries.some(
        (row) =>
          row.id === item.id && row.spaceOwnership === item.spaceOwnership,
      ),
    );
  console.log(JSON.stringify({ stableIdsAndOwnership: stable }));
  if (!stable) throw new Error("Space list changed during inspection.");
}
inspectSpaces().catch(() => {
  console.error(
    "Space verification failed. Check ego lite, the CLI, and whether Spaces changed while running.",
  );
  process.exitCode = 1;
});
