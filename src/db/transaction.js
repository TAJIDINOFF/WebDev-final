// Runs `work(client)` inside BEGIN ... COMMIT; rolls back if anything throws.
// Borrow and return change two tables (loans + books), so they must be atomic:
// either both changes happen or neither does.
const pool = require('./pool');

async function withTransaction(work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = withTransaction;
