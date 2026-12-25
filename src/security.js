// MySQL 8 logs in with caching_sha2_password, which needs either an encrypted
// connection or permission to fetch the server's public key.
const LOCAL = /^(localhost|::1|127\.\d+\.\d+\.\d+)$/i;

function securityOptions(host, verifyCertificate = true) {
  // On this computer nothing crosses a network, so fetching the key is safe.
  if (LOCAL.test(host)) return { allowPublicKeyRetrieval: true };
  // Anywhere else, encrypt the connection.
  return { ssl: { rejectUnauthorized: verifyCertificate } };
}

module.exports = { securityOptions };
