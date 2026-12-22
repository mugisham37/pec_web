import { redirect } from "next/navigation";

/** `/profile` opens Profile & security (user menu "Profile" lands here). */
export default function Page() {
  redirect("/profile/security");
}
