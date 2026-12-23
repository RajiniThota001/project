'use strict';

const { runWithStoreContext } = require('./store');

const DEFAULT_STATE = {
  auth: { users: [] },
  students: { students: [] },
  faculty: { faculty: [] },
  courses: { departments: [], courses: [], enrollments: [] },
  attendance: { records: [] },
  results: { results: [] },
};

const LOCK_ID = '741209384012345';

function createPool(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) {
    throw new Error('DATABASE_URL must be set to use the Vercel deployment.');
  }
  const { Pool } = require('pg');
  return new Pool({
    connectionString,
    max: 1,
    connectionTimeoutMillis: 10000,
    idleTimeoutMillis: 10000,
  });
}

async function withPersistentState(pool, callback) {
  const client = await pool.connect();
  let transactionOpen = false;
  try {
    await client.query('BEGIN');
    transactionOpen = true;
    await client.query(`SELECT pg_advisory_xact_lock(${LOCK_ID})`);
    await client.query(`
      CREATE TABLE IF NOT EXISTS campusly_state (
        state_key TEXT PRIMARY KEY,
        data JSONB NOT NULL
      )
    `);

    for (const [key, value] of Object.entries(DEFAULT_STATE)) {
      await client.query(
        'INSERT INTO campusly_state (state_key, data) VALUES ($1, $2::jsonb) ON CONFLICT (state_key) DO NOTHING',
        [key, JSON.stringify(value)]
      );
    }

    const { rows } = await client.query('SELECT state_key, data FROM campusly_state');
    const state = new Map(rows.map((row) => [row.state_key, row.data]));
    const context = { state };
    const result = await runWithStoreContext(context, async () => {
      const value = await callback(context);
      for (const key of Object.keys(DEFAULT_STATE)) {
        await client.query(
          `UPDATE campusly_state SET data = $2::jsonb WHERE state_key = $1`,
          [key, JSON.stringify(state.get(key) || DEFAULT_STATE[key])]
        );
      }
      return value;
    });

    await client.query('COMMIT');
    transactionOpen = false;
    return result;
  } catch (error) {
    if (transactionOpen) await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

module.exports = { createPool, withPersistentState };
