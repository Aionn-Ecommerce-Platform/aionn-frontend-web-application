"use client";

import Link from "next/link";
import { ShieldX } from "lucide-react";
import StateView from "@/shared/ui/StateView";
import { useTranslation } from "@/hooks";

export default function AccessDenied({
  homeHref = "/",
}: {
  homeHref?: string;
}) {
  const { t } = useTranslation();

  return (
    <div className="mx-auto flex min-h-[60vh] w-full max-w-3xl items-center justify-center px-4 text-gray-900">
      <div className="w-full rounded-2xl border border-gray-200 bg-white px-6 py-10 shadow-sm">
        <StateView
          icon={ShieldX}
          eyebrow="403"
          title={t("common.accessDeniedTitle")}
          description={t("common.accessDenied")}
          action={
            <Link
              href={homeHref}
              className="inline-flex items-center rounded-xl bg-purple-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-purple-700"
            >
              {t("common.backHome")}
            </Link>
          }
        />
      </div>
    </div>
  );
}
