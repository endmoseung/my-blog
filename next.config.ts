import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // dev 표시(N 버튼)가 왼쪽 아래에 있으면 편집기 하단 「나가기」 버튼을 가린다.
  devIndicators: { position: "top-right" },
  poweredByHeader: false,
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
