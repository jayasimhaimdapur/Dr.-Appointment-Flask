// One shared pool of connections to the MySQL server you see in Workbench.
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env'), quiet: true });
const mysql = require('mysql2/promise');
const { securityOptions } = require('./security');

const mockDb = require('./mockDb');

const hasMySqlConfig = Boolean(process.env.DB_HOST && process.env.DB_HOST.trim());

const config = {
  host: hasMySqlConfig ? process.env.DB_HOST.trim() : 'in-memory',
  port: hasMySqlConfig ? (Number(process.env.DB_PORT) || 3306) : 0,
  user: hasMySqlConfig ? (process.env.DB_USER || 'root') : 'local',
  password: hasMySqlConfig ? (process.env.DB_PASSWORD || '') : '',
  database: process.env.DB_NAME || 'doctor_appointment',
};

const pool = hasMySqlConfig
  ? mysql.createPool({
    ...config,
    ...securityOptions(config.host, process.env.DB_SSL_VERIFY !== 'false'),
    connectionLimit: 10,
    connectTimeout: 2000,
    charset: 'utf8mb4',
    dateStrings: true, // keep DATE and TIME exactly as stored, no timezone shifting
    decimalNumbers: true,
  })
  : null;

function useMock(reason) {
  console.warn(`[AI Studio] ${reason} — using in-memory sample database (data resets on restart).`);
  Object.assign(config, {
    host: 'in-memory',
    port: 0,
    user: 'local',
    password: '',
    database: process.env.DB_NAME || 'doctor_appointment',
  });
  return 'mock';
}

let backendPromise = null;

async function resolveBackend() {
  if (!backendPromise) {
    backendPromise = (async () => {
      if (!pool) return useMock('DB_HOST is not set');
      try {
        await pool.query('SELECT 1');
        return 'mysql';
      } catch (error) {
        return useMock(`MySQL unreachable (${error.code || error.message})`);
      }
    })();
  }
  return backendPromise;
}

// Run a query and return its rows. Values always go in through "?" placeholders.
async function query(sql, values = []) {
  if ((await resolveBackend()) === 'mock') {
    return mockDb.query(sql, values);
  }
  const [rows] = await pool.query(sql, values);
  return rows;
}

// Run several statements as one unit: all of them are saved, or none are.
async function transaction(work) {
  if ((await resolveBackend()) === 'mock') {
    return mockDb.transaction(work);
  }
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const run = async (sql, values = []) => (await connection.query(sql, values))[0];
    const result = await work(run);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback().catch(() => {});
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = { pool, query, transaction, config };
