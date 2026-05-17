const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');

const DEFAULTS = {
  whitelist: { users: [], guilds: [], licenses: {} },
  warnings: {},
  mutes: {},
  tickets: { count: 0, active: {}, closed: [] },
  notes: {},
  blacklist: { users: [], ips: [] },
  automod: {
    enabled: true,
    antiSpam: true,
    antiLinks: false,
    antiMassMention: true,
    bannedWords: [],
    maxMentions: 5,
    maxMessages: 5,
    spamInterval: 5000
  },
  shop: { items: [], transactions: [] },
  levels: {},
  reminders: [],
  giveaways: [],
  polls: {},
  serverStats: { joins: 0, leaves: 0, bans: 0, kicks: 0 }
};

function getDB(name) {
  const file = path.join(DATA_DIR, `${name}.json`);
  if (!fs.existsSync(file)) {
    fs.writeFileSync(file, JSON.stringify(DEFAULTS[name] || {}, null, 2));
  }
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function saveDB(name, data) {
  const file = path.join(DATA_DIR, `${name}.json`);
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

function initDB() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  for (const key of Object.keys(DEFAULTS)) {
    const file = path.join(DATA_DIR, `${key}.json`);
    if (!fs.existsSync(file)) {
      fs.writeFileSync(file, JSON.stringify(DEFAULTS[key], null, 2));
    }
  }
}

module.exports = { getDB, saveDB, initDB };
