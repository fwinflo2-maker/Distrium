import type { NextConfig } from "next";

// Hostinger exige un objet (pas une fonction) et une sortie standalone.
const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  serverExternalPackages: ["@prisma/client", "bcryptjs"],
};

export default nextConfig;
