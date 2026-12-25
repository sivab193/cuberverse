/**
 * The Android app ships the site as static files, so `pnpm build:android` sets
 * CUBERVERSE_TARGET=android to export plain HTML into out/. The website build
 * is unaffected.
 */
const isAndroid = process.env.CUBERVERSE_TARGET === "android"

/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    unoptimized: true,
  },
  env: {
    NEXT_PUBLIC_ANDROID_APP: isAndroid ? "true" : "",
  },
  ...(isAndroid && {
    output: "export",
    // /timer/index.html rather than /timer.html, so any path maps to a folder.
    trailingSlash: true,
    // Keep the export's cache apart from a normal build's.
    distDir: ".next-android",
  }),
}

export default nextConfig
