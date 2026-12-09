"use client";

import { Loader2, type LucideIcon } from "lucide-react";
import { cn } from "@/shared/lib/utils";

export type RowActionTone =
  | "neutral"
  | "success"
  | "danger"
  | "warning"
  | "info"
  | "purple";

const TONE_CLASS: Record<RowActionTone, string> = {
  neutral: "text-slate-300 hover:bg-white/10 hover:text-white",
  success: "text-emerald-400 hover:bg-emerald-500/10 hover:text-emerald-300",
  danger: "text-rose-400 hover:bg-rose-500/10 hover:text-rose-300",
  warning: "text-amber-400 hover:bg-amber-500/10 hover:text-amber-300",
  info: "text-sky-400 hover:bg-sky-500/10 hover:text-sky-300",
  purple: "text-purple-300 hover:bg-purple-500/10 hover:text-purple-200",
};

/**
 * Shared icon-only row action used by admin and merchant tables.
 * Keeps table actions compact and consistent: colour carries the intent,
 * the tooltip/aria-label carries the wording.
 */
export default function RowActionButton({
  icon: Icon,
  label,
  onClick,
  tone = "neutral",
  disabled = false,
  loading = false,
  className,
}: {
  icon: LucideIcon;
  label: string;
  onClick?: () => void;
  tone?: RowActionTone;
  disabled?: boolean;
  loading?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      title={label}
      aria-label={label}
      className={cn(
        "inline-flex cursor-pointer items-center justify-center rounded-lg p-1.5 transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        TONE_CLASS[tone],
        className,
      )}
    >
      {loading ? (
        <Loader2 size={15} className="animate-spin" />
      ) : (
        <Icon size={15} />
      )}
    </button>
  );
}
