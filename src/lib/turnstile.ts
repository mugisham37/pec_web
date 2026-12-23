/** Cloudflare Turnstile, invisible unless it needs a click. Without a site key the API's simulator accepts. */
const SITE_KEY = typeof process === "undefined" ? undefined : process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
const SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

type Turnstile = {
  render: (el: HTMLElement, options: Record<string, unknown>) => string;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

let loading: Promise<Turnstile> | undefined;
const load = () =>
  (loading ??= new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SRC;
    script.onload = () => resolve(window.turnstile!);
    script.onerror = () => {
      loading = undefined;
      reject(new Error("We couldn't load the safety check. Check your connection and try again."));
    };
    document.head.append(script);
  }));

/** A fresh single-use token, or undefined when Turnstile is off. */
export async function botToken(): Promise<string | undefined> {
  if (!SITE_KEY || typeof document === "undefined") return undefined;
  const turnstile = await load();
  const box = document.createElement("div");
  box.style.cssText = "position:fixed;bottom:16px;right:16px;z-index:100";
  document.body.append(box);
  let id: string | undefined;
  try {
    return await new Promise<string>((resolve, reject) => {
      id = turnstile.render(box, {
        sitekey: SITE_KEY,
        appearance: "interaction-only",
        callback: resolve,
        "error-callback": () => reject(new Error("The safety check failed. Try again.")),
      });
    });
  } finally {
    if (id) turnstile.remove(id);
    box.remove();
  }
}
