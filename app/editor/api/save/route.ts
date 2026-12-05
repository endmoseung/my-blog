import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { makeSlug, makeFrontmatter, updateMdx, localDate, planImageMoves, rewriteImageUrls, type DraftMeta, type ImageMove } from "@/lib/editor";
import { EDITOR_JSON_LIMIT, guardEditorRequest, readEditorBody } from "@/lib/editor-request";
import { isPostSlug } from "@/lib/post-slug";

const POSTS_DIR = path.join(process.cwd(), "content/posts");
const PUBLIC_DIR = path.join(process.cwd(), "public");

// 이미지 파일을 옮기고, 실제로 옮긴 것만 돌려준다(파일이 없거나 받을 자리에 이미 있으면 건너뜀).
// 도중에 실패하면 그때까지 옮긴 것을 되돌린 뒤 오류를 낸다 — 편집기 본문의 옛 주소가 계속 맞게.
function moveImages(moves: ImageMove[]): ImageMove[] {
  const done: ImageMove[] = [];
  if (!fs.lstatSync(path.join(PUBLIC_DIR, "images"), { throwIfNoEntry: false })?.isDirectory()) return done;

  try {
    for (const m of moves) {
      const src = path.join(PUBLIC_DIR, m.from);
      const dst = path.join(PUBLIC_DIR, m.to);
      const sourceFolder = fs.lstatSync(path.dirname(src), { throwIfNoEntry: false });
      if (!sourceFolder?.isDirectory() || !fs.lstatSync(src, { throwIfNoEntry: false })?.isFile()) continue;
      const destinationFolder = fs.lstatSync(path.dirname(dst), { throwIfNoEntry: false });
      if ((destinationFolder && !destinationFolder.isDirectory()) || fs.lstatSync(dst, { throwIfNoEntry: false })) continue;
      if (!destinationFolder) fs.mkdirSync(path.dirname(dst));
      fs.renameSync(src, dst);
      done.push(m);
    }
  } catch (e) {
    undoMoves(done);
    throw e;
  }
  // 다 옮긴 뒤 비게 된 폴더(draft 등)는 지운다
  for (const m of done) removeIfEmpty(path.dirname(path.join(PUBLIC_DIR, m.from)));
  return done;
}

function undoMoves(done: ImageMove[]) {
  for (const m of [...done].reverse()) {
    try {
      fs.mkdirSync(path.dirname(path.join(PUBLIC_DIR, m.from)), { recursive: true });
      fs.renameSync(path.join(PUBLIC_DIR, m.to), path.join(PUBLIC_DIR, m.from));
    } catch {
      /* 되돌리기마저 실패하면 남은 것만이라도 되돌린다 */
    }
  }
}

function removeIfEmpty(dir: string) {
  try {
    if (fs.existsSync(dir) && fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
  } catch {
    /* 폴더 정리는 실패해도 글 저장에는 영향 없음 */
  }
}

function isDraftMeta(meta: unknown): meta is DraftMeta {
  if (!meta || typeof meta !== "object") return false;
  return "title" in meta && typeof meta.title === "string" &&
    "date" in meta && typeof meta.date === "string" && Number.isFinite(Date.parse(meta.date)) &&
    "excerpt" in meta && typeof meta.excerpt === "string" &&
    "tags" in meta && Array.isArray(meta.tags) && meta.tags.every((tag) => typeof tag === "string") &&
    "featured" in meta && typeof meta.featured === "boolean" &&
    (!("coverImage" in meta) || typeof meta.coverImage === "string");
}

// 로컬 전용 저장 API — 프로덕션에선 존재 자체를 숨긴다(404).
// create: 새 글(중복 409, slug는 출간 창에서 고친 값 → 없으면 제목) / update: 기존 글 덮어쓰기(slug 고정, 미지 frontmatter 키 보존).
export async function POST(req: Request) {
  const denied = guardEditorRequest(req);
  if (denied) return denied;

  const request = await readEditorBody(req, "application/json", EDITOR_JSON_LIMIT);
  if ("error" in request) return request.error;
  const input: unknown = await request.body.json().catch(() => null);
  const invalid = () => NextResponse.json({ error: "글 저장 요청 형식을 확인해 주세요." }, { status: 400 });
  if (!input || typeof input !== "object" || !("meta" in input) || !("markdown" in input)) return invalid();

  const { meta, markdown } = input;
  const mode = "mode" in input ? input.mode : "create";
  const targetSlug = "slug" in input ? input.slug : undefined;
  if (!isDraftMeta(meta) || typeof markdown !== "string" ||
    (mode !== "create" && mode !== "update") || (targetSlug !== undefined && typeof targetSlug !== "string")) {
    return invalid();
  }
  if (!meta.title.trim()) {
    return NextResponse.json({ error: "제목이 비어 있어요." }, { status: 400 });
  }

  if (mode === "update") {
    const slug = targetSlug ?? "";
    if (!isPostSlug(slug)) {
      return NextResponse.json({ error: "잘못된 slug예요." }, { status: 400 });
    }
    const file = path.join(POSTS_DIR, `${slug}.mdx`);
    if (!fs.lstatSync(file, { throwIfNoEntry: false })?.isFile()) {
      return NextResponse.json({ error: `수정 대상이 없어요: ${slug}.mdx` }, { status: 404 });
    }
    const originalRaw = fs.readFileSync(file, "utf8");
    const next = updateMdx(
      originalRaw,
      {
        title: meta.title.trim(),
        excerpt: meta.excerpt,
        tags: meta.tags,
        featured: meta.featured,
        updatedDate: localDate(),
        // 출간 창에서 대표 이미지를 뺐으면 빈 문자열 → frontmatter에서도 지운다.
        coverImage: meta.coverImage ?? "",
      },
      markdown,
    );
    fs.writeFileSync(file, next, "utf8");
    return NextResponse.json({ slug, path: `content/posts/${slug}.mdx` });
  }

  const slug = makeSlug(targetSlug?.trim() || meta.title);
  // makeSlug가 경로 구분자를 이미 제거하지만, 파일 쓰기 직전 이중 안전벨트.
  if (!isPostSlug(slug)) {
    return NextResponse.json({ error: "slug를 만들 수 없는 제목이에요." }, { status: 400 });
  }
  const file = path.join(POSTS_DIR, `${slug}.mdx`);
  const duplicate = () => NextResponse.json({ error: `이미 같은 slug의 글이 있어요: ${slug}.mdx` }, { status: 409 });
  if (fs.lstatSync(file, { throwIfNoEntry: false })) return duplicate();
  // 제목을 정하기 전이나 바꾸기 전에 올린 이미지를 이 글의 폴더(public/images/<slug>/)로 모은다.
  const ownedByPost = (dir: string) => fs.existsSync(path.join(POSTS_DIR, `${dir}.mdx`));
  const moved = moveImages(planImageMoves([markdown, meta.coverImage ?? ""], slug, ownedByPost));
  const finalMeta = { ...meta, coverImage: meta.coverImage ? rewriteImageUrls(meta.coverImage, moved) : meta.coverImage };
  try {
    fs.writeFileSync(file, makeFrontmatter(finalMeta) + "\n" + rewriteImageUrls(markdown, moved).trim() + "\n", { encoding: "utf8", flag: "wx" });
  } catch (e) {
    // 글을 못 썼으면 이미지도 원래 자리로 돌려, 편집기 본문의 주소가 계속 맞게 한다.
    undoMoves(moved);
    if (e instanceof Error && "code" in e && e.code === "EEXIST") return duplicate();
    throw e;
  }
  return NextResponse.json({ slug, path: `content/posts/${slug}.mdx` });
}
