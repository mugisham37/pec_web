import Link from "next/link";
import { NotFoundState } from "@/components/blocks/states";
import { Button } from "@/components/ui/button";

/** S71. */
export default function NotFound() {
  return (
    <NotFoundState
      title="This page doesn't exist"
      description="The link may be old. Start again from the home page."
      action={
        <Button asChild>
          <Link href="/">Home</Link>
        </Button>
      }
    />
  );
}
