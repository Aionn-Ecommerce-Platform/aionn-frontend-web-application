"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Search } from "lucide-react";
import { useTranslation } from "@/hooks";

interface Props {
  mobileOpen: boolean;
  sellHref?: string | null;
  onCloseMobile: () => void;
}

export default function HeaderNavigation({
  mobileOpen,
  sellHref,
  onCloseMobile,
}: Props) {
  const { t } = useTranslation();
  const primaryLinks = [
    { href: "/products", label: t("nav.allProducts") },
    { href: "/categories", label: t("nav.categories") },
    { href: "/promotions", label: t("nav.promotions") },
    { href: "/flash-sales", label: t("nav.flashSales") },
    { href: "/merchants", label: t("nav.shops") },
  ];
  const mobileLinks = [
    ...primaryLinks,
    { href: "/feedback", label: t("common.feedback") },
    { href: "/contact", label: t("common.contactUs") },
    ...(sellHref
      ? [{ href: sellHref, label: t("common.sellOnAionn") }]
      : []),
  ];

  return (
    <>
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="md:hidden overflow-hidden"
          >
            <div className="pb-4 space-y-3">
              <div className="relative">
                <Search
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-950"
                  size={18}
                />
                <input
                  placeholder={t("common.search")}
                  className="w-full pl-10 pr-4 py-2.5 rounded-full border border-gray-950 bg-white text-gray-900 text-sm placeholder:font-thin focus:ring-2 focus:ring-gray-300 focus:outline-none"
                />
              </div>
              <nav className="space-y-1">
                {mobileLinks.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className="block px-4 py-2.5 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-100 hover:text-gray-900 transition-colors"
                    onClick={onCloseMobile}
                  >
                    {link.label}
                  </Link>
                ))}
              </nav>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="hidden md:block">
        <div>
          <nav className="flex items-center gap-8 h-10 text-sm">
            {primaryLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="text-gray-600 hover:text-gray-950 font-medium transition-colors relative group py-2"
              >
                {link.label}
                <span className="absolute bottom-0 left-0 w-0 h-0.5 bg-gray-900 group-hover:w-full transition-all duration-200" />
              </Link>
            ))}
          </nav>
        </div>
      </div>
    </>
  );
}
