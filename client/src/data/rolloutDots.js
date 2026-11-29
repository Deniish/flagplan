export const ROLLOUT_COLS = 40
export const ROLLOUT_ROWS = 30
export const ROLLOUT_TOTAL = ROLLOUT_COLS * ROLLOUT_ROWS

export const HERO_SEGMENTS = [
  { id: 'all', label: 'All shoppers' },
  { id: 'paid', label: 'Paying customers' },
  { id: 'eu', label: 'EU users' },
  { id: 'beta', label: 'Beta testers' },
]

function mulberry32(seed) {
  let state = seed | 0
  return function nextRand() {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), state | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Generates 1,200 deterministic dots matching FlagPlan's population traits:
 * - 32% paid customers
 * - 38% EU / 40% US / 22% APAC
 * - 14% beta testers
 * - subscribers = all paid + 25% of free
 * - fixed random u in [0, 1) per dot for rollout bucket comparisons
 *
 * Assigns grid positions so cohort filters form natural spatial pockets on the
 * right-hand board while preserving uniform u thresholds and exact trait ratios.
 */
export function generateRolloutDots(seed = 42) {
  const rand = mulberry32(seed)
  const rawUsers = new Array(ROLLOUT_TOTAL)

  for (let i = 0; i < ROLLOUT_TOTAL; i++) {
    rand() // first name roll
    rand() // last name roll
    const isPaid = rand() < 0.32
    const regionRoll = rand()
    const region = regionRoll < 0.38 ? 'eu' : regionRoll < 0.78 ? 'us' : 'apac'
    const isBeta = rand() < 0.14
    const isSubscriber = isPaid || rand() < 0.25
    rand() // device roll
    rand() // signup days roll
    if (isPaid) rand() // mrr tier roll
    const u = rand()
    const jitter = rand()

    rawUsers[i] = {
      index: i,
      isPaid,
      region,
      isBeta,
      isSubscriber,
      u,
      clusterScore:
        (isBeta ? 2.1 : 0) +
        (isPaid ? 1.5 : 0) +
        (region === 'eu' ? 0.65 : 0) +
        jitter * 2.1,
    }
  }

  // Order grid slots radially outward from right-center focal point (col 28, row 13)
  const slots = []
  for (let r = 0; r < ROLLOUT_ROWS; r++) {
    for (let c = 0; c < ROLLOUT_COLS; c++) {
      const dx = (c - 28) / 1.15
      const dy = r - 13.5
      const dist = Math.hypot(dx, dy) + rand() * 3.8
      slots.push({ col: c, row: r, dist })
    }
  }
  slots.sort((a, b) => a.dist - b.dist)

  // Pair higher-cohort scores with inner right-side cluster slots
  rawUsers.sort((a, b) => b.clusterScore - a.clusterScore)

  const dots = new Array(ROLLOUT_TOTAL)
  for (let i = 0; i < ROLLOUT_TOTAL; i++) {
    const user = rawUsers[i]
    const slot = slots[i]
    dots[i] = {
      index: i,
      col: slot.col,
      row: slot.row,
      isPaid: user.isPaid,
      region: user.region,
      isBeta: user.isBeta,
      isSubscriber: user.isSubscriber,
      u: user.u,
    }
  }

  return dots
}

export const HERO_DOTS = generateRolloutDots(42)

export function isDotInSegment(dot, segmentId) {
  if (segmentId === 'paid') return dot.isPaid
  if (segmentId === 'eu') return dot.region === 'eu'
  if (segmentId === 'beta') return dot.isBeta
  return true
}

export function isDotActive(dot, segmentId, rolloutPct) {
  return isDotInSegment(dot, segmentId) && dot.u * 100 < rolloutPct
}

export function countActiveDots(dots, segmentId, rolloutPct) {
  let count = 0
  for (let i = 0; i < dots.length; i++) {
    if (isDotActive(dots[i], segmentId, rolloutPct)) count++
  }
  return count
}
