// 요청은 한 번에 하나씩 보내고, 처리 중에는 최신 입력만 대기시킨다.
export function createCompileQueue<T>(opts: {
  send(markdown: string, signal: AbortSignal): Promise<T>;
  onResult(result: T, isCurrent: boolean): void;
  onError(error: unknown): void;
}) {
  let latest: string | null = null;
  let busy = false;
  let disposed = false;
  let scheduled = false;
  const ctrl = new AbortController();

  const run = async () => {
    scheduled = false;
    if (disposed || busy || latest === null) return;
    const markdown = latest;
    latest = null;
    busy = true;
    try {
      const result = await opts.send(markdown, ctrl.signal);
      if (!disposed) opts.onResult(result, latest === null);
    } catch (error) {
      if (!disposed && latest === null) opts.onError(error);
    } finally {
      busy = false;
      if (!disposed && latest !== null) void run();
    }
  };

  return {
    request(markdown: string) {
      if (disposed) return;
      latest = markdown;
      if (!busy && !scheduled) {
        scheduled = true;
        queueMicrotask(run);
      }
    },
    dispose() {
      disposed = true;
      latest = null;
      ctrl.abort();
    },
  };
}
