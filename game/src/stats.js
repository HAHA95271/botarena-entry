/**
 * @fileoverview BotArena Statistics and Analytics Library
 * Pure, deterministic utility functions for calculating win rates, Elo ratings,
 * match margins, streaks, head-to-head records, league summaries, and rankings.
 * All functions include input validation and comprehensive JSDoc annotations.
 */

/**
 * Formats a ratio or decimal number as a percentage string.
 * 
 * @param {number} value - The decimal value (e.g., 0.8546) or raw count ratio.
 * @param {number} [decimals=1] - Number of decimal places to include.
 * @returns {string} The formatted percentage string (e.g., "85.5%").
 * @throws {TypeError} If value or decimals are not valid numbers.
 * @throws {RangeError} If decimals is negative.
 */
export function formatPercent(value, decimals = 1) {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    throw new TypeError('Value must be a valid number.');
  }
  if (typeof decimals !== 'number' || Number.isNaN(decimals) || decimals < 0) {
    throw new RangeError('Decimals must be a non-negative number.');
  }
  const factor = Math.pow(10, decimals);
  const rounded = Math.round(value * 100 * factor) / factor;
  return `${rounded.toFixed(decimals)}%`;
}

/**
 * Calculates the win rate given wins and total matches.
 * 
 * @param {number} wins - Number of winning games.
 * @param {number} total - Total number of games played.
 * @returns {number} Win rate ratio between 0.0 and 1.0.
 * @throws {TypeError} If inputs are not numbers.
 * @throws {RangeError} If wins < 0, total < 0, or wins > total.
 */
export function winRate(wins, total) {
  if (typeof wins !== 'number' || typeof total !== 'number' || Number.isNaN(wins) || Number.isNaN(total)) {
    throw new TypeError('Wins and total must be valid numbers.');
  }
  if (wins < 0 || total < 0) {
    throw new RangeError('Wins and total cannot be negative.');
  }
  if (wins > total) {
    throw new RangeError('Wins cannot exceed total matches.');
  }
  if (total === 0) {
    return 0.0;
  }
  return wins / total;
}

/**
 * Computes statistical metrics on match score margins.
 * 
 * @param {number[]} margins - Array of numerical score margins.
 * @returns {{ count: number, mean: number, min: number, max: number, median: number, variance: number, stdDev: number }} Summary statistics object.
 * @throws {TypeError} If margins is not an array of numbers.
 */
export function marginStats(margins) {
  if (!Array.isArray(margins)) {
    throw new TypeError('Margins must be an array.');
  }
  const count = margins.length;
  if (count === 0) {
    return {
      count: 0,
      mean: 0,
      min: 0,
      max: 0,
      median: 0,
      variance: 0,
      stdDev: 0
    };
  }

  let sum = 0;
  let min = margins[0];
  let max = margins[0];

  for (let i = 0; i < count; i++) {
    const val = margins[i];
    if (typeof val !== 'number' || Number.isNaN(val)) {
      throw new TypeError('All margin values must be valid numbers.');
    }
    sum += val;
    if (val < min) min = val;
    if (val > max) max = val;
  }

  const mean = sum / count;

  const sorted = [...margins].sort((a, b) => a - b);
  let median;
  const mid = Math.floor(count / 2);
  if (count % 2 === 0) {
    median = (sorted[mid - 1] + sorted[mid]) / 2;
  } else {
    median = sorted[mid];
  }

  let squaredDiffSum = 0;
  for (let i = 0; i < count; i++) {
    const diff = margins[i] - mean;
    squaredDiffSum += diff * diff;
  }
  const variance = squaredDiffSum / count;
  const stdDev = Math.sqrt(variance);

  return {
    count,
    mean,
    min,
    max,
    median,
    variance,
    stdDev
  };
}

/**
 * Calculates new Elo ratings for two competitors after a match.
 * 
 * @param {number} ratingA - Current Elo rating of competitor A.
 * @param {number} ratingB - Current Elo rating of competitor B.
 * @param {number} scoreA - Score/outcome for competitor A (1 for win, 0.5 for draw, 0 for loss).
 * @param {number} [kFactor=32] - K-factor determining rating sensitivity.
 * @returns {[number, number]} Tuple of new ratings [newRatingA, newRatingB].
 * @throws {TypeError} If any parameter is invalid.
 * @throws {RangeError} If scoreA is not 0, 0.5, or 1, or K-factor is negative.
 */
