import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { makeSlug } from "@/lib/editor";
import { EDITOR_IMAGE_LIMIT, editorImageExtension } from "@/lib/editor-image.mjs";
import { isPostSlug } from "@/lib/post-slug";
import { guardEditorRequest, readEditorBody } from "@/lib/editor-request";

export async function POST(req: Request) {
  const denied = guardEditorRequest(req);
  if (denied) return denied;

  const request = await readEditorBody(req, "multipart/form-data", EDITOR_IMAGE_LIMIT + 64 * 1024);
  if ("error" in request) return request.error;
  const form = await request.body.formData().catch(() => null);
  const file = form?.get("file");
  const rawSlug = form?.get("slug");
  if (!(file instanceof File) || (rawSlug != null && typeof rawSlug !== "string")) {
    return NextResponse.json({ error: "이미지 파일을 선택해 주세요." }, { status: 400 });
  }
  if (file.size > EDITOR_IMAGE_LIMIT) {
    return NextResponse.json({ error: "이미지는 8 MiB까지 올릴 수 있어요." }, { status: 413 });
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const ext = editorImageExtension(file.type, bytes);
  if (!ext) {
    return NextResponse.json({ error: "PNG, JPEG, GIF, WebP 이미지만 올릴 수 있어요." }, { status: 415 });
  }

  const slug = makeSlug(rawSlug ?? "") || "draft";
  if (!isPostSlug(slug)) {
    return NextResponse.json({ error: "이미지 폴더 이름이 너무 길어요." }, { status: 400 });
  }
  const name = `${randomUUID()}.${ext}`;
  const images = path.join(process.cwd(), "public/images");
  const dir = path.join(images, slug);
  if (!fs.lstatSync(images, { throwIfNoEntry: false })?.isDirectory()) {
    return NextResponse.json({ error: "이미지 저장 폴더를 확인해 주세요." }, { status: 409 });
  }
  const folder = fs.lstatSync(dir, { throwIfNoEntry: false });
  if (folder && !folder.isDirectory()) {
    return NextResponse.json({ error: "이미지 저장 폴더를 확인해 주세요." }, { status: 409 });
  }
  if (!folder) fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, name), bytes, { flag: "wx" });

  return NextResponse.json({ url: `/images/${slug}/${name}` });
}
