import type { NextConfig } from "next";

const config: NextConfig = {
  output: "standalone",
  async headers(){return ["/operador","/admin/:path*","/api/identity/operator","/api/admin/:path*"].map(source=>({source,headers:[{key:"Content-Security-Policy",value:"frame-ancestors 'none'"},{key:"X-Frame-Options",value:"DENY"},{key:"Referrer-Policy",value:"no-referrer"}]}));},
  devIndicators: false,
  allowedDevOrigins: ["127.0.0.1", ...(process.env.CODEX_PREVIEW_HOST ? [process.env.CODEX_PREVIEW_HOST] : [])],
};
export default config;
