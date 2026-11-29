import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const DEPLOY_DIST = path.join(ROOT, 'deploy-dist')

function runNpm(cwd, args, extraEnv = {}) {
  const cmdStr = `npm ${args.join(' ')}`
  const res = spawnSync(cmdStr, {
    cwd,
    env: { ...process.env, ...extraEnv },
    stdio: 'inherit',
    shell: true,
  })
  if (res.status !== 0) {
    throw new Error(`Command "${cmdStr}" in ${cwd} failed with code ${res.status}`)
  }
}

function main() {
  const dirs = ['server', 'client', 'demo-store']
  for (const name of dirs) {
    const dirPath = path.join(ROOT, name)
    if (process.env.NETLIFY === 'true' || !fs.existsSync(path.join(dirPath, 'node_modules'))) {
      console.log(`[build-netlify] Installing dependencies in ${name}/...`)
      runNpm(dirPath, ['install', '--no-audit', '--no-fund'])
    }
  }

  console.log('[build-netlify] Building FlagPlan client (/)...')
  runNpm(path.join(ROOT, 'client'), ['run', 'build'])

  console.log('[build-netlify] Building Atelier Studio demo-store (/demo/)...')
  runNpm(path.join(ROOT, 'demo-store'), ['run', 'build'], {
    VITE_BASE_PATH: '/demo/',
  })

  console.log('[build-netlify] Assembling unified deploy-dist/...')
  fs.rmSync(DEPLOY_DIST, { recursive: true, force: true })
  fs.mkdirSync(DEPLOY_DIST, { recursive: true })
  fs.cpSync(path.join(ROOT, 'client', 'dist'), DEPLOY_DIST, { recursive: true })
  fs.cpSync(path.join(ROOT, 'demo-store', 'dist'), path.join(DEPLOY_DIST, 'demo'), {
    recursive: true,
  })
  console.log('[build-netlify] Ready in deploy-dist/ and deploy-dist/demo/.')
}

main()
