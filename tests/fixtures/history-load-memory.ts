import assert from "node:assert/strict";
import { readHistory } from "../../src/browser/history";
import { BrowserService } from "../../src/browser/service";
import { defaultBrowserOptions } from "../../src/browser/service-types";

async function main() {
  const profiles = ["Default", "Profile 1"].map((id) => ({
    id,
    path: process.argv[2],
    name: id,
  }));
  const historyLimit = 20000;
  for (const searchStrategy of ["chrome", "full-url"] as const) {
    let loaded = 0;
    const service = new BrowserService(() => {}, {
      discoverProfiles: async () => ({ profiles, defaultId: profiles[0].id }),
      readTabs: async () => ({ running: false, tabs: [] }),
      readBookmarks: async () => ({ entries: [], warnings: [] }),
      readHistory: async (...args) => {
        const rows = await readHistory(...args);
        assert.equal(rows.length, historyLimit);
        for (const [index, row] of rows.entries()) {
          assert.equal(row.title, `中文开发文档 },\n{ ${index + 1}`);
        }
        loaded += rows.length;
        return rows;
      },
    });
    await service.configure({
      ...defaultBrowserOptions,
      browsers: { chrome: "all", egolite: "all" },
      scope: "history",
      historyLimit,
      historyDays: 0,
      searchStrategy,
    });
    const { states, version } = service.snapshot();
    assert.equal(loaded, historyLimit * 4);
    assert.deepEqual(states.history.warnings, []);
    assert.equal(states.history.count, historyLimit);
    for (const query of ["", "zw"]) {
      const page = await service.search({
        requestId: 1,
        version,
        query,
        scope: "history",
        offset: 0,
      });
      assert.equal(page.total, 10);
      assert.equal(new Set(page.results.map(({ entry }) => entry.id)).size, 10);
    }
  }
}

void main();
