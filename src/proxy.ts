import { NextResponse, type NextRequest } from "next/server";
import { route } from "@/lib/hosts";

/** Hostname routing (docs/progress/V2-web-foundation.md). The console is the default host, so CONSOLE_HOST needs no check. */
export function proxy(request: NextRequest) {
  const r = route(request.headers.get("host") ?? "", request.nextUrl.pathname, {
    site: (process.env.SITE_HOST ?? "site.localhost:3000").toLowerCase(),
    admin: (process.env.ADMIN_HOST ?? "admin.localhost:3000").toLowerCase(),
  });
  if (r.kind === "next") return NextResponse.next();
  if (r.kind === "404") return new NextResponse("Not found", { status: 404 });
  const url = request.nextUrl.clone();
  if (r.kind === "redirect") {
    const proto = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
    return NextResponse.redirect(`${proto}://${r.host}${url.pathname}${url.search}`);
  }
  url.pathname = r.path;
  return NextResponse.rewrite(url);
}

// API calls, Next internals and files (anything with a dot) are not pages.
export const config = { matcher: ["/((?!api/|_next/|.*\\..*).*)"] };
