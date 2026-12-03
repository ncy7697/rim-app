import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const envPath = path.join(root, '.env')

function readEnv(file) {
  if (!fs.existsSync(file)) return {}
  const out = {}
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const idx = trimmed.indexOf('=')
    if (idx < 0) continue
    const key = trimmed.slice(0, idx).trim()
    let value = trimmed.slice(idx + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    out[key] = value
  }
  return out
}

const env = readEnv(envPath)
const connectionString = env.DATABASE_URL || env.SUPABASE_DB_URL || env.POSTGRES_URL
if (!connectionString) {
  console.error('DATABASE_URL 이 .env 에 없습니다.')
  process.exit(1)
}

const sql = fs.readFileSync(path.join(root, 'supabase', 'migrations', '20261123_billing_mode.sql'), 'utf8')
const client = new pg.Client({
  connectionString,
  ssl: { rejectUnauthorized: false },
})

try {
  await client.connect()
  await client.query(sql)
  const check = await client.query('select billing_mode from public.app_billing_settings where id = 1')
  console.log('applied 20261123_billing_mode.sql')
  console.log('billing_mode=', check.rows[0]?.billing_mode || '(none)')
} catch (err) {
  console.error('apply failed:', err instanceof Error ? err.message : err)
  process.exit(1)
} finally {
  await client.end()
}
