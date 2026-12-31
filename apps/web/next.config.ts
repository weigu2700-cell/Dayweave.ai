import path from "node:path";
import type { NextConfig } from "next";

// 独立桌面演示没有应用路由树，跳过该开发实例的路由预取。
const preview =
  process.env.NODE_ENV === "development" &&
  process.env.NEXT_PUBLIC_DESK_PREVIEW === "1";
const nextConfig: NextConfig = {
  devIndicators: false,
  cacheComponents: !preview,
  partialPrefetching: !preview,
  turbopack: {
    root: path.resolve(__dirname, "../.."),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
