import { redirect } from "next/navigation";

/** Legacy route: linked AI apps now live inside the AI agent account page. */
export default function AccountLinkedAppsPage() {
  redirect("/account/agent-identities#linked-apps");
}
