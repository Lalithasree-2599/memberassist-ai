// Deletes the SQLite database file (and its -wal/-shm companions) for a
// clean start. Run `npm run seed` afterwards.  Run: npm run reset

const fs = require('node:fs');
const path = require('node:path');

require('dotenv').config({ path: process.env.DOTENV_PATH || path.join(__dirname, '..', '.env'), quiet: true });
const { resolveDbPath } = require('../config');

const dbPath = resolveDbPath(process.env.DB_PATH);
let removed = 0;
for (const file of [dbPath, `${dbPath}-wal`, `${dbPath}-shm`]) {
  if (fs.existsSync(file)) {
    fs.unlinkSync(file);
    removed += 1;
    console.log(`Deleted ${file}`);
  }
}
console.log(removed ? 'Database reset. Run `npm run seed` to recreate the demo data.' : `No database found at ${dbPath}.`);