export function eloUpdate(ratingA, ratingB, scoreA, kFactor = 32) {
  if (
    typeof ratingA !== 'number' ||
    typeof ratingB !== 'number' ||
    typeof scoreA !== 'number' ||
    typeof kFactor !== 'number' ||
    Number.isNaN(ratingA) ||
    Number.isNaN(ratingB) ||
    Number.isNaN(scoreA) ||
    Number.isNaN(kFactor)
  ) {
    throw new TypeError('All Elo parameters must be valid numbers.');
  }
  if (scoreA !== 0 && scoreA !== 0.5 && scoreA !== 1) {
    throw new RangeError('ScoreA must be 0, 0.5, or 1.');
  }
  if (kFactor < 0) {
    throw new RangeError('K-factor must be non-negative.');
  }

  const scoreB = 1 - scoreA;
  const expectedA = 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
  const expectedB = 1 / (1 + Math.pow(10, (ratingA - ratingB) / 400));

  const newRatingA = Math.round((ratingA + kFactor * (scoreA - expectedA)) * 100) / 100;
  const newRatingB = Math.round((ratingB + kFactor * (scoreB - expectedB)) * 100) / 100;

  return [newRatingA, newRatingB];
}

/**
 * Analyzes win/loss streaks from an ordered sequence of match outcomes.
 * 
 * @param {string[]|boolean[]} results - Array representing match outcomes ('W', 'L', 'D') or booleans (true for win, false for loss).
 * @returns {{ currentStreak: { type: string, count: number }, maxWinStreak: number, maxLoseStreak: number }} Streak summary.
 * @throws {TypeError} If results is not an array.
 */
export function streaks(results) {
  if (!Array.isArray(results)) {
    throw new TypeError('Results must be an array.');
  }

  let currentType = 'NONE';
  let currentCount = 0;
  let maxWinStreak = 0;
  let maxLoseStreak = 0;

  if (results.length === 0) {
    return {
      currentStreak: { type: 'NONE', count: 0 },
      maxWinStreak: 0,
      maxLoseStreak: 0
    };
  }

  // Determine current streak from the end of the array backwards
  let tempType = null;
  let tempCount = 0;
  for (let i = results.length - 1; i >= 0; i--) {
    const res = results[i];
    let type;
    if (res === true || res === 'W' || res === 'win') type = 'WIN';
    else if (res === false || res === 'L' || res === 'loss') type = 'LOSE';
    else if (res === 'D' || res === 'draw') type = 'DRAW';
    else {
      throw new TypeError('Result elements must be boolean or valid outcome strings ("W", "L", "D").');
    }

    if (tempType === null) {
      tempType = type;
      tempCount = 1;
    } else if (tempType === type) {
      tempCount++;
    } else {
      break;
    }
  }

  currentType = tempType || 'NONE';
  currentCount = tempCount;

  // Calculate max streaks across entire array
  let runningWin = 0;
  let runningLose = 0;

  for (let i = 0; i < results.length; i++) {
    const res = results[i];
    let type;
    if (res === true || res === 'W' || res === 'win') type = 'WIN';
    else if (res === false || res === 'L' || res === 'loss') type = 'LOSE';
    else if (res === 'D' || res === 'draw') type = 'DRAW';
    else {
      throw new TypeError('Result elements must be boolean or valid outcome strings.');
    }

    if (type === 'WIN') {
      runningWin++;
      runningLose = 0;
      if (runningWin > maxWinStreak) maxWinStreak = runningWin;
    } else if (type === 'LOSE') {
      runningLose++;
      runningWin = 0;
      if (runningLose > maxLoseStreak) maxLoseStreak = runningLose;
    } else {
      runningWin = 0;
      runningLose = 0;
    }
  }

  return {
    currentStreak: { type: currentType, count: currentCount },
    maxWinStreak,
    maxLoseStreak
  };
}

/**
 * Computes head-to-head statistics between two specific bots from a match list.
 * 
 * @param {Array<{botA: string, botB: string, winner: string, scoreA: number, scoreB: number}>} matches - List of match records.
 * @param {string} botA - Identifier for first bot.
 * @param {string} botB - Identifier for second bot.
 * @returns {{ matchesPlayed: number, winsA: number, winsB: number, draws: number, avgScoreA: number, avgScoreB: number }} Head-to-head summary.
 * @throws {TypeError} If matches is not an array or bot names are not strings.
 */
