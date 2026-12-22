import { SearchIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { InputGroup, InputGroupAddon, InputGroupInput } from "./input-group";
import { Kbd } from "./kbd";

/** Search box with magnifier and optional key hint ("/", "Ctrl K"). */
export function SearchInput({
  shortcut,
  className,
  ...props
}: ComponentProps<typeof InputGroupInput> & { shortcut?: string }) {
  return (
    <InputGroup className={cn("bg-surface", className)}>
      <InputGroupAddon>
        <SearchIcon className="text-ink-5" />
      </InputGroupAddon>
      <InputGroupInput type="search" {...props} />
      {shortcut ? (
        <InputGroupAddon align="inline-end">
          <Kbd>{shortcut}</Kbd>
        </InputGroupAddon>
      ) : null}
    </InputGroup>
  );
}
