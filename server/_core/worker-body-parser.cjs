// Express exposes these methods at import time. The Worker uses tRPC's
// request reader directly and does not register body-parser middleware.
function unsupportedParser() {
  throw new Error("Use the tRPC request reader in the Worker.");
}

exports.json = unsupportedParser;
exports.raw = unsupportedParser;
exports.text = unsupportedParser;
exports.urlencoded = unsupportedParser;
