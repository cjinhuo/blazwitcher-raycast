import { useEffect, useMemo, useRef, useState } from "react";
import { Cache } from "@raycast/api";
import { StartupPreviewCache } from "../browser/preview-cache";
import { BrowserService } from "../browser/service";
import type {
  BrowserOptions,
  DataSnapshot,
  SearchPage,
} from "../browser/service-types";
import type { SearchScope } from "../types";

export function useBrowserSearch(
  options: BrowserOptions,
  query: string,
  scope: SearchScope,
) {
  const [snapshot, setSnapshot] = useState<DataSnapshot>();
  const [profileId, setProfileId] = useState<string>();
  const [page, setPage] = useState<SearchPage & { dataEpoch?: number }>();
  const [error, setError] = useState<string>();
  const service = useMemo(
    () =>
      new BrowserService(
        setSnapshot,
        undefined,
        new StartupPreviewCache(
          new Cache({ namespace: "startup-preview-v1", capacity: 512 * 1024 }),
        ),
      ),
    [],
  );
  const sequence = useRef(0);
  const loadingMore = useRef<number | undefined>(undefined);

  useEffect(() => {
    void service.configure(options, profileId);
    return () => service.pause();
  }, [service, options, profileId]);

  const request = useMemo(
    () => ({
      requestId: ++sequence.current,
      version: snapshot?.version ?? -1,
      query,
      scope,
      offset: 0,
    }),
    [snapshot?.version, query, scope],
  );
  // 同一轮加载中，后到的来源不先清空列表。动作仍通过原版本和请求号重新校验。
  const dataEpoch = snapshot?.dataEpoch;
  const current =
    page?.version === request.version ||
    (dataEpoch !== undefined && page?.dataEpoch === dataEpoch && !error)
      ? page
      : undefined;

  // 只对输入防抖。浏览器、Space 和文件异步就绪时复用同一次输入的计时。
  const input = useMemo(() => ({ query, scope }), [query, scope]);
  const [readyInput, setReadyInput] = useState<typeof input>();
  useEffect(() => {
    if (!input.query) return;
    const timer = setTimeout(() => setReadyInput(input), 80);
    return () => clearTimeout(timer);
  }, [input]);

  useEffect(() => {
    let live = true;
    service.cancel(request.requestId);
    setError(undefined);
    if (request.version < 0 || (input.query && readyInput !== input)) return;
    void service
      .search(request)
      .then((result) => {
        if (live) setPage({ ...result, dataEpoch });
      })
      .catch((error: Error) => {
        if (live && error.message !== "STALE_RESULT")
          setError("Search failed. Reopen the command to try again.");
      });
    return () => {
      live = false;
    };
  }, [service, request, input, readyInput, dataEpoch]);

  const cancel = () => service.cancel(++sequence.current);
  const loadMore = async () => {
    if (
      !current ||
      current.requestId !== request.requestId ||
      loadingMore.current === request.requestId
    )
      return;
    loadingMore.current = request.requestId;
    try {
      const next = await service.search({
        ...request,
        offset: current.results.length,
      });
      setPage((previous) =>
        previous?.requestId === next.requestId &&
        previous.version === next.version
          ? {
              ...next,
              dataEpoch: previous.dataEpoch,
              results: [...previous.results, ...next.results],
            }
          : previous,
      );
    } catch (error) {
      if (!(error instanceof Error) || error.message !== "STALE_RESULT")
        setError(
          "Could not load more results. Reopen the command to try again.",
        );
    } finally {
      if (loadingMore.current === request.requestId)
        loadingMore.current = undefined;
    }
  };
  return {
    service,
    snapshot,
    page: current,
    error,
    cancel,
    loadMore,
    searching: current?.requestId !== request.requestId && !error,
    selectProfile: (id: string) => {
      if (id !== (snapshot?.profileId ?? profileId)) {
        cancel();
        setProfileId(id);
      }
    },
  };
}
