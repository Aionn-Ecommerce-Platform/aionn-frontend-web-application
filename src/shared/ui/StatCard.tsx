import type { ElementType } from "react";

const COLOR_CLASS = {
  blue: "text-blue-600",
  green: "text-green-600",
  purple: "text-purple-600",
  orange: "text-orange-600",
  red: "text-red-600",
} as const;

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: ElementType;
  color?: keyof typeof COLOR_CLASS;
}

export default function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  color = "blue",
}: StatCardProps) {
  return (
    <div className="bg-white rounded-md border border-gray-400 p-5">
      <div
        className={`inline-flex p-2.5 rounded-md mb-3 ${COLOR_CLASS[color]}`}
      >
        <Icon size={20} />
      </div>
      <h3 className="text-2xl font-bold text-gray-900 mb-1">{value}</h3>
      <p className="text-sm text-gray-600">{title}</p>
      {subtitle && <p className="text-xs text-gray-500 mt-1">{subtitle}</p>}
    </div>
  );
}
