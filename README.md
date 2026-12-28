# 내 블로그

쾌활·컬러풀 톤의 개인 블로그. Next.js + MDX + Giscus 댓글.

## 기능

- 🎨 **인터랙티브 히어로** — 마우스 따라 모이는 컬러 도형 캔버스
- ✍️ **MDX 글** — 글 안에 React 인터랙티브 위젯 삽입 가능
- 💬 **Giscus 댓글** — GitHub Discussions 기반. GitHub 로그인으로 댓글·리액션
- 🌗 **다크/라이트 테마** — 토글 + 시스템 연동
- 🏷️ **태그 필터 + Featured 카드** — 매거진형 글 목록
- 📊 **읽기 진행바, fade-in 등장, 코드 하이라이트**
- ♿ **`prefers-reduced-motion` 존중**, 모바일 반응형

## 개발

```bash
npm run dev      # 개발 서버 (http://localhost:3000)
npm run build    # 프로덕션 빌드
npm run start    # 프로덕션 서버
npm run lint     # 린트
npx vitest run   # 테스트
```

## 글 쓰기

### 편집기로 쓰기 (권장)

`npm run dev` 후 http://localhost:3000/editor 를 연다. 개발 서버에서만 열리는 velog식 편집기다. 개발 서버는 기본으로 이 컴퓨터에서만 접속할 수 있고, 편집 API는 같은 로컬 주소에서 보낸 요청을 받는다. 클립보드 이미지는 PNG·JPEG·GIF·WebP(최대 8 MiB)를 지원한다.

- 왼쪽에 마크다운을 쓰면 오른쪽 미리보기가 실제 글 화면과 같은 변환기(MDX·shiki)로 바로 바뀐다. MDX 문법 오류도 미리보기 위에 뜬다.
- 툴바에는 제목 H1~H4, 굵게(⌘B), 기울임(⌘I), 취소선(⌘⇧X), 링크(⌘K), 인라인 코드(⌘E), 인용, 코드 블록 버튼이 있다.
- 이미지는 붙여넣기(⌘V)·끌어다 놓기·🖼 버튼으로 올린다 → `public/images/<slug>/` 에 저장되고 `![](...)` 가 들어간다.
- 태그는 입력 후 Enter나 쉼표로 넣고 Backspace로 지운다. 20초마다, 그리고 「임시저장」(⌘S)을 누르면 브라우저에 임시저장된다.
- 「출간하기」를 누르면 대표 이미지·소개글·URL·featured를 확인하는 창이 뜨고, 저장하면 `content/posts/<slug>.mdx` 가 생긴다. 기존 글은 목록에서 눌러 고치며, 이때 URL과 date는 그대로 두고 `updatedDate`만 바뀐다.
- 저장은 파일까지다. 블로그에 올리려면 커밋하고 푸시한다.

### 파일로 직접 쓰기

`content/posts/*.mdx` 에 파일을 추가하면 자동으로 글이 생긴다. frontmatter 형식:

```mdx
---
title: "글 제목"
date: "2026-06-01"
excerpt: "목록에 보일 한 줄 요약."
tags: ["태그1", "태그2"]
featured: false   # true면 목록에서 크게 강조
---

본문은 마크다운. 글 안에 인터랙티브 위젯도 넣을 수 있다:

<ColorPlayground />
```

새 위젯은 `components/mdx/` 에 만들고 `components/mdx/MDXComponents.tsx` 에 등록하면 글에서 쓸 수 있다.

## 💬 댓글 (Giscus)

댓글은 [Giscus](https://giscus.app)로 GitHub Discussions에 저장된다. 댓글을 달려면 GitHub 로그인이 필요하다.

- 저장 위치: `endmoseung/my-blog` 저장소의 Discussions, **Announcements** 카테고리
- 글과의 연결: 글마다 slug를 제목으로 하는 Discussion 하나에 댓글이 모인다
- 설정값(repo·repoId·category·categoryId)은 `components/Comments.tsx` 안에 상수로 있다. 공개 값이라 환경변수가 필요 없다

### 처음 한 번만 할 일
1. https://github.com/apps/giscus 에서 Giscus 앱을 `endmoseung/my-blog` 저장소에 설치한다

## 배포 (Vercel)

```bash
gh repo create my-blog --public --source=. --push
```

그 다음 https://vercel.com 에서 repo import → Deploy.

### 환경변수

모두 Vercel의 Production 환경변수에 넣는다. 값이 비어 있으면 해당 기능이 꺼지고 지금과 똑같이 동작한다.

| 이름 | 하는 일 |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | 블로그 대표 주소(예: `https://moseung-blog.vercel.app`). canonical·sitemap·RSS에 쓰이고, 예전 주소 `my-blog-azure-eight.vercel.app`으로 온 요청을 이 주소로 영구 이동(308)시킨다 |
| `NEXT_PUBLIC_GA_ID` | Google Analytics 4 측정 ID(`G-XXXX`). 넣으면 모든 페이지에 GA 스크립트가 붙는다 |
| `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` | Search Console 「HTML 태그」 인증의 `content` 값 |
| `NEXT_PUBLIC_NAVER_SITE_VERIFICATION` | 네이버 서치어드바이저 「HTML 태그」 인증의 `content` 값 |

### 새 주소·검색 등록 순서

| 순서 | 어디서 | 할 일 | 받아 올 값 |
|---|---|---|---|
| 1 | analytics.google.com | 속성을 만들고 웹 스트림 주소에 `https://moseung-blog.vercel.app`을 넣는다 | 측정 ID `G-XXXX` |
| 2 | search.google.com/search-console | 「URL 접두어」로 `https://moseung-blog.vercel.app`을 추가하고 인증 방법은 「HTML 태그」를 고른다 | `content="…"` 안의 값 |
| 3 | searchadvisor.naver.com | `https://moseung-blog.vercel.app`을 사이트로 등록하고 「HTML 태그」를 고른다 | `content="…"` 안의 값 |
| 4 | vercel.com → my-blog → Settings → Domains | `moseung-blog.vercel.app`을 추가한다 | — |
| 5 | Settings → Environment Variables (Production) | 위 환경변수 네 개를 넣는다 | — |
| 6 | Deployments | 맨 위 Production → ⋯ → Redeploy | — |
| 7 | Search Console, 네이버 | 「인증」을 누르고 `sitemap.xml`을 제출한다 | — |

## 커스터마이즈

- **컬러 톤** — `app/globals.css` 의 `:root` / `[data-theme="dark"]` 변수
- **소개 페이지** — `app/about/page.tsx` 의 `○○` 와 GitHub 링크를 본인 것으로
- **사이트 제목** — `app/layout.tsx` 의 `metadata`, `components/Nav.tsx`
