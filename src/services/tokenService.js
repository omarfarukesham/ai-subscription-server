const crypto = require("crypto");

// Generates a high-entropy opaque token for CLI sessions.
// We never persist the raw token — only its SHA-256 hash — so a DB leak
// can't be replayed against the CLI auth path.
const generateCliToken = () => {
  const raw = crypto.randomBytes(32).toString("hex");
  const prefix = "scai_";
  return prefix + raw;
};

const hashToken = (token) =>
  crypto.createHash("sha256").update(token).digest("hex");

module.exports = {
  generateCliToken,
  hashToken,
};
