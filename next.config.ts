import type { NextConfig } from "next";

const config: NextConfig = {
  serverExternalPackages: ["web-push", "nodemailer"],
};
export default config;
