import { summarise } from './flagsmith.js'

try {
  console.log('Connected to Flagsmith:', await summarise())
} catch (err) {
  console.error('Failed:', err.message)
  process.exit(1)
}
