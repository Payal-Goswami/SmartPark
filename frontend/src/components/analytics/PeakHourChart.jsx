import { useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { DAY_NAMES_SHORT } from '../../utils/formatters';

const HOUR_LABELS = Array.from({ length: 24 }, (_, h) => {
  if (h === 0) return '12am';
  if (h === 12) return '12pm';
  return h < 12 ? `${h}am` : `${h - 12}pm`;
});

export default function PeakHourChart({ analytics }) {
  const [selectedDay, setSelectedDay] = useState(() => {
    // Default to today's day-of-week (Monday = 0 convention, matching the API)
    const jsDay = new Date().getDay(); // Sunday = 0
    return (jsDay + 6) % 7;
  });

  if (!analytics.hasData) {
    return (
      <div className="rounded-card border border-primary-100 bg-white p-4 text-center text-sm text-primary-400">
        Not enough historical data yet to show peak hours for this lot.
      </div>
    );
  }

  const dayData = analytics.byDay.find((d) => d.dayIndex === selectedDay);
  const chartData = (dayData?.hours || [])
    .filter((h) => h.sampleCount > 0)
    .map((h) => ({
      hour: HOUR_LABELS[h.hour],
      occupancy: h.avgOccupancyPct,
      isPeak: h.isPeak,
    }));

  return (
    <div className="rounded-card border border-primary-100 bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-primary-900">Popular times</h3>
        <span className="text-xs text-primary-400">Avg {Math.round(analytics.averageOccupancyPct)}% busy</span>
      </div>

      <div className="mb-4 flex gap-1 overflow-x-auto">
        {DAY_NAMES_SHORT.map((day, index) => (
          <button
            key={day}
            onClick={() => setSelectedDay(index)}
            className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
              selectedDay === index ? 'bg-primary-900 text-white' : 'bg-primary-50 text-primary-500 hover:bg-primary-100'
            }`}
          >
            {day}
          </button>
        ))}
      </div>

      {chartData.length === 0 ? (
        <p className="py-8 text-center text-sm text-primary-400">No data for this day yet.</p>
      ) : (
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={chartData} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
            <XAxis
              dataKey="hour"
              tick={{ fontSize: 10, fill: '#94A3B8' }}
              axisLine={{ stroke: '#E2E8F0' }}
              tickLine={false}
              interval={Math.max(0, Math.floor(chartData.length / 6) - 1)}
            />
            <YAxis hide domain={[0, 100]} />
            <Tooltip
              cursor={{ fill: '#F1F5F9' }}
              contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }}
              formatter={(value) => [`${Math.round(value)}% busy`, '']}
              labelFormatter={(label) => label}
            />
            <Bar dataKey="occupancy" radius={[3, 3, 0, 0]}>
              {chartData.map((entry, index) => (
                <Cell key={index} fill={entry.isPeak ? '#2563EB' : '#CBD5E1'} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      )}

      <div className="mt-3 flex items-center gap-4 text-xs text-primary-400">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-accent" /> Peak hours
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-primary-300" /> Typical
        </span>
      </div>
    </div>
  );
}
