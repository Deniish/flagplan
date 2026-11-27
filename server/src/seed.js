// Creates demo flags and segments in your FlagPlan project.
// Safe by design: it only CREATES, skips anything that already exists, never edits or deletes.
// Usage: npm run seed            (create)
//        npm run seed -- --dry   (show what would be created)
import { get, post, items, getProject } from './flagsmith.js'

const DRY = process.argv.includes('--dry')

const FLAGS = [
  { name: 'new_checkout', description: 'Redesigned one-page checkout' },
  { name: 'ai_recommendations', description: 'AI-powered product recommendations' },
  { name: 'dark_mode', description: 'Dark theme option in settings' },
  { name: 'eu_pricing_banner', description: 'Tax-inclusive pricing banner for EU shoppers' },
  { name: 'one_click_reorder', description: 'Reorder past purchases in one tap' },
  { name: 'referral_program', description: 'Invite-a-friend rewards' },
  { name: 'fast_search', description: 'New search backend' },
]

const cond = (property, operator, value) => ({ property, operator, value })
const allOf = (...conditions) => [
  { type: 'ALL', conditions: [], rules: [{ type: 'ALL', conditions, rules: [] }] },
]

const SEGMENTS = [
  { name: 'paying_customers', description: 'Customers on a paid plan', rules: allOf(cond('plan', 'EQUAL', 'paid')) },
  { name: 'eu_users', description: 'Users in the EU', rules: allOf(cond('region', 'EQUAL', 'eu')) },
  { name: 'beta_testers', description: 'Opted in to beta features', rules: allOf(cond('beta_tester', 'EQUAL', 'true')) },
  {
    name: 'subscribers_10pct',
    description: '10% of subscribers (matches the example in Flagsmith docs)',
    rules: allOf(cond('is_subscriber', 'EQUAL', 'true'), cond(null, 'PERCENTAGE_SPLIT', '10')),
  },
]

async function createMissing(kind, wanted, existing, make) {
  const have = new Set(existing.map((e) => e.name))
  for (const item of wanted) {
    if (have.has(item.name)) { console.log(`  skip    ${kind} ${item.name} (already exists)`); continue }
    if (DRY) { console.log(`  would create ${kind} ${item.name}`); continue }
    try { await make(item); console.log(`  created ${kind} ${item.name}`) }
    catch (err) { console.log(`  FAILED  ${kind} ${item.name}\n          ${err.message}`) }
  }
}

const project = await getProject()
console.log(`${DRY ? 'Dry run' : 'Seeding'} project "${project.name}" (id ${project.id})`)

const flags = items(await get(`/projects/${project.id}/features/`))
await createMissing('flag', FLAGS, flags, (f) =>
  post(`/projects/${project.id}/features/`, { name: f.name, description: f.description, default_enabled: false }))

const segments = items(await get(`/projects/${project.id}/segments/`))
await createMissing('segment', SEGMENTS, segments, (s) =>
  post(`/projects/${project.id}/segments/`, { name: s.name, description: s.description, project: project.id, rules: s.rules }))

console.log('Done. Run: npm run verify')
