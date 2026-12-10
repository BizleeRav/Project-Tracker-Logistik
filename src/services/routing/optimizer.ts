import { haversineKm } from '../../lib/format';
import type { CustomerStop, Warehouse } from '../../types/logistics';

function routeTotalDistance(
  warehouse: Warehouse,
  order: CustomerStop[],
  returnToWarehouse: boolean
): number {
  if (order.length === 0) return 0;
  let total = haversineKm(warehouse, order[0]);
  for (let i = 0; i < order.length - 1; i++) {
    total += haversineKm(order[i], order[i + 1]);
  }
  if (returnToWarehouse) {
    total += haversineKm(order[order.length - 1], warehouse);
  }
  return total;
}

/**
 * Deterministic Nearest-Neighbor + 2-opt optimizer on Haversine distance.
 * Used when HERE Routing API is selected with optimizeOrder=true (to keep usage to 1 API call)
 * or as an instant pre-ordering helper.
 */
export function optimizeStopOrder(
  warehouse: Warehouse,
  stops: CustomerStop[],
  returnToWarehouse: boolean
): CustomerStop[] {
  if (stops.length <= 1) return [...stops];

  const remaining = [...stops];
  const ordered: CustomerStop[] = [];
  let current: { lat: number; lng: number } = warehouse;

  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = haversineKm(current, remaining[i]);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    const next = remaining.splice(bestIdx, 1)[0];
    ordered.push(next);
    current = next;
  }

  // 2-opt local refinement
  let improved = true;
  let bestDist = routeTotalDistance(warehouse, ordered, returnToWarehouse);

  while (improved) {
    improved = false;
    for (let i = 0; i < ordered.length - 1; i++) {
      for (let k = i + 1; k < ordered.length; k++) {
        const candidate = [
          ...ordered.slice(0, i),
          ...ordered.slice(i, k + 1).reverse(),
          ...ordered.slice(k + 1),
        ];
        const candidateDist = routeTotalDistance(warehouse, candidate, returnToWarehouse);
        if (candidateDist + 1e-6 < bestDist) {
          ordered.splice(0, ordered.length, ...candidate);
          bestDist = candidateDist;
          improved = true;
        }
      }
    }
  }

  return ordered;
}

