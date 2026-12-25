// Connects to your MySQL server, creates the database, and saves the details to .env
const fs = require('fs');
const path = require('path');
const readline = require('readline');
require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });

let mysql;
try {
  mysql = require('mysql2/promise');
} catch {
  console.error('Run "npm install" first, then "npm run setup" again.');
  process.exit(1);
}

const { securityOptions } = require('./src/security');

const DATABASE = 'doctor_appointment';
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
let hidden = false;
const write = rl._writeToOutput.bind(rl);
rl._writeToOutput = (text) => { if (!hidden) write(text); };
rl.on('SIGINT', () => { console.log('\nSetup stopped. Nothing was saved.'); process.exit(1); });

const ask = (question, fallback = '') => new Promise((resolve) => {
  rl.question(fallback ? `${question} [${fallback}]: ` : `${question}: `, (answer) => resolve(answer.trim() || fallback));
});
const askHidden = (question) => new Promise((resolve) => {
  rl.question(`${question}: `, (answer) => { hidden = false; console.log(''); resolve(answer); });
  hidden = true;
});

const explain = (error) => ({
  ECONNREFUSED: 'Nothing is answering at that host and port. Start the MySQL server, and check that Workbench can connect.',
  ENOTFOUND: 'That hostname was not found. Copy it from your Workbench connection.',
  ETIMEDOUT: 'The server did not reply in time.',
  HANDSHAKE_NO_SSL_SUPPORT: 'That server does not support encrypted connections.',
  ER_ACCESS_DENIED_ERROR: 'MySQL refused that username and password. Use the same ones as in Workbench.',
}[error.code] || error.message);

async function open(details, verifyCertificate) {
  const connection = await mysql.createConnection({
    ...details,
    ...securityOptions(details.host, verifyCertificate),
    connectTimeout: 5000,
    multipleStatements: true,
  });
  return { connection, details, verifyCertificate };
}

async function connect() {
  for (;;) {
    const host = await ask('Hostname', process.env.DB_HOST || '127.0.0.1');
    const port = Number(await ask('Port', process.env.DB_PORT || '3306'));
    const user = await ask('Username', process.env.DB_USER || 'root');
    const password = await askHidden('Password (hidden while you type)');
    const details = { host, port, user, password };
    try {
      try {
        return await open(details, true);
      } catch (error) {
        if (error.code !== 'HANDSHAKE_SSL_ERROR') throw error;
        console.log(`\nThe certificate at ${host} could not be verified, which is normal for a MySQL server you run yourself.`);
        const answer = await ask('Connect anyway? Only do this on a network you trust. (y/n)', 'n');
        if (!answer.toLowerCase().startsWith('y')) throw error;
        return await open(details, false);
      }
    } catch (error) {
      console.log(`\nCould not connect. ${explain(error)}\nTry again, or press Ctrl+C to stop.\n`);
    }
  }
}

// Picks a quote style that .env can hold without changing the password.
function quote(value) {
  const mark = ["'", '"', '`'].find((q) => !value.includes(q));
  return mark ? `${mark}${value}${mark}` : value;
}

async function main() {
  console.log('\nEnter the details from your MySQL Workbench connection.');
  console.log('In Workbench: right-click the connection, then Edit Connection.\n');

  const { connection, details, verifyCertificate } = await connect();
  const [[{ version }]] = await connection.query('SELECT VERSION() AS version');
  console.log(`Connected to MySQL ${version}.`);

  const run = (file) => connection.query(fs.readFileSync(path.join(__dirname, 'database', file), 'utf8'));
  await run('schema.sql');
  console.log(`Database "${DATABASE}" and its 6 tables are ready.`);

  const [[{ rows }]] = await connection.query(`SELECT
    (SELECT COUNT(*) FROM ${DATABASE}.Department) + (SELECT COUNT(*) FROM ${DATABASE}.Patient) AS \`rows\``);
  if (rows === 0) {
    const answer = await ask('Add sample patients, doctors and appointments? (y/n)', 'y');
    if (answer.toLowerCase().startsWith('y')) {
      await run('sample_data.sql');
      console.log('Sample data added.');
    }
  } else {
    console.log('It already holds records, so the sample data was skipped.');
  }

  fs.writeFileSync(path.join(__dirname, '.env'), [
    `DB_HOST=${details.host}`,
    `DB_PORT=${details.port}`,
    `DB_USER=${quote(details.user)}`,
    `DB_PASSWORD=${quote(details.password)}`,
    `DB_NAME=${DATABASE}`,
    `PORT=${process.env.PORT || 3000}`,
    ...(verifyCertificate ? [] : ['DB_SSL_VERIFY=false']),
    '',
  ].join('\n'));
  console.log(`Connection saved to .env\n\nNow run "npm start" and open http://localhost:${process.env.PORT || 3000}\n`);

  await connection.end();
  rl.close();
}

main().catch((error) => {
  console.error(`\nSetup stopped. ${explain(error)}`);
  process.exit(1);
});
