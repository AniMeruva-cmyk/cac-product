import type { EngineItem, EngineRequest } from '@/lib/engine/types';

/**
 * The five-item, six-person example from the original prototype's landing
 * page (fictional). Under first-come-first-served the earliest requests take
 * items that were the only fit for someone later in line.
 */
export const EXAMPLE_ITEMS: (EngineItem & { label: string })[] = [
  { id: 'T-01', type: 'Manual wheelchair', seatWidth: 18, weightLimit: 300, region: 'Matthews', eligible: true, label: 'Manual wheelchair, 18"' },
  { id: 'T-02', type: 'Transport chair', seatWidth: 18, weightLimit: 300, region: 'Huntersville', eligible: true, label: 'Transport chair, 18"' },
  { id: 'T-03', type: 'Rollator', seatWidth: null, weightLimit: 350, region: 'Monroe', eligible: true, brakesChecked: true, label: 'Rollator' },
  { id: 'T-04', type: 'Walker', seatWidth: null, weightLimit: 300, region: 'Concord', eligible: true, label: 'Walker' },
  { id: 'T-05', type: 'Manual wheelchair', seatWidth: 20, weightLimit: 350, region: 'Gastonia', eligible: true, label: 'Manual wheelchair, 20"' },
];

export const EXAMPLE_REQUESTS: (EngineRequest & { who: string; note: string })[] = [
  { id: 'R-01', who: 'D.P.', accepts: ['Manual wheelchair', 'Transport chair'], seatWidth: 18, weight: 180, urgency: 1, waitingDays: 20, region: 'Mint Hill', open: true, note: 'any chair, 18"' },
  { id: 'R-02', who: 'L.W.', accepts: ['Manual wheelchair'], seatWidth: 17, weight: 210, urgency: 3, waitingDays: 16, region: 'Indian Trail', open: true, note: 'self-propel, 17"' },
  { id: 'R-03', who: 'M.K.', accepts: ['Walker', 'Rollator'], seatWidth: null, weight: 200, urgency: 1, waitingDays: 14, region: 'Monroe', open: true, note: 'walker or rollator' },
  { id: 'R-04', who: 'G.T.', accepts: ['Rollator', 'Walker'], seatWidth: null, weight: 320, urgency: 2, waitingDays: 11, region: 'Charlotte', open: true, note: 'needs 320 lb rating' },
  { id: 'R-05', who: 'S.A.', accepts: ['Manual wheelchair', 'Transport chair'], seatWidth: 20, weight: 260, urgency: 2, waitingDays: 9, region: 'Kannapolis', open: true, note: 'any chair, 20"' },
  { id: 'R-06', who: 'B.N.', accepts: ['Transport chair', 'Manual wheelchair'], seatWidth: 18, weight: 150, urgency: 1, waitingDays: 3, region: 'Waxhaw', open: true, note: 'any chair, 18"' },
];
