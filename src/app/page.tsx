import { redirect } from "next/navigation";

// Redirect-only entry route: opt out of instant static-shell validation
export const instant = false;

export default function HomePage() {
  redirect("/dashboard");
}
