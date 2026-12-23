import { ServerGuard } from "@/components/auth/server-guard";
import { MessageLog } from "@/components/sections/shared-v2/comms";

export default function Page() {
  return (
    <>
      <ServerGuard module="settings" />
      <MessageLog />
    </>
  );
}
