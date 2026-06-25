/**
 * Runs every .sql file in db/seeds, in filename order.
 * Unlike migrations, seeds are safe to re-run (they use
 * ON CONFLICT DO NOTHING / DO UPDATE), so there's no tracking table —
 * just idempotent inserts.
 */
const fs = require('fs');
const path = require('path');
const { pool } = require('../config/database');
const logger = require('../utils/logger');

const SEEDS_DIR = path.join(__dirname, 'seeds');

async function run() {
  const client = await pool.connect();

  try {
    const files = fs
      .readdirSync(SEEDS_DIR)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    if (files.length === 0) {
      logger.warn('No seed files found. Did you run `node src/db/seeds/generate-synthetic-occupancy.js` first?');
    }

    for (const file of files) {
      const sql = fs.readFileSync(path.join(SEEDS_DIR, file), 'utf8');
      logger.info(`Seeding from: ${file}`);
      await client.query(sql);
    }

    logger.info('Seeding complete.');
  } finally {
    client.release();
    await pool.end();
  }
}

run().catch((err) => {
  logger.error(`Seeding failed: ${err.message}`);
  process.exit(1);
});
