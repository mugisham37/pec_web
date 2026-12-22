import { NotFoundPage } from "@/components/shell/route-states";

/** 404 outside the shell (sign-in family, print). Inside (app) the shell's own not-found renders. */
export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center bg-canvas px-4">
      <NotFoundPage shell={false} />
    </main>
  );
}
