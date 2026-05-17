const { EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const ms = require('ms');

const COLORS = {
  success: 0x57F287,
  error: 0xED4245,
  warning: 0xFEE75C,
  info: 0x5865F2,
  mod: 0xEB459E,
  neutral: 0x2B2D31
};

// ─── Embeds ─────────────────────────────────────────────────────
function embed(type, title, description, fields = []) {
  const e = new EmbedBuilder()
    .setColor(COLORS[type] || COLORS.info)
    .setTimestamp();
  if (title) e.setTitle(title);
  if (description) e.setDescription(description);
  if (fields.length) e.addFields(fields);
  return e;
}

function successEmbed(title, desc) { return embed('success', `✅ ${title}`, desc); }
function errorEmbed(title, desc) { return embed('error', `❌ ${title}`, desc); }
function warnEmbed(title, desc) { return embed('warning', `⚠️ ${title}`, desc); }
function infoEmbed(title, desc) { return embed('info', `ℹ️ ${title}`, desc); }
function modEmbed(title, desc, fields) { return embed('mod', `🔨 ${title}`, desc, fields); }

// ─── Permissions ────────────────────────────────────────────────
function hasRole(member, roleId) {
  return member.roles.cache.has(roleId);
}

function isAdmin(member) {
  return member.permissions.has(PermissionFlagsBits.Administrator) ||
    member.roles.cache.has(process.env.ADMIN_ROLE_ID) ||
    member.roles.cache.has(process.env.OWNER_ROLE_ID);
}

function isMod(member) {
  return isAdmin(member) ||
    member.roles.cache.has(process.env.MOD_ROLE_ID) ||
    member.permissions.has(PermissionFlagsBits.ModerateMembers);
}

function isSupport(member) {
  return isMod(member) || member.roles.cache.has(process.env.SUPPORT_ROLE_ID);
}

// ─── Temps ──────────────────────────────────────────────────────
function parseTime(str) {
  const parsed = ms(str);
  return isNaN(parsed) ? null : parsed;
}

function formatTime(ms_) {
  const s = Math.floor(ms_ / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ${m % 60}m`;
  return `${Math.floor(h / 24)}j ${h % 24}h`;
}

function timestamp(date = new Date()) {
  return `<t:${Math.floor(date.getTime() / 1000)}:F>`;
}

function relativeTimestamp(date = new Date()) {
  return `<t:${Math.floor(date.getTime() / 1000)}:R>`;
}

// ─── Strings ────────────────────────────────────────────────────
function generateLicense(prefix = 'OKVEHUB') {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const segment = (len) => Array.from({ length: len }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `${prefix}-${segment(4)}-${segment(4)}-${segment(4)}-${segment(4)}`;
}

function truncate(str, max = 1024) {
  return str.length > max ? str.slice(0, max - 3) + '...' : str;
}

// ─── Logs ───────────────────────────────────────────────────────
async function sendLog(guild, channelEnv, embed_) {
  const ch = guild.channels.cache.get(process.env[channelEnv]);
  if (ch) await ch.send({ embeds: [embed_] }).catch(() => {});
}

async function sendModLog(guild, action, mod, target, reason, extra = []) {
  const e = modEmbed(action, null, [
    { name: '👤 Cible', value: `${target}`, inline: true },
    { name: '🛡️ Modérateur', value: `${mod}`, inline: true },
    { name: '📝 Raison', value: reason || 'Aucune raison fournie', inline: false },
    ...extra
  ]);
  await sendLog(guild, 'MOD_LOGS_CHANNEL_ID', e);
}

module.exports = {
  COLORS, embed, successEmbed, errorEmbed, warnEmbed, infoEmbed, modEmbed,
  hasRole, isAdmin, isMod, isSupport,
  parseTime, formatTime, timestamp, relativeTimestamp,
  generateLicense, truncate,
  sendLog, sendModLog
};
