// BotArena duel engine: sealed-bid delivery orders, fully deterministic.
// A duel = 30 orders played twice with seats swapped. Each bot starts each
// playing with 24 capacity. Cost is 3 points per capacity unit. A valid bid is
// an integer above cost, at or below the ceiling, with enough capacity left.
// Lowest valid bid wins; equal bids go to the fixed seat priority (Seat A).
// Winner spends the capacity and earns bid - cost. Higher total wins.

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const SEAT_PRIORITY = 'A'; // fixed tie-break, shown in the UI

/** mulberry32: small seeded PRNG, same seed -> same stream everywhere. */
export function seededRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The 30 orders for a seed: size 1-5, ceiling 8-28 (always above cost for some sizes). */
export function generateOrders(seed) {
  const rnd = seededRandom(seed);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    const size = 1 + Math.floor(rnd() * 5);
    const ceiling = 8 + Math.floor(rnd() * 21);
    orders.push({ index: i + 1, size, ceiling, cost: size * COST_PER_UNIT });
  }
  return orders;
}

export function isValidBid(bid, order, capacityLeft) {
  return Number.isInteger(bid) && bid > order.cost && bid <= order.ceiling && capacityLeft >= order.size;
}

/**
 * Play one playing (30 orders). botA/botB are functions(state) -> bid | null (pass).
 * state = { order, ordersLeft, ownCapacity, ownScore, seat, history }
 * Returns per-order records with both bids, winner, reason, capacity and score after.
 */
export function playHalf(orders, botA, botB, seed, half) {
  const cap = { A: START_CAPACITY, B: START_CAPACITY };
  const score = { A: 0, B: 0 };
  const records = [];
  const history = [];
  for (const order of orders) {
    const mkState = (seat) => ({
      seed, half, order, ordersLeft: ORDERS_PER_DUEL - order.index,
      ownCapacity: cap[seat], ownScore: score[seat], seat,
      history: history.slice(),
    });
    const rawA = botA(mkState('A'));
    const rawB = botB(mkState('B'));
    const bidA = rawA === null || rawA === undefined ? null : Math.trunc(rawA);
    const bidB = rawB === null || rawB === undefined ? null : Math.trunc(rawB);
    const okA = isValidBid(bidA, order, cap.A);
    const okB = isValidBid(bidB, order, cap.B);
    let winner = null; let reason;
    if (okA && okB) {
      if (bidA < bidB) { winner = 'A'; reason = `A bid lower (${bidA} < ${bidB})`; }
      else if (bidB < bidA) { winner = 'B'; reason = `B bid lower (${bidB} < ${bidA})`; }
      else { winner = SEAT_PRIORITY; reason = `Equal bids at ${bidA} — fixed seat priority gives it to Seat ${SEAT_PRIORITY}`; }
    } else if (okA) { winner = 'A'; reason = bidB === null ? 'B passed' : `B's bid ${bidB} was invalid`; }
    else if (okB) { winner = 'B'; reason = bidA === null ? 'A passed' : `A's bid ${bidA} was invalid`; }
    else reason = 'No valid bid — order goes to nobody';
    let earned = 0;
    if (winner) {
      const bid = winner === 'A' ? bidA : bidB;
      earned = bid - order.cost;
      cap[winner] -= order.size;
      score[winner] += earned;
    }
    const rec = {
      half, index: order.index, size: order.size, ceiling: order.ceiling, cost: order.cost,
      bidA, bidB, validA: okA, validB: okB, winner, earned, reason,
      capA: cap.A, capB: cap.B, scoreA: score.A, scoreB: score.B,
    };
    records.push(rec); history.push(rec);
  }
  return { records, scoreA: score.A, scoreB: score.B, capA: cap.A, capB: cap.B };
}

