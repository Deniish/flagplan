// Deterministic synthetic population generator for FlagPlan simulation.
// Generates reproducible users with realistic traits matching our demo segments.

// Seeded PRNG (Mulberry32) for 100% reproducible user data across runs
function mulberry32(seed) {
  return function () {
    let t = (seed += 0x6d2b79f5)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const FIRST_NAMES = [
  'Emma', 'Liam', 'Olivia', 'Noah', 'Ava', 'Ethan', 'Sophia', 'Mason',
  'Isabella', 'William', 'Mia', 'James', 'Charlotte', 'Benjamin', 'Amelia',
  'Lucas', 'Harper', 'Henry', 'Evelyn', 'Alexander', 'Abigail', 'Michael',
  'Emily', 'Daniel', 'Elizabeth', 'Matthew', 'Sofia', 'Aiden', 'Avery', 'David',
  'Ella', 'Joseph', 'Scarlett', 'Jackson', 'Grace', 'Samuel', 'Chloe', 'Sebastian',
  'Victoria', 'Jack', 'Riley', 'Owen', 'Aria', 'Carter', 'Lily', 'Wyatt'
]

const LAST_NAMES = [
  'Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Garcia', 'Miller', 'Davis',
  'Rodriguez', 'Martinez', 'Hernandez', 'Lopez', 'Gonzalez', 'Wilson', 'Anderson',
  'Thomas', 'Taylor', 'Moore', 'Jackson', 'Martin', 'Lee', 'Perez', 'Thompson',
  'White', 'Harris', 'Sanchez', 'Clark', 'Ramirez', 'Lewis', 'Robinson', 'Walker',
  'Young', 'Allen', 'King', 'Wright', 'Scott', 'Torres', 'Nguyen', 'Hill', 'Flores'
]

export function generatePopulation(count = 1200, seed = 42) {
  const rand = mulberry32(seed)
  const users = []

  for (let i = 1; i <= count; i++) {
    const fn = FIRST_NAMES[Math.floor(rand() * FIRST_NAMES.length)]
    const ln = LAST_NAMES[Math.floor(rand() * LAST_NAMES.length)]
    const id = `usr_${String(i).padStart(4, '0')}`

    // Realistic distributions
    const isPaid = rand() < 0.32 // 32% paid customers
    const regionRoll = rand()
    const region = regionRoll < 0.38 ? 'eu' : regionRoll < 0.78 ? 'us' : 'apac'
    const isBeta = rand() < 0.14 // 14% beta testers
    const isSubscriber = isPaid || rand() < 0.25 // subscribers: all paid + 25% free
    const device = rand() < 0.55 ? 'desktop' : 'mobile'
    const signupDays = Math.floor(rand() * 700) + 10
    const mrr = isPaid ? [29, 49, 99, 249][Math.floor(rand() * 4)] : 0

    users.push({
      id,
      name: `${fn} ${ln}`,
      email: `${fn.toLowerCase()}.${ln.toLowerCase()}@example.com`,
      traits: {
        plan: isPaid ? 'paid' : 'free',
        region,
        beta_tester: isBeta ? 'true' : 'false',
        is_subscriber: isSubscriber ? 'true' : 'false',
        device,
        signup_days: signupDays,
        mrr,
      },
    })
  }

  return users
}

// Default export cached population of 1200 users
export const POPULATION = generatePopulation(1200, 42)
