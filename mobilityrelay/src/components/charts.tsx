'use client';

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

/**
 * Chart wrappers. Every chart is decorative-plus: the same numbers are always
 * available as text or a table next to it (screen readers skip the SVG).
 * Two series colors only: muted grey for first-come, accent for MobilityRelay.
 */
export const SERIES = {
  fcfs: 'rgb(var(--ink-3))',
  opt: 'rgb(var(--accent))',
  demand: 'rgb(var(--info))',
};

const axis = { fontSize: 12, fill: 'rgb(var(--ink-2))' };

export function GroupedBars({
  data,
  keys,
  height = 240,
  label,
  layout = 'horizontal',
}: {
  data: Record<string, string | number>[];
  keys: { key: string; name: string; color: string }[];
  height?: number;
  label: string;
  layout?: 'horizontal' | 'vertical';
}) {
  return (
    <div role="img" aria-label={label} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout={layout} margin={{ top: 8, right: 12, bottom: 4, left: layout === 'vertical' ? 8 : -12 }} barCategoryGap="22%">
          <CartesianGrid stroke="rgb(var(--line))" strokeDasharray="3 3" vertical={layout === 'vertical'} horizontal={layout === 'horizontal'} />
          {layout === 'horizontal' ? (
            <>
              <XAxis dataKey="name" tick={axis} tickLine={false} axisLine={{ stroke: 'rgb(var(--line))' }} interval={0} />
              <YAxis tick={axis} tickLine={false} axisLine={false} allowDecimals={false} />
            </>
          ) : (
            <>
              <XAxis type="number" tick={axis} tickLine={false} axisLine={false} allowDecimals={false} />
              <YAxis type="category" dataKey="name" tick={axis} tickLine={false} axisLine={false} width={120} />
            </>
          )}
          <Tooltip
            cursor={{ fill: 'rgb(var(--sunken))' }}
            contentStyle={{ background: 'rgb(var(--surface))', border: '1px solid rgb(var(--line))', borderRadius: 6, fontSize: 13, color: 'rgb(var(--ink))' }}
            labelStyle={{ color: 'rgb(var(--ink))', fontWeight: 700 }}
          />
          <Legend wrapperStyle={{ fontSize: 12, color: 'rgb(var(--ink-2))' }} iconType="square" />
          {keys.map((k) => (
            <Bar key={k.key} dataKey={k.key} name={k.name} fill={k.color} radius={[2, 2, 0, 0]} isAnimationActive={false} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