/** Full duel: same orders twice, seats swapped. botX/botY are bot objects {id,name,bid}. */
export function runDuel(botX, botY, seed) {
  const orders = generateOrders(seed);
  const h1 = playHalf(orders, botX.bid, botY.bid, seed, 1); // X in seat A
  const h2 = playHalf(orders, botY.bid, botX.bid, seed, 2); // Y in seat A (swapped)
  const totalX = h1.scoreA + h2.scoreB;
  const totalY = h1.scoreB + h2.scoreA;
  const log = {
    game: 'BotArena', discipline: 'sealed-bid-delivery', seed,
    botX: botX.id, botY: botY.id, seatPriority: SEAT_PRIORITY,
    orders, halves: [h1, h2], totalX, totalY,
    winner: totalX > totalY ? botX.id : totalY > totalX ? botY.id : 'draw',
  };
  log.hash = hashLog(log);
  return log;
}

/** Short stable hash (FNV-1a over canonical JSON) shown on replay. */
export function hashLog(log) {
  const { hash, ...rest } = log;
  const s = JSON.stringify(rest);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** Round-robin league: every pair, both seat orders are inside runDuel; seeds fixed. */
export function runLeague(bots, seeds = [11, 42, 97]) {
  const table = new Map(bots.map(b => [b.id, { id: b.id, name: b.name, w: 0, d: 0, l: 0, pts: 0, scoreSum: 0, games: 0 }]));
  const duels = [];
  for (let i = 0; i < bots.length; i++) for (let j = i + 1; j < bots.length; j++) {
    for (const seed of seeds) {
      const log = runDuel(bots[i], bots[j], seed);
      duels.push(log);
      const a = table.get(bots[i].id), b = table.get(bots[j].id);
      a.games++; b.games++; a.scoreSum += log.totalX; b.scoreSum += log.totalY;
      if (log.winner === 'draw') { a.d++; b.d++; a.pts++; b.pts++; }
      else if (log.winner === bots[i].id) { a.w++; b.l++; a.pts += 3; }
      else { b.w++; a.l++; b.pts += 3; }
    }
  }
  const rows = [...table.values()].map(r => ({ ...r, avg: +(r.scoreSum / r.games).toFixed(1) }))
    .sort((x, y) => y.pts - x.pts || y.avg - x.avg);
  return { rows, duels };
}

/** Version comparison: X and Y vs same opponents on same seeds; list changed orders. */
export function compareVersions(botX, botY, opponents, seeds = [7, 42, 123]) {
  const perOpponent = [];
  const changed = [];
  let diffTotal = 0;
  for (const opp of opponents) {
    let xScore = 0, yScore = 0;
    for (const seed of seeds) {
      const lx = runDuel(botX, opp, seed);
      const ly = runDuel(botY, opp, seed);
      xScore += lx.totalX; yScore += ly.totalX;
      for (let h = 0; h < 2; h++) for (let i = 0; i < ORDERS_PER_DUEL; i++) {
        const rx = lx.halves[h].records[i], ry = ly.halves[h].records[i];
        const wx = rx.winner === null ? '-' : (h === 0 ? (rx.winner === 'A' ? 'X' : 'opp') : (rx.winner === 'B' ? 'X' : 'opp'));
        const wy = ry.winner === null ? '-' : (h === 0 ? (ry.winner === 'A' ? 'Y' : 'opp') : (ry.winner === 'B' ? 'Y' : 'opp'));
        if (wx !== wy || rx.earned !== ry.earned) {
          changed.push({ opponent: opp.name, seed, half: h + 1, order: i + 1, size: rx.size, ceiling: rx.ceiling,
            before: `${wx} +${rx.earned}`, after: `${wy} +${ry.earned}` });
        }
      }
    }
    perOpponent.push({ opponent: opp.name, xScore, yScore, diff: yScore - xScore });
    diffTotal += yScore - xScore;
  }
  return { perOpponent, diffTotal, changed };
}

/** Export a full duel log as JSON text; import parses and re-hashes it. */
export function exportDuelLog(log) { return JSON.stringify(log, null, 2); }
export function importDuelLog(text) {
  const log = JSON.parse(text);
  if (log.game !== 'BotArena' || !Array.isArray(log.halves)) throw new Error('Not a BotArena duel log');
  const ok = hashLog(log) === log.hash;
  return { log, hashOk: ok };
}
