import { NextResponse, type NextRequest } from "next/server";
import { internalRoutesEnabled } from "@/lib/internal-routes";

export function proxy(request: NextRequest) {
  if (!internalRoutesEnabled(process.env)) {
    // Rewrite to a path that does not exist so the app's 404 page is served.
    return NextResponse.rewrite(new URL("/__internal-route-disabled", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/dev/:path*"],
};
