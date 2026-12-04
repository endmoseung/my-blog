"use client";
import Giscus from "@giscus/react";
import { useTheme } from "next-themes";

// Giscus 설정값: 공개 값이라 환경변수 대신 상수로 둔다.
const GISCUS_REPO = "endmoseung/my-blog";
const GISCUS_REPO_ID = "R_kgDOSvGlYg";
const GISCUS_CATEGORY = "Announcements";
const GISCUS_CATEGORY_ID = "DIC_kwDOSvGlYs4DG79m";

// 글마다 slug(디코딩된 값)를 제목으로 하는 GitHub Discussion에 댓글을 연결한다.
// 테마가 정해지기 전(서버 렌더·첫 렌더)에는 Giscus를 그리지 않아 잘못된 테마로 뜨는 것을 막는다.
export default function Comments({ postSlug }: { postSlug: string }) {
  const { resolvedTheme } = useTheme();
  return (
    <div style={{ marginTop: 56, borderTop: "1px solid var(--line)", paddingTop: 32 }}>
      {resolvedTheme !== undefined && (
        <Giscus
          repo={GISCUS_REPO}
          repoId={GISCUS_REPO_ID}
          category={GISCUS_CATEGORY}
          categoryId={GISCUS_CATEGORY_ID}
          mapping="specific"
          term={postSlug}
          reactionsEnabled="1"
          emitMetadata="0"
          inputPosition="top"
          theme={resolvedTheme === "dark" ? "dark" : "light"}
          lang="ko"
          loading="lazy"
        />
      )}
    </div>
  );
}
