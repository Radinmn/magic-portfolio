import mdx from "@next/mdx";

const withMDX = mdx({
  extension: /\.mdx?$/,
  options: {},
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  pageExtensions: ["ts", "tsx", "md", "mdx"],
  transpilePackages: ["next-mdx-remote"],
  // Theme previews render on request, so the write-ups have to ship with the server code.
  outputFileTracingIncludes: {
    "/*": ["./src/app/work/projects/*.mdx", "./src/app/blog/posts/*.mdx"],
    "/api/og/generate": ["./public/images/avatar.*"],
  },
  // Every build of the game has its own folder name, so a downloaded copy never goes stale.
  async headers() {
    return [
      {
        source: "/games/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "www.google.com",
        pathname: "**",
      },
    ],
  },
  sassOptions: {
    compiler: "modern",
    silenceDeprecations: ["legacy-js-api"],
  },
};

export default withMDX(nextConfig);
