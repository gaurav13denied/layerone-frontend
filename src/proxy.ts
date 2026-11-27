import { NextResponse, type NextRequest } from "next/server";

/*
 * Runs in front of the /api rewrite. All website visitors reach the backend from
 * Vercel's addresses, so the backend cannot tell them apart by itself. When
 * PROXY_SHARED_SECRET is set (here and on the backend, same value) the visitor's
 * address is passed on together with the secret, and the backend's rate limits
 * can trust it. Without the variable nothing is added.
 */
export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  // whatever a visitor sent under these names is thrown away
  headers.delete("x-lo-client-ip");
  headers.delete("x-lo-proxy-secret");

  const secret = process.env.PROXY_SHARED_SECRET;
  // Vercel sets these itself and overwrites anything the visitor sent
  const visitor = request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (secret && visitor) {
    headers.set("x-lo-client-ip", visitor);
    headers.set("x-lo-proxy-secret", secret);
  }
  return NextResponse.next({ request: { headers } });
}

export const config = {
  // file uploads skip this step, so their bodies stream straight through the rewrite
  matcher: [
    {
      source: "/api/:path*",
      missing: [{ type: "header", key: "content-type", value: "multipart/form-data.*" }],
    },
  ],
};
