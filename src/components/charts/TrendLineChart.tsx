"use client";

import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { useTranslation } from "@/hooks";
import { formatNumber } from "@/shared/lib/utils";

interface Props {
  data: Array<Record<string, string | number>>;
  xKey: string;
  yKey: string;
  color?: string;
  height?: number;
  yFormatter?: (value: number) => string;
  theme?: "light" | "dark";
}

export default function TrendLineChart({
  data,
  xKey,
  yKey,
  color = "#2563eb",
  height = 280,
  yFormatter,
  theme = "light",
}: Props) {
  const { locale } = useTranslation();
  const dark = theme === "dark";
  const axisColor = dark ? "#94a3b8" : "#6b7280";
  const gridColor = dark ? "rgba(148,163,184,0.18)" : "#e5e7eb";
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 20, left: 0, bottom: 8 }}>
        <CartesianGrid stroke={gridColor} strokeDasharray="3 3" />
        <XAxis dataKey={xKey} stroke={axisColor} fontSize={12} />
        <YAxis
          stroke={axisColor}
          fontSize={12}
          tickFormatter={yFormatter}
          width={yFormatter ? 140 : 50}
        />
        <Tooltip
          formatter={(value) => {
            const num = typeof value === "number" ? value : Number(value);
            if (Number.isNaN(num)) return String(value);
            return yFormatter ? yFormatter(num) : formatNumber(num, locale);
          }}
          contentStyle={{
            borderRadius: 8,
            borderColor: dark ? "#4c1d95" : "#e5e7eb",
            backgroundColor: dark ? "#1e1b3a" : "#ffffff",
            color: dark ? "#f8fafc" : "#111827",
          }}
        />
        <Line
          type="monotone"
          dataKey={yKey}
          stroke={color}
          strokeWidth={2}
          dot={{ r: 3 }}
          activeDot={{ r: 5 }}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
