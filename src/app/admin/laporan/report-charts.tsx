"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const majorColors = ["#16A34A", "#86EFAC"];

export function FunnelChart({
  data,
}: {
  data: { label: string; value: number }[];
}) {
  return (
    <div className="h-[280px] w-full">
      <ResponsiveContainer height="100%" width="100%">
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 8, right: 24, bottom: 8, left: 8 }}
        >
          <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" horizontal={false} />
          <XAxis allowDecimals={false} axisLine={false} hide type="number" />
          <YAxis
            axisLine={false}
            dataKey="label"
            tick={{ fill: "#64748B", fontSize: 12 }}
            tickLine={false}
            type="category"
            width={122}
          />
          <Tooltip
            contentStyle={{
              border: "1px solid #E2E8F0",
              borderRadius: 12,
              fontSize: 12,
            }}
            formatter={(value) => [value ?? 0, "Siswa"]}
          />
          <Bar
            dataKey="value"
            fill="#16A34A"
            label={{ position: "right", fill: "#0F172A", fontSize: 12 }}
            maxBarSize={28}
            radius={[0, 7, 7, 0]}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function MajorChart({
  data,
}: {
  data: { code: string; name: string; count: number; percentage: number }[];
}) {
  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row">
      <div className="h-48 w-48 shrink-0">
        <ResponsiveContainer height="100%" width="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="count"
              innerRadius={56}
              outerRadius={84}
              paddingAngle={2}
              stroke="none"
            >
              {data.map((major, index) => (
                <Cell fill={majorColors[index % majorColors.length]} key={major.code} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{
                border: "1px solid #E2E8F0",
                borderRadius: 12,
                fontSize: 12,
              }}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div className="w-full space-y-4">
        {data.map((major, index) => (
          <div key={major.code}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-semibold text-ink">
                  <span
                    className="mr-2 inline-block size-2 rounded-full align-middle"
                    style={{ backgroundColor: majorColors[index % majorColors.length] }}
                  />
                  {major.code} · {major.count}
                </p>
                <p className="mt-1 text-xs text-muted">{major.name}</p>
              </div>
              <p className="font-semibold text-ink">
                {major.percentage.toLocaleString("id-ID", {
                  minimumFractionDigits: 1,
                  maximumFractionDigits: 1,
                })}
                %
              </p>
            </div>
            <div aria-hidden="true" className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-green"
                style={{ width: `${major.percentage}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
