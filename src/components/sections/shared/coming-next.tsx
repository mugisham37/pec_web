import { ArrowLeftIcon, SparklesIcon } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/blocks/states";
import { Button } from "@/components/ui/button";

/**
 * Placeholder for routes the nav links to but whose screen isn't designed yet (plan §1.1
 * "Designed next"), so no link 404s. Used by /audit-log, /settings, /settings/import, /profile.
 */
export function ComingNext({ title, description, back = { href: "/", label: "Back to My work" } }: { title: string; description?: string; back?: { href: string; label: string } }) {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-[24px] leading-tight font-semibold md:text-[30px]">{title}</h1>
      <div className="rounded-card border border-line bg-surface shadow-xs">
        <EmptyState
          icon={<SparklesIcon />}
          title="Designed next"
          description={description ?? `${title} is in the next design round. Everything else in PEC works today.`}
          action={
            <Button asChild variant="outline">
              <Link href={back.href}>
                <ArrowLeftIcon /> {back.label}
              </Link>
            </Button>
          }
        />
      </div>
    </div>
  );
}
