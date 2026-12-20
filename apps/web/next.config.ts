import type { NextConfig } from "next";

const config: NextConfig = { output: "standalone", devIndicators: false,async headers(){return ["/operador","/admin/:path*","/api/identity/operator"].map(source=>({source,headers:[{key:"Content-Security-Policy",value:"frame-ancestors 'none'"},{key:"X-Frame-Options",value:"DENY"},{key:"Referrer-Policy",value:"no-referrer"}]}));} };
export default config;
