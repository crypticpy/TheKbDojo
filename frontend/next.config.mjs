// kb-dojo/frontend/next.config.mjs
/** @type {import('next').NextConfig} */
const BACKEND_ORIGIN = process.env.BACKEND_ORIGIN || "http://127.0.0.1:8000";

const nextConfig = {
  reactStrictMode: true,
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${BACKEND_ORIGIN}/api/:path*`,
      },
      {
        source: "/api/ws/:path*",
        destination: `${BACKEND_ORIGIN}/api/ws/:path*`,
      },
    ];
  },
};

export default nextConfig;
