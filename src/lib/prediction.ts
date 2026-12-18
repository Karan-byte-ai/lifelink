import { ALL_BLOOD_GROUPS } from '@/lib/blood';
import type { BloodGroup } from '@/types/database';

export interface StockLogInput {
  blood_group: BloodGroup;
  delta: number;
  created_at: string;
}

export interface StockInput {
  blood_group: BloodGroup;
  units: number;
}

export interface DailyForecastPoint {
  dayLabel: string;
  date: string;
  'A+': number;
  'A-': number;
  'B+': number;
  'B-': number;
  'AB+': number;
  'AB-': number;
  'O+': number;
  'O-': number;
}

export interface ShortageAlert {
  blood_group: BloodGroup;
  currentUnits: number;
  projected7DayDemand: number;
  daysUntilStockout: number | null;
  severity: 'critical' | 'warning';
}

const WEEKDAY_WEIGHTS: Record<number, number> = {
  0: 0.65, // Sun
  1: 1.15, // Mon
  2: 1.15, // Tue
  3: 1.15, // Wed
  4: 1.15, // Thu
  5: 1.15, // Fri
  6: 0.85, // Sat
};

/**
 * Moving average with weekday weighting over historical stock_log outflows
 * to forecast the next 7 days of demand and shortage alerts per blood group.
 */
export function computeSevenDayForecast(
  logs: StockLogInput[],
  currentStock: StockInput[],
  referenceDate = new Date()
): {
  chartData: DailyForecastPoint[];
  alerts: ShortageAlert[];
} {
  // Compute baseline daily outflow moving average per blood group (normalized by weekday weight)
  const dailyOutflowByGroup: Record<BloodGroup, Map<string, number>> = {
    'A+': new Map(),
    'A-': new Map(),
    'B+': new Map(),
    'B-': new Map(),
    'AB+': new Map(),
    'AB-': new Map(),
    'O+': new Map(),
    'O-': new Map(),
  };

  for (const log of logs) {
    if (log.delta >= 0) continue; // outflow only
    const dateKey = log.created_at.slice(0, 10);
    const map = dailyOutflowByGroup[log.blood_group];
    if (!map) continue;
    map.set(dateKey, (map.get(dateKey) ?? 0) + Math.abs(log.delta));
  }

  const baseDailyRate: Record<BloodGroup, number> = {
    'A+': 0,
    'A-': 0,
    'B+': 0,
    'B-': 0,
    'AB+': 0,
    'AB-': 0,
    'O+': 0,
    'O-': 0,
  };

  for (const grp of ALL_BLOOD_GROUPS) {
    const entries = Array.from(dailyOutflowByGroup[grp].entries());
    if (entries.length === 0) {
      baseDailyRate[grp] = ['O+', 'B+', 'A+'].includes(grp) ? 1.8 : 0.6;
      continue;
    }
    let weightedSum = 0;
    let weightTotal = 0;
    for (const [dateStr, unitsOut] of entries) {
      const dow = new Date(dateStr).getDay();
      const w = WEEKDAY_WEIGHTS[dow] ?? 1;
      weightedSum += unitsOut / w;
      weightTotal += 1;
    }
    baseDailyRate[grp] = Math.max(0.3, weightedSum / Math.max(1, weightTotal));
  }

  const stockMap: Record<BloodGroup, number> = {
    'A+': 0,
    'A-': 0,
    'B+': 0,
    'B-': 0,
    'AB+': 0,
    'AB-': 0,
    'O+': 0,
    'O-': 0,
  };
  for (const s of currentStock) {
    stockMap[s.blood_group] = s.units;
  }

  const chartData: DailyForecastPoint[] = [];
  const cumulativeDemand: Record<BloodGroup, number> = {
    'A+': 0,
    'A-': 0,
    'B+': 0,
    'B-': 0,
    'AB+': 0,
    'AB-': 0,
    'O+': 0,
    'O-': 0,
  };
  const stockoutDay: Record<BloodGroup, number | null> = {
    'A+': null,
    'A-': null,
    'B+': null,
    'B-': null,
    'AB+': null,
    'AB-': null,
    'O+': null,
    'O-': null,
  };

  for (let d = 1; d <= 7; d++) {
    const dt = new Date(referenceDate.getTime() + d * 86400000);
    const dow = dt.getDay();
    const weight = WEEKDAY_WEIGHTS[dow] ?? 1;
    const dayLabel = dt.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' });
    const dateStr = dt.toISOString().split('T')[0];

    const point: DailyForecastPoint = {
      dayLabel,
      date: dateStr,
      'A+': 0,
      'A-': 0,
      'B+': 0,
      'B-': 0,
      'AB+': 0,
      'AB-': 0,
      'O+': 0,
      'O-': 0,
    };

    for (const grp of ALL_BLOOD_GROUPS) {
      const demand = Math.round(baseDailyRate[grp] * weight * 10) / 10;
      point[grp] = demand;
      cumulativeDemand[grp] += demand;
      if (stockoutDay[grp] === null && cumulativeDemand[grp] >= stockMap[grp]) {
        stockoutDay[grp] = d;
      }
    }

    chartData.push(point);
  }

  const alerts: ShortageAlert[] = ALL_BLOOD_GROUPS.flatMap((grp) => {
    const currentUnits = stockMap[grp];
    const proj = Math.round(cumulativeDemand[grp]);
    const days = stockoutDay[grp];
    if (currentUnits === 0 || (days !== null && days <= 5)) {
      return [
        {
          blood_group: grp,
          currentUnits,
          projected7DayDemand: proj,
          daysUntilStockout: currentUnits === 0 ? 0 : days,
          severity: currentUnits === 0 || (days !== null && days <= 2) ? 'critical' : 'warning',
        },
      ];
    }
    return [];
  });

  return { chartData, alerts };
}
