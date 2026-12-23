import { ServerGuard } from "@/components/auth/server-guard";
import { Duplicates } from "@/components/sections/shared-v2/people";

export default function Page() {
  return (
    <>
      <ServerGuard module="parties" />
      <Duplicates />
    </>
  );
}
