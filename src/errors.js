const { config } = require('./db');

class HttpError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

// Turns a MySQL connection failure into something you can act on.
function connectionProblem(error) {
  const server = `${config.host}:${config.port}`;
  switch (error.code) {
    case 'ECONNREFUSED':
      return {
        title: `Nothing is answering at ${server}`,
        steps: [
          'Start the MySQL server. On Windows, open Services and start MySQL80.',
          'In MySQL Workbench, check that your connection opens, and that its host and port match the ones above.',
        ],
      };
    case 'ENOTFOUND':
    case 'EAI_AGAIN':
      return {
        title: `There is no server called ${config.host}`,
        steps: ['Copy the hostname from your MySQL Workbench connection and run "npm run setup" again.'],
      };
    case 'ETIMEDOUT':
    case 'EHOSTUNREACH':
      return {
        title: `${server} did not reply in time`,
        steps: ['Check that the server is reachable and that a firewall is not blocking the port.'],
      };
    case 'ER_ACCESS_DENIED_ERROR':
      return {
        title: `MySQL refused the password for ${config.user}`,
        steps: ['Run "npm run setup" and enter the same username and password you use in MySQL Workbench.'],
      };
    case 'HANDSHAKE_SSL_ERROR':
    case 'HANDSHAKE_NO_SSL_SUPPORT':
      return {
        title: `Could not make an encrypted connection to ${server}`,
        steps: ['Run "npm run setup" again. It checks the server\'s certificate and asks what to do.'],
      };
    case 'ER_DBACCESS_DENIED_ERROR':
    case 'ER_TABLEACCESS_DENIED_ERROR':
      return {
        title: `${config.user} is not allowed to use the ${config.database} database`,
        steps: [`In MySQL Workbench, grant ${config.user} access to ${config.database}, or run "npm run setup" with another user.`],
      };
    case 'ER_BAD_DB_ERROR':
      return {
        title: `The ${config.database} database does not exist yet`,
        steps: ['Run "npm run setup", or open database/schema.sql in MySQL Workbench and run it.'],
      };
    case 'ER_NO_SUCH_TABLE':
      return {
        title: `Some tables are missing from ${config.database}`,
        steps: ['Run "npm run setup", or open database/schema.sql in MySQL Workbench and run it.'],
      };
    case 'PROTOCOL_CONNECTION_LOST':
    case 'ECONNRESET':
    case 'ER_SERVER_SHUTDOWN':
      return {
        title: 'The connection to MySQL dropped',
        steps: ['Check that the MySQL server is still running, then try again.'],
      };
    default:
      return null;
  }
}

function errorHandler(error, req, res, next) {
  if (error instanceof HttpError) {
    return res.status(error.status).json({ error: error.message, fields: error.fields });
  }
  const connection = connectionProblem(error);
  if (connection) {
    return res.status(503).json({ error: connection.title, connection });
  }
  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'The request was not valid JSON.' });
  }
  if (error.code === 'ER_NO_REFERENCED_ROW_2') {
    return res.status(409).json({ error: 'A linked record no longer exists. Reload the page and try again.' });
  }
  if (error.code === 'ER_LOCK_DEADLOCK' || error.code === 'ER_LOCK_WAIT_TIMEOUT') {
    return res.status(409).json({ error: 'Someone else was saving at the same moment. Try again.' });
  }
  console.error(error);
  res.status(500).json({ error: 'The server hit an unexpected error. The details are in the terminal window.' });
}

module.exports = { HttpError, connectionProblem, errorHandler };