export function headToHead(matches, botA, botB) {
  if (!Array.isArray(matches)) {
    throw new TypeError('Matches must be an array.');
  }
  if (typeof botA !== 'string' || typeof botB !== 'string') {
    throw new TypeError('Bot identifiers must be strings.');
  }

  let matchesPlayed = 0;
  let winsA = 0;
  let winsB = 0;
  let draws = 0;
  let totalScoreA = 0;
  let totalScoreB = 0;

  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    if (!m || typeof m !== 'object') continue;

    const isDirect = (m.botA === botA && m.botB === botB) || (m.botA === botB && m.botB === botA);
    if (!isDirect) continue;

    matchesPlayed++;
    const isAFirst = m.botA === botA;
    const scoreA = isAFirst ? (m.scoreA || 0) : (m.scoreB || 0);
    const scoreB = isAFirst ? (m.scoreB || 0) : (m.scoreA || 0);

    totalScoreA += scoreA;
    totalScoreB += scoreB;

    if (m.winner === botA) {
      winsA++;
    } else if (m.winner === botB) {
      winsB++;
    } else {
      draws++;
    }
  }

  return {
    matchesPlayed,
    winsA,
    winsB,
    draws,
    avgScoreA: matchesPlayed > 0 ? totalScoreA / matchesPlayed : 0,
    avgScoreB: matchesPlayed > 0 ? totalScoreB / matchesPlayed : 0
  };
}

/**
 * Summarizes league performance across all bots and match histories.
 * 
 * @param {Array<{botA: string, botB: string, winner: string}>} matches - Array of completed matches.
 * @param {string[]} bots - Array of all registered bot identifiers.
 * @returns {Object.<string, {played: number, wins: number, losses: number, draws: number, winRate: number}>} League leaderboard summary.
 * @throws {TypeError} If matches or bots are invalid.
 */
export function summarizeLeague(matches, bots) {
  if (!Array.isArray(matches) || !Array.isArray(bots)) {
    throw new TypeError('Matches and bots must be arrays.');
  }

  const summary = {};
  for (let i = 0; i < bots.length; i++) {
    const bot = bots[i];
    if (typeof bot !== 'string') {
      throw new TypeError('Bot names must be strings.');
    }
    summary[bot] = { played: 0, wins: 0, losses: 0, draws: 0, winRate: 0 };
  }

  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    if (!m || typeof m !== 'object') continue;

    const { botA, botB, winner } = m;
    if (summary[botA]) summary[botA].played++;
    if (summary[botB]) summary[botB].played++;

    if (winner && summary[winner]) {
      summary[winner].wins++;
    }
    const loser = winner === botA ? botB : (winner === botB ? botA : null);
    if (loser && summary[loser]) {
      summary[loser].losses++;
    }
    if (!winner && summary[botA] && summary[botB]) {
      summary[botA].draws++;
      summary[botB].draws++;
    }
  }

  for (const bot in summary) {
    const stats = summary[bot];
    stats.winRate = winRate(stats.wins, stats.played);
  }

  return summary;
}

/**
 * Ranks bots according to specified criteria (Elo rating or win rate).
 * 
 * @param {Array<{id: string, elo?: number, wins?: number, played?: number}>} bots - Array of bot objects with stats.
 * @param {string} [sortBy='elo'] - Criteria to sort by ('elo' or 'winRate').
 * @returns {Array<{id: string, rank: number, score: number}>} Sorted and ranked bot list.
 * @throws {TypeError} If bots is not an array.
 * @throws {RangeError} If sortBy is invalid.
 */
export function rankBots(bots, sortBy = 'elo') {
  if (!Array.isArray(bots)) {
    throw new TypeError('Bots must be an array.');
  }
  if (sortBy !== 'elo' && sortBy !== 'winRate') {
    throw new RangeError('SortBy must be either "elo" or "winRate".');
  }

  const scored = bots.map((bot) => {
    if (!bot || typeof bot.id !== 'string') {
      throw new TypeError('Each bot must be an object with a string id.');
    }
    let score = 0;
    if (sortBy === 'elo') {
      score = typeof bot.elo === 'number' ? bot.elo : 1000;
    } else {
      const wins = typeof bot.wins === 'number' ? bot.wins : 0;
      const played = typeof bot.played === 'number' ? bot.played : 0;
      score = winRate(wins, played);
    }
    return { id: bot.id, score };
  });

  scored.sort((a, b) => b.score - a.score);

  return scored.map((item, index) => ({
    id: item.id,
    rank: index + 1,
    score: item.score
  }));
}

/**
 * Calculates performance rating based on opponent ratings and score percentage.
 * 
 * @param {number[]} opponentRatings - Array of opponent Elo ratings.
 * @param {number} scorePercentage - Score achieved as a fraction between 0 and 1.
 * @returns {number} Estimated performance rating.
 * @throws {TypeError} If inputs are invalid.
 */
