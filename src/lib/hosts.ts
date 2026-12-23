/** Which of the three front doors a request came in through, and where its path really lives. */
export type Hosts = { site: string; admin: string };
export type Route = { kind: "next" } | { kind: "rewrite"; path: string } | { kind: "redirect"; host: string; path?: string } | { kind: "404" };

const under = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

/** Any host that is neither the site nor the admin host is the staff console. */
export function route(host: string, path: string, hosts: Hosts): Route {
  const h = host.toLowerCase();
  const suffix = path === "/" ? "" : path;
  // The contractor field screen signs in with the account session, so it lives with the account.
  if (h === hosts.site) return under(path, "/account") || under(path, "/field/contractor") ? { kind: "next" } : { kind: "rewrite", path: `/site${suffix}` };
  if (h === hosts.admin) return { kind: "rewrite", path: `/admin${suffix}` };
  if (under(path, "/site") || under(path, "/admin")) return { kind: "404" };
  // A platform owner who signs in on the console belongs on the admin host.
  if (under(path, "/platform")) return { kind: "redirect", host: hosts.admin, path: "/" };
  if (under(path, "/account") || under(path, "/field/contractor")) return { kind: "redirect", host: hosts.site };
  return { kind: "next" };
}

/** The URL the visitor sees: server renders see the rewritten path, the browser does not. */
export const publicPath = (pathname: string) => pathname.replace(/^\/(site|admin)(?=\/|$)/, "") || "/";
