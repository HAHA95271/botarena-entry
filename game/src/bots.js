// Built-in reference bots. A bot is { id, name, blurb, bid(state) } where
// bid returns an integer bid or null to pass. All deterministic: Zufall-fix
// derives its randomness from the seed + order index, never Math.random().
import { seededRandom, COST_PER_UNIT } from './engine.js';

const clampBid = (want, order) => {
  const lo = order.cost + 1;
  if (lo > order.ceiling) return null;
  return Math.max(lo, Math.min(order.ceiling, Math.round(want)));
};

export const BOTS = [
  {
    id: 'sprint', name: 'Sprint', color: '#ff7847',
    blurb: 'Bids just above cost to win volume early, then fades.',
    bid({ order, ownCapacity }) {
      if (ownCapacity < order.size) return null;
      return clampBid(order.cost + 1 + (order.size >= 4 ? 1 : 0), order);
    },
  },
  {
    id: 'marge', name: 'Marge', color: '#ffd166',
    blurb: 'Bids for margin: only plays when the ceiling leaves real profit.',
    bid({ order, ownCapacity }) {
      if (ownCapacity < order.size) return null;
      const margin = order.ceiling - order.cost;
      if (margin < 6) return null;
      return clampBid(order.cost + Math.ceil(margin * 0.55), order);
    },
  },
  {
    id: 'taktik', name: 'Taktik', color: '#4cc9f0',
    blurb: 'Adapts to remaining capacity and orders left; spends late, hoards early.',
    bid({ order, ownCapacity, ordersLeft }) {
      if (ownCapacity < order.size) return null;
      const pressure = ownCapacity / Math.max(1, ordersLeft + 1); // capacity per remaining order
      const margin = order.ceiling - order.cost;
      if (margin <= 0) return null;
      if (pressure > 1.6) return clampBid(order.cost + 1, order); // must spend or waste it
      if (pressure < 0.55 && margin < 9) return null; // scarce: wait for fat orders
      const share = pressure > 1 ? 0.25 : 0.45;
      return clampBid(order.cost + Math.max(1, Math.ceil(margin * share)), order);
    },
  },
  {
    id: 'zufall', name: 'Zufall-fix', color: '#b388ff',
    blurb: 'Seeded pseudo-random bids across the whole valid range.',
    bid({ order, ownCapacity, seed, half }) {
      if (ownCapacity < order.size) return null;
      const rnd = seededRandom((seed ^ (half * 100003) ^ (order.index * 9176)) >>> 0);
      if (rnd() < 0.12) return null;
      return clampBid(order.cost + 1 + rnd() * (order.ceiling - order.cost - 1), order);
    },
  },
  {
    id: 'taktik-v2', name: 'Taktik v2', color: '#06d6a0',
    blurb: 'Taktik retuned: keener early on big orders, thriftier when scarce.',
    bid({ order, ownCapacity, ordersLeft }) {
      if (ownCapacity < order.size) return null;
      const pressure = ownCapacity / Math.max(1, ordersLeft + 1);
      const margin = order.ceiling - order.cost;
      if (margin <= 0) return null;
      if (pressure > 1.2) return clampBid(order.cost + 1, order);
      if (pressure < 0.6 && margin < 7) return null;
      const share = order.size >= 4 ? 0.5 : 0.62;
      return clampBid(order.cost + Math.max(1, Math.ceil(margin * share)), order);
    },
  },
  {
    id: 'wall', name: 'Wall', color: '#8ecae6',
    blurb: 'Patient sniper: passes small orders, strikes only size 4-5 with headroom.',
    bid({ order, ownCapacity, ordersLeft }) {
      if (ownCapacity < order.size) return null;
      if (order.size < 4 && ordersLeft > 6) return null;
      if (order.ceiling - order.cost < 5) return null;
      return clampBid(order.cost + 2, order);
    },
  },
  {
    id: 'apex', name: 'Apex', color: '#f72585',
    blurb: 'High-margin aggressive hunter that bids aggressively when margin is high and capacity is safe.',
    bid({ order, ownCapacity, ordersLeft }) {
      if (ownCapacity < order.size) return null;
      const margin = order.ceiling - order.cost;
      if (margin < 4) return null;
      const agg = margin > 10 ? 0.3 : 0.6;
      return clampBid(order.cost + Math.max(1, Math.ceil(margin * agg)), order);
    },
  },
  {
    id: 'tempo', name: 'Tempo', color: '#7209b7',
    blurb: 'Pacing strategist that hoards capacity early and strikes selectively based on order size and half.',
    bid({ order, ownCapacity, ordersLeft, half }) {
      if (ownCapacity < order.size) return null;
      if (half === 1 && ordersLeft > 18 && order.size < 3) return null;
      const margin = order.ceiling - order.cost;
      if (margin <= 2) return null;
      const factor = order.size >= 4 ? 0.4 : 0.7;
      return clampBid(order.cost + Math.max(1, Math.floor(margin * factor)), order);
    },
  },
];

export const botById = (id) => BOTS.find(b => b.id === id) || BOTS[0];
export { COST_PER_UNIT };
