const mysql = require('mysql2/promise');

const COLUMNS = 'id, name, price';

function createMysqlStorage(database, log) {
  let pool;

  function getPool() {
    if (!pool) {
      pool = mysql.createPool({
        ...database,
        decimalNumbers: true,
        timezone: 'Z',
        connectTimeout: 3000,
      });
      log.info('mysql pool created', { host: database.host, port: database.port, database: database.database, user: database.user });
    }
    return pool;
  }

  async function query(sql, params = []) {
    const startedAt = process.hrtime.bigint();
    const [rows] = await getPool().execute(sql, params);
    log.debug('mysql query', { sql, durationMs: (Number(process.hrtime.bigint() - startedAt) / 1e6).toFixed(1) });
    return rows;
  }

  async function findById(id) {
    const rows = await query(`SELECT ${COLUMNS} FROM products WHERE id = ?`, [id]);
    return rows[0] ?? null;
  }

  return {
    async ping() {
      await getPool().query('SELECT 1');
    },

    async list() {
      return query(`SELECT ${COLUMNS} FROM products ORDER BY id`);
    },

    findById,

    async create({ name, price }) {
      const result = await query('INSERT INTO products (name, price) VALUES (?, ?)', [name, price]);
      return findById(result.insertId);
    },
  };
}

module.exports = { createMysqlStorage };
