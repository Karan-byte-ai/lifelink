'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, TrendingUp } from 'lucide-react';
import type { DailyForecastPoint, ShortageAlert } from '@/lib/prediction';

export function BankPredictionPanel({
  chartData,
  alerts,
}: {
  chartData: DailyForecastPoint[];
  alerts: ShortageAlert[];
}) {
  return (
    <section className="rounded-3xl border border-red-100 bg-white p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-base font-bold text-zinc-900">
            <TrendingUp className="h-5 w-5 text-red-600" />
            AI 7-Day Demand &amp; Shortage Forecast (Weekday-Weighted Moving Avg)
          </h3>
          <p className="text-xs text-zinc-500">
            Computed from historical stock_log outflows for this Mumbai blood bank.
          </p>
        </div>
      </div>

      {alerts.length > 0 && (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {alerts.map((alert) => (
            <div
              key={alert.blood_group}
              className={`flex items-start gap-2 rounded-2xl border p-3 text-xs ${
                alert.severity === 'critical'
                  ? 'border-red-300 bg-red-50 text-red-900'
                  : 'border-amber-200 bg-amber-50 text-amber-900'
              }`}
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <div>
                <div className="font-extrabold">
                  {alert.blood_group} Shortage Alert
                </div>
                <div>
                  Current: <strong>{alert.currentUnits}u</strong> · 7d demand:{' '}
                  <strong>~{alert.projected7DayDemand}u</strong>
                </div>
                <div className="text-[11px] font-semibold">
                  {alert.daysUntilStockout === 0
                    ? 'Out of stock now'
                    : `Projected stockout in ~${alert.daysUntilStockout} day(s)`}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" />
            <XAxis dataKey="dayLabel" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} />
            <Tooltip />
            <Legend wrapperStyle={{ fontSize: '11px' }} />
            <Bar dataKey="O+" fill="#dc2626" radius={[4, 4, 0, 0]} />
            <Bar dataKey="B+" fill="#2563eb" radius={[4, 4, 0, 0]} />
            <Bar dataKey="A+" fill="#16a34a" radius={[4, 4, 0, 0]} />
            <Bar dataKey="O-" fill="#d97706" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
