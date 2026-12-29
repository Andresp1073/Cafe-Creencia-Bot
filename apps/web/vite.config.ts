import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

const cspPlugin = (apiBaseUrl: string): Plugin => ({
  name: "csp-production",
  apply: "build",
  transformIndexHtml(html) {
    const apiOrigin = new URL(apiBaseUrl).origin;
    const policy = [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      `connect-src 'self' ${apiOrigin}`,
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; ");

    return {
      html,
      tags: [
        {
          tag: "meta",
          attrs: {
            "http-equiv": "Content-Security-Policy",
            content: policy,
          },
          injectTo: "head-prepend",
        },
      ],
    };
  },
});

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, "../../", "VITE_");
  const apiBaseUrl = (env.VITE_API_BASE_URL ?? "http://localhost:3000").trim().replace(/\/+$/, "");

  return {
    envDir: "../../",
    plugins: [react(), cspPlugin(apiBaseUrl)],
  };
});
