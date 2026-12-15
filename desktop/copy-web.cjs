// Copies the web build (../dist) into ./web so the desktop app ships it.
const fs = require('node:fs')
const path = require('node:path')

const src = path.join(__dirname, '..', 'dist')
const dest = path.join(__dirname, 'web')
if (!fs.existsSync(path.join(src, 'index.html'))) {
  console.error('No web build found. Run "npm run build" in the repo root first.')
  process.exit(1)
}
fs.rmSync(dest, { recursive: true, force: true })
fs.cpSync(src, dest, { recursive: true })
