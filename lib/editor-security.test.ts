import { afterEach, describe, expect, it, vi } from "vitest";
import { editorImageExtension } from "./editor-image.mjs";
import { guardEditorRequest, readEditorBody } from "./editor-request";
import { isPostSlug } from "./post-slug";

describe("편집 API 요청 제한", () => {
  afterEach(() => vi.unstubAllEnvs());

  function editorRequest(origin?: string) {
    const headers = new Headers({ host: "localhost:3000" });
    if (origin) headers.set("origin", origin);
    return new Request("http://localhost:3000/editor/api/save", { headers });
  }

  it("같은 로컬 origin은 허용하고 다른 포트와 origin 없는 요청은 차단한다", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(guardEditorRequest(editorRequest("http://localhost:3000"))).toBeUndefined();
    expect(guardEditorRequest(editorRequest("http://localhost:3001"))?.status).toBe(403);
    expect(guardEditorRequest(editorRequest())?.status).toBe(403);
  });

  it("프로덕션에서는 로컬 요청에도 404를 반환한다", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(guardEditorRequest(editorRequest("http://localhost:3000"))?.status).toBe(404);
  });

  it("허용된 JSON과 한도를 넘은 본문을 구분한다", async () => {
    function jsonRequest() {
      return new Request("http://localhost:3000", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: "plain text" }),
      });
    }

    const allowed = await readEditorBody(jsonRequest(), "application/json", 100);
    expect("body" in allowed && await allowed.body.json()).toEqual({ title: "plain text" });

    const denied = await readEditorBody(jsonRequest(), "application/json", 8);
    expect("error" in denied && denied.error.status).toBe(413);
  });
});

describe("글 주소와 이미지 입력", () => {
  it("한글과 점이 있는 기존 slug를 지원하고 폴더 경로는 받지 않는다", () => {
    expect(isPostSlug("한글-제목.1")).toBe(true);
    expect(isPostSlug("drafts/post")).toBe(false);
  });

  it("래스터 파일 형식을 선언과 바이트가 일치할 때만 인식한다", () => {
    const pngSignature = Buffer.from("89504e470d0a1a0a", "hex");
    expect(editorImageExtension("image/png", pngSignature)).toBe("png");
    expect(editorImageExtension("image/jpeg", pngSignature)).toBeUndefined();
    expect(editorImageExtension("image/svg+xml", pngSignature)).toBeUndefined();
  });
});
