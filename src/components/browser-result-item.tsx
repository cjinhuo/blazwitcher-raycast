import { Color, Icon, List } from "@raycast/api";
import {
  sourceNames,
  type BrowserEntry,
  type ChromeTabGroupColor,
  type Source,
} from "../types";
import { displayTitle } from "./preview-markdown";

const icons: Record<Source, Icon> = {
  tab: Icon.AppWindow,
  bookmark: Icon.Bookmark,
  history: Icon.Clock,
};
const tabGroupColors: Record<ChromeTabGroupColor, string> = {
  grey: "#9AA0A6",
  blue: "#1A73E8",
  red: "#D93025",
  yellow: "#F9AB00",
  green: "#188038",
  pink: "#E52592",
  purple: "#A142F4",
  cyan: "#01A9B4",
  orange: "#FA903E",
};

export function BrowserResultItem({
  entry,
  favicon,
  showDetail,
  detail,
  actions,
}: {
  entry: BrowserEntry;
  favicon?: string;
  showDetail: boolean;
  detail?: List.Item.Props["detail"];
  actions: List.Item.Props["actions"];
}) {
  const space = entry.spaceId !== undefined && !entry.tabId;
  const subtitle = space
    ? entry.spaceRecentTitles?.join(" · ") ||
      "Press ⌥S in ego lite to open Spaces"
    : entry.url;
  return (
    <List.Item
      id={entry.id}
      icon={
        space
          ? Icon.Layers
          : favicon
            ? { source: favicon, fallback: icons[entry.source] }
            : icons[entry.source]
      }
      title={{ value: displayTitle(entry.title), tooltip: entry.title }}
      subtitle={showDetail ? undefined : { value: subtitle, tooltip: subtitle }}
      accessories={showDetail ? undefined : resultAccessories(entry)}
      detail={detail}
      actions={actions}
    />
  );
}

function resultAccessories(entry: BrowserEntry) {
  const accessories: List.Item.Accessory[] = [];
  if (entry.source === "tab" && entry.tabGroup)
    accessories.push({
      tag: {
        value: entry.tabGroup.title || "Tab Group",
        color: tabGroupColors[entry.tabGroup.color],
      },
      tooltip: "Tab group",
    });
  if (entry.source === "tab" && entry.active)
    accessories.push({
      tag: { value: "Active Tab", color: Color.Green },
    });
  if (entry.incognito)
    accessories.push({ icon: Icon.EyeDisabled, tooltip: "Incognito tab" });
  if (entry.source === "history" && entry.visitedAt !== undefined) {
    const visited = new Date(entry.visitedAt);
    if (!Number.isNaN(visited.getTime()))
      accessories.push({
        date: visited,
        tooltip: `Last visited: ${visited.toLocaleString("en-US", { hour12: false })}`,
      });
  }
  const browser = entry.browserId === "egolite" ? "ego lite" : "Chrome";
  const profile = entry.profile;
  const space = entry.spaceId !== undefined && !entry.tabId;
  accessories.push({
    text: space
      ? `ego lite · Space #${entry.spaceId}`
      : [browser, profile?.name, sourceNames[entry.source]]
          .filter(Boolean)
          .join(" · "),
    tooltip: space
      ? "Recent titles only. Use ⌥S in ego lite to open this Space."
      : profile
        ? `${browser} · ${profile.name} (${profile.id})`
        : `${browser} · All profiles`,
  });
  return accessories;
}
