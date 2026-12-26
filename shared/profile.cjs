// MSIX AppData virtualization differs across launchers. Share one per-user location.
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const id = createHash('sha256').update(os.homedir().toLowerCase()).digest('hex').slice(0,16);
module.exports = { localDir: path.resolve(__dirname, '..', '.local', id) };
