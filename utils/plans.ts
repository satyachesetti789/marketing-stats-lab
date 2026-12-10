/** Canonical equal-budget 16-week schedules shared by Lab 02 and its tests. */

export const WEEKS = 16;
export const SPEND_UNIT_K = 5; // $k per unit
export const PLAN_TOTAL_UNITS = 32; // $160k per built-in plan

export interface AdPlan {
  id: 'burst' | 'pulse' | 'steady';
  label: string;
  description: string;
  spend: number[];
}

export const AD_PLANS: AdPlan[] = [
  {
    id: 'burst',
    label: 'Burst',
    description: '$40k for 4 weeks, then pause',
    spend: [8, 8, 8, 8, ...Array<number>(WEEKS - 4).fill(0)],
  },
  {
    id: 'pulse',
    label: 'Pulsing',
    description: '$20k for 2 weeks, 2 weeks off',
    spend: Array.from({ length: WEEKS / 4 }, () => [4, 4, 0, 0]).flat(),
  },
  {
    id: 'steady',
    label: 'Always-on',
    description: '$10k every week',
    spend: Array<number>(WEEKS).fill(2),
  },
];
