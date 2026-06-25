const { Pool } = require('pg');
const fs = require('fs');
require('dotenv').config();

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error('DATABASE_URL is not set. Copy .env.example to .env and configure it.');
}

function buildSslConfig() {
  const sslMode = process.env.DATABASE_SSL || 'false';

  if (sslMode === 'false') {
    return false;
  }

  if (sslMode === 'require_insecure') {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('DATABASE_SSL=require_insecure is not allowed when NODE_ENV=production. Use "require" with a valid CA, or DATABASE_SSL_CA_PATH.');
    }
    return { rejectUnauthorized: false };
  }

  const caPath = process.env.DATABASE_SSL_CA_PATH;
  return {
    rejectUnauthorized: true,
    ca: caPath ? fs.readFileSync(caPath, 'utf8') : undefined,
  };
}

const pool = new Pool({
  connectionString,
  ssl: buildSslConfig(),
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

pool.on('error', (err) => {
  // Idle clients can throw on the pool if the DB connection drops.
  // Log it instead of letting it crash the whole process.
  // eslint-disable-next-line no-console
  console.error('Unexpected error on idle PG client', err);
});

async function query(text, params) {
  const start = Date.now();
  const result = await pool.query(text, params);
  const durationMs = Date.now() - start;

  if (process.env.NODE_ENV === 'development' && durationMs > 200) {
    // eslint-disable-next-line no-console
    console.warn(`[slow query] ${durationMs}ms: ${text.slice(0, 120)}`);
  }

  return result;
}

async function getClient() {
  return pool.connect();
}

async function checkConnection() {
  const result = await pool.query('SELECT 1 AS ok');
  return result.rows[0].ok === 1;
}

module.exports = { pool, query, getClient, checkConnection };
