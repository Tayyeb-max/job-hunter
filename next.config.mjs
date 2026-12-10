/** @type {import('next').NextConfig} */
const nextConfig = {
  // pdf-parse and pdfjs-dist are CommonJS/ESM modules with worker files;
  // keep them out of the client bundle so Node resolves them natively.
  experimental: {
    serverComponentsExternalPackages: ["pdf-parse", "pdfjs-dist"],
  },
};

export default nextConfig;