export function calculatePerformanceRating(opponentRatings, scorePercentage) {
  if (!Array.isArray(opponentRatings) || typeof scorePercentage !== 'number') {
    throw new TypeError('Opponent ratings must be an array and scorePercentage must be a number.');
  }
  if (scorePercentage < 0 || scorePercentage > 1) {
    throw new RangeError('Score percentage must be between 0 and 1.');
  }
  if (opponentRatings.length === 0) {
    return 1000;
  }

  let sumRatings = 0;
  for (let i = 0; i < opponentRatings.length; i++) {
    const r = opponentRatings[i];
    if (typeof r !== 'number' || Number.isNaN(r)) {
      throw new TypeError('All opponent ratings must be valid numbers.');
    }
    sumRatings += r;
  }

  const avgRating = sumRatings / opponentRatings.length;
  let diff = 0;
  if (scorePercentage === 1) {
    diff = 400;
  } else if (scorePercentage === 0) {
    diff = -400;
  } else {
    diff = -400 * Math.log10(1 / scorePercentage - 1);
  }

  return Math.round((avgRating + diff) * 100) / 100;
}

/**
 * Computes a consistency score based on standard deviation of margins relative to mean.
 * 
 * @param {number[]} margins - Array of match score margins.
 * @returns {number} Consistency score between 0 and 100 (higher means more consistent).
 * @throws {TypeError} If margins is not an array.
 */
export function consistencyScore(margins) {
  if (!Array.isArray(margins)) {
    throw new TypeError('Margins must be an array.');
  }
  if (margins.length <= 1) {
    return 100.0;
  }

  const stats = marginStats(margins);
  if (stats.mean === 0 && stats.stdDev === 0) {
    return 100.0;
  }

  const cv = stats.stdDev / (Math.abs(stats.mean) + 1);
  const score = Math.max(0, 100 - cv * 50);
  return Math.round(score * 100) / 100;
}

/**
 * Calculates the moving average of an array of numbers over a specified window size.
 * 
 * @param {number[]} values - Array of numerical values.
 * @param {number} windowSize - Size of the sliding window (positive integer).
 * @returns {number[]} Array of moving average values.
 * @throws {TypeError} If values is not an array or windowSize is not a number.
 * @throws {RangeError} If windowSize is less than or equal to 0 or not an integer.
 */
export function movingAverage(values, windowSize) {
  if (!Array.isArray(values)) {
    throw new TypeError('Values must be an array.');
  }
  if (typeof windowSize !== 'number' || Number.isNaN(windowSize) || !Number.isInteger(windowSize) || windowSize <= 0) {
    throw new RangeError('Window size must be a positive integer.');
  }
  if (values.length === 0 || windowSize > values.length) {
    return [];
  }

  const result = [];
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    const val = values[i];
    if (typeof val !== 'number' || Number.isNaN(val)) {
      throw new TypeError('All values must be valid numbers.');
    }
    sum += val;
    if (i >= windowSize) {
      sum -= values[i - windowSize];
    }
    if (i >= windowSize - 1) {
      result.push(sum / windowSize);
    }
  }
  return result;
}

/**
 * Calculates the p-th percentile of an array of numerical values using linear interpolation.
 * 
 * @param {number[]} values - Array of numerical values.
 * @param {number} p - Percentile to calculate (between 0 and 100 inclusive).
 * @returns {number} The calculated percentile value.
 * @throws {TypeError} If values is not an array or p is not a number.
 * @throws {RangeError} If values is empty or p is outside [0, 100].
 */
export function percentile(values, p) {
  if (!Array.isArray(values)) {
    throw new TypeError('Values must be an array.');
  }
  if (typeof p !== 'number' || Number.isNaN(p)) {
    throw new TypeError('Percentile must be a valid number.');
  }
  if (p < 0 || p > 100) {
    throw new RangeError('Percentile must be between 0 and 100.');
  }
  if (values.length === 0) {
    throw new RangeError('Values array cannot be empty.');
  }

  for (let i = 0; i < values.length; i++) {
    if (typeof values[i] !== 'number' || Number.isNaN(values[i])) {
      throw new TypeError('All values must be valid numbers.');
    }
  }

  const sorted = [...values].sort((a, b) => a - b);
  if (p === 0) return sorted[0];
  if (p === 100) return sorted[sorted.length - 1];

  const index = (p / 100) * (sorted.length - 1);
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  const weight = index - lower;

  if (upper >= sorted.length) {
    return sorted[sorted.length - 1];
  }
  return sorted[lower] * (1 - weight) + sorted[upper] * weight;
}

