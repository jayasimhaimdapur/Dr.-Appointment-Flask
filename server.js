const path = require('path');
const express = require('express');
const { query, config } = require('./src/db');
const { connectionProblem, errorHandler, HttpError } = require('./src/errors');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Tells the website whether MySQL is reachable, and what to fix when it is not.
app.get('/api/health', async (req, res) => {
  try {
    const [{ version }] = await query('SELECT VERSION() AS version');
    await query('SELECT 1 FROM Department, Doctor, Patient, Appointment, Payment, Prescription LIMIT 1');
    const server = { host: config.host, port: config.port, user: config.user, database: config.database };
    res.json({ connected: true, version, ...server });
  } catch (error) {
    const server = { host: config.host, port: config.port, user: config.user, database: config.database };
    const problem = connectionProblem(error) || { title: error.message, steps: ['Run "npm run setup" to check the connection details.'] };
    res.json({ connected: false, ...problem, ...server });
  }
});

app.use('/api/departments', require('./src/routes/departments'));
app.use('/api/doctors', require('./src/routes/doctors'));
app.use('/api/patients', require('./src/routes/patients'));
app.use('/api/appointments', require('./src/routes/appointments'));
app.use('/api/payments', require('./src/routes/payments'));
app.use('/api/prescriptions', require('./src/routes/prescriptions'));
app.use('/api', () => { throw new HttpError(404, 'There is nothing at this address.'); });
app.use(errorHandler);

const port = Number(process.env.PORT) || 3000;
const host = process.env.HOST || '0.0.0.0';

const server = app.listen(port, host, async (failed) => {
  if (failed) return; // explained below
  console.log(`\nWebsite: http://${host}:${port}`);
  try {
    const [{ version }] = await query('SELECT VERSION() AS version');
    console.log(`Database: connected to ${config.database} at ${config.host}:${config.port} (${version})\n`);
  } catch (error) {
    const problem = connectionProblem(error);
    console.log(`Database: not connected. ${problem ? problem.title : error.message}`);
    if (problem) problem.steps.forEach((step) => console.log(`          ${step}`));
    console.log('');
  }
});
server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`Port ${port} is already in use. Close the other program, or set PORT=3001 in the .env file.`);
    process.exit(1);
  }
  throw error;
});
