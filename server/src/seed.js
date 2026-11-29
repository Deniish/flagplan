// Creates demo flags and segments in your FlagPlan project.
// Safe by design: it only CREATES, skips anything that already exists, never edits or deletes.
// Usage: npm run seed            (create)
//        npm run seed -- --dry   (show what would be created)
import { get, post, items, getProject } from './flagsmith.js'
import { STARTER_FLAGS as FLAGS, STARTER_SEGMENTS as SEGMENTS } from './starterDefaults.js'

const DRY = process.argv.includes('--dry')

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
