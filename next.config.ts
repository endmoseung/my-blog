import type { NextConfig } from "next";
import { normalizeSiteUrl } from "./lib/site";

// 예전 Vercel 기본 주소. 새 주소가 정해졌으면 이 주소로 온 요청을 새 주소로 영구 이동(308)시킨다.
const LEGACY_HOST = "my-blog-azure-eight.vercel.app";

// lib/site.ts 의 SITE_URL 과 같은 순서로 환경변수를 읽되, 아무것도 없으면 리다이렉트하지 않도록 localhost 기본값은 쓰지 않는다.
function resolveSiteUrl(): string | null {
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    process.env.VERCEL_URL;
  return raw ? normalizeSiteUrl(raw) : null;
}


const nextConfig: NextConfig = {
  // dev 표시(N 버튼)가 왼쪽 아래에 있으면 편집기 하단 「나가기」 버튼을 가린다.
  devIndicators: { position: "top-right" },
  poweredByHeader: false,
  async redirects() {
    const siteUrl = resolveSiteUrl();
    // 사이트 주소가 없거나 예전 주소와 같으면 리다이렉트를 만들지 않는다(지금과 똑같이 동작).
    if (!siteUrl || new URL(siteUrl).host === LEGACY_HOST) return [];
    return [{
      source: "/:path*",
      has: [{ type: "host", value: LEGACY_HOST }],
      destination: `${siteUrl}/:path*`,
      permanent: true,
    }];
  },
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: "base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ],
    }];
  },
};

export default nextConfig;
