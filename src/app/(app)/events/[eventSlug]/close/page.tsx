import { redirect } from "next/navigation";

export default async function Page(props: PageProps<"/events/[eventSlug]/close">) {
  const { eventSlug } = await props.params;
  redirect(`/events/${eventSlug}/report`);
}

export const instant = false;
