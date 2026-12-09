"use client";

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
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
  colors?: string[];
  height?: number;
  horizontal?: boolean;
  yFormatter?: (value: number) => string;
  theme?: "light" | "dark";
}

export default function SimpleBarChart({
  data,
  xKey,
  yKey,
  color = "#7c3aed",
  colors,
  height = 280,
  horizontal = false,
  yFormatter,
  theme = "light",
}: Props) {
  const { locale } = useTranslation();
  const dark = theme === "dark";
  const axisColor = dark ? "#94a3b8" : "#6b7280";
  const gridColor = dark ? "rgba(148,163,184,0.18)" : "#e5e7eb";
  const tooltipStyle = {
    borderRadius: 8,
    borderColor: dark ? "#4c1d95" : "#e5e7eb",
    backgroundColor: dark ? "#1e1b3a" : "#ffffff",
    color: dark ? "#f8fafc" : "#111827",
  };
  const barCells = data.map((entry, index) => (
    <Cell key={`cell-${index}`} fill={colors?.[index] ?? color} />
  ));

  if (horizontal) {
    return (
      <ResponsiveContainer width="100%" height={height}>
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 8, right: 24, left: 24, bottom: 8 }}
        >
          <CartesianGrid stroke={gridColor} strokeDasharray="3 3" />
          <XAxis
            type="number"
            stroke={axisColor}
            fontSize={12}
            tickFormatter={yFormatter}
          />
          <YAxis
            type="category"
            dataKey={xKey}
            stroke={axisColor}
            fontSize={12}
            width={120}
          />
          <Tooltip
            formatter={(value) => {
              const num = typeof value === "number" ? value : Number(value);
              if (Number.isNaN(num)) return String(value);
              return yFormatter ? yFormatter(num) : formatNumber(num, locale);
            }}
            contentStyle={tooltipStyle}
          />
          <Bar dataKey={yKey} radius={[0, 4, 4, 0]}>
            {barCells}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    );
  }
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 24, left: 8, bottom: 8 }}>
        <CartesianGrid stroke={gridColor} strokeDasharray="3 3" />
        <XAxis dataKey={xKey} stroke={axisColor} fontSize={12} />
        <YAxis
          stroke={axisColor}
          fontSize={12}
          tickFormatter={yFormatter}
          width={yFormatter ? 80 : 50}
        />
        <Tooltip
          formatter={(value) => {
            const num = typeof value === "number" ? value : Number(value);
            if (Number.isNaN(num)) return String(value);
            return yFormatter ? yFormatter(num) : formatNumber(num, locale);
          }}
          contentStyle={tooltipStyle}
        />
        <Bar dataKey={yKey} radius={[4, 4, 0, 0]}>
          {barCells}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
