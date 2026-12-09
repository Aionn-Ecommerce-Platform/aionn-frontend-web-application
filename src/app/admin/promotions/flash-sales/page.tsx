import { redirect } from "next/navigation";

export default function AdminFlashSalesRedirectPage() {
  redirect("/admin/promotions/campaigns?tab=flash-sales");
}
