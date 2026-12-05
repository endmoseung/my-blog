const loopbackHost = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::[0-9]{1,5})?$/;

export const EDITOR_JSON_LIMIT = 1024 * 1024;

export function guardEditorRequest(request: Request): Response | undefined {
  if (process.env.NODE_ENV !== "development") {
    return new Response(null, { status: 404 });
  }

  const host = request.headers.get("host")?.toLowerCase();
  if (!host || !loopbackHost.test(host) || request.headers.get("origin") !== `http://${host}`) {
    return Response.json({ error: "로컬 편집기에서 요청해 주세요." }, { status: 403 });
  }
}

export async function readEditorBody(
  request: Request,
  type: "application/json" | "multipart/form-data",
  limit: number,
): Promise<{ body: Response } | { error: Response }> {
  const contentType = request.headers.get("content-type");
  if (!contentType || contentType.split(";", 1)[0].trim().toLowerCase() !== type) {
    return { error: Response.json({ error: "지원하지 않는 요청 형식이에요." }, { status: 415 }) };
  }

  const reader = request.body?.getReader();
  if (!reader) {
    return { error: Response.json({ error: "요청 본문이 비어 있어요." }, { status: 400 }) };
  }

  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > limit) {
        void reader.cancel().catch(() => {});
        return { error: Response.json({ error: "요청 크기 제한을 넘었어요." }, { status: 413 }) };
      }
      chunks.push(value);
    }
  } catch {
    return { error: Response.json({ error: "요청 본문을 읽을 수 없어요." }, { status: 400 }) };
  } finally {
    reader.releaseLock();
  }

  return { body: new Response(new Uint8Array(Buffer.concat(chunks, bytes)), { headers: { "content-type": contentType } }) };
}
