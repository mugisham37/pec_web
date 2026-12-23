import type { Metadata } from "next";
import { DesignSystem } from "@/components/site/design-system";
import { serifDisplay } from "@/lib/fonts";

export const metadata: Metadata = { title: "Design system" };

/** S66. */
export default function Page() {
  return (
    <div className={serifDisplay.variable}>
      <DesignSystem />
    </div>
  );
}
