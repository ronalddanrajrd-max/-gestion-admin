const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { getDB, saveDB } = require('../../utils/database');
const { successEmbed, errorEmbed, warnEmbed, isMod, isAdmin, parseTime, formatTime, timestamp, sendModLog } = require('../../utils/helpers');

module.exports = [

  // ─── /ban ────────────────────────────────────────────────────
  {
    data: new SlashCommandBuilder()
      .setName('ban')
      .setDescription('Bannir un utilisateur')
      .addUserOption(o => o.setName('user').setDescription('Utilisateur').setRequired(true))
      .addStringOption(o => o.setName('raison').setDescription('Raison du ban').setRequired(false))
      .addIntegerOption(o => o.setName('delete_days').setDescription('Supprimer les messages (jours)').setMinValue(0).setMaxValue(7).setRequired(false)),

    async execute(interaction) {
      if (!isMod(interaction.member)) return interaction.reply({ embeds: [errorEmbed('Accès refusé', 'Permission insuffisante.')], ephemeral: true });

      const user = interaction.options.getUser('user');
      const raison = interaction.options.getString('raison') || 'Aucune raison fournie';
      const days = interaction.options.getInteger('delete_days') ?? 0;

      const member = await interaction.guild.members.fetch(user.id).catch(() => null);
      if (member && !member.bannable) return interaction.reply({ embeds: [errorEmbed('Impossible', 'Je ne peux pas bannir cet utilisateur.')], ephemeral: true });

      try {
        await user.send({ embeds: [warnEmbed(`Banni de ${interaction.guild.name}`, `**Raison:** ${raison}`)] }).catch(() => {});
        await interaction.guild.members.ban(user, { reason: raison, deleteMessageDays: days });
        await sendModLog(interaction.guild, 'BAN', interaction.user, user, raison, [{ name: '🗑️ Messages supprimés', value: `${days} jour(s)`, inline: true }]);
        return interaction.reply({ embeds: [successEmbed('Utilisateur banni', `${user} a été banni.\n**Raison:** ${raison}`)] });
      } catch (e) {
        return interaction.reply({ embeds: [errorEmbed('Erreur', `Impossible de bannir: ${e.message}`)], ephemeral: true });
      }
    }
  },

  // ─── /unban ──────────────────────────────────────────────────
  {
    data: new SlashCommandBuilder()
      .setName('unban')
      .setDescription('Débannir un utilisateur')
      .addStringOption(o => o.setName('user_id').setDescription('ID de l\'utilisateur').setRequired(true))
      .addStringOption(o => o.setName('raison').setDescription('Raison').setRequired(false)),

    async execute(interaction) {
      if (!isMod(interaction.member)) return interaction.reply({ embeds: [errorEmbed('Accès refusé', 'Permission insuffisante.')], ephemeral: true });

      const userId = interaction.options.getString('user_id');
      const raison = interaction.options.getString('raison') || 'Aucune raison';

      try {
        const ban = await interaction.guild.bans.fetch(userId);
        await interaction.guild.members.unban(userId, raison);
        await sendModLog(interaction.guild, 'UNBAN', interaction.user, ban.user, raison);
        return interaction.reply({ embeds: [successEmbed('Utilisateur débanni', `${ban.user.tag} a été débanni.\n**Raison:** ${raison}`)] });
      } catch {
        return interaction.reply({ embeds: [errorEmbed('Introuvable', 'Cet utilisateur n\'est pas banni.')], ephemeral: true });
      }
    }
  },

  // ─── /kick ───────────────────────────────────────────────────
  {
    data: new SlashCommandBuilder()
      .setName('kick')
      .setDescription('Expulser un membre')
      .addUserOption(o => o.setName('user').setDescription('Utilisateur').setRequired(true))
      .addStringOption(o => o.setName('raison').setDescription('Raison').setRequired(false)),

    async execute(interaction) {
      if (!isMod(interaction.member)) return interaction.reply({ embeds: [errorEmbed('Accès refusé', 'Permission insuffisante.')], ephemeral: true });

      const user = interaction.options.getUser('user');
      const raison = interaction.options.getString('raison') || 'Aucune raison';
      const member = await interaction.guild.members.fetch(user.id).catch(() => null);

      if (!member) return interaction.reply({ embeds: [errorEmbed('Introuvable', 'Membre introuvable.')], ephemeral: true });
      if (!member.kickable) return interaction.reply({ embeds: [errorEmbed('Impossible', 'Je ne peux pas kick cet utilisateur.')], ephemeral: true });

      await user.send({ embeds: [warnEmbed(`Expulsé de ${interaction.guild.name}`, `**Raison:** ${raison}`)] }).catch(() => {});
      await member.kick(raison);
      await sendModLog(interaction.guild, 'KICK', interaction.user, user, raison);
      return interaction.reply({ embeds: [successEmbed('Membre expulsé', `${user} a été expulsé.\n**Raison:** ${raison}`)] });
    }
  },

  // ─── /mute ───────────────────────────────────────────────────
  {
    data: new SlashCommandBuilder()
      .setName('mute')
      .setDescription('Rendre muet un membre (timeout)')
      .addUserOption(o => o.setName('user').setDescription('Utilisateur').setRequired(true))
      .addStringOption(o => o.setName('duree').setDescription('Durée (ex: 10m, 1h, 1d)').setRequired(true))
      .addStringOption(o => o.setName('raison').setDescription('Raison').setRequired(false)),

    async execute(interaction) {
      if (!isMod(interaction.member)) return interaction.reply({ embeds: [errorEmbed('Accès refusé', 'Permission insuffisante.')], ephemeral: true });

      const user = interaction.options.getUser('user');
      const dureeStr = interaction.options.getString('duree');
      const raison = interaction.options.getString('raison') || 'Aucune raison';
      const duree = parseTime(dureeStr);

      if (!duree) return interaction.reply({ embeds: [errorEmbed('Durée invalide', 'Format: `10m`, `1h`, `1d` (max 28j)')], ephemeral: true });
      if (duree > 2419200000) return interaction.reply({ embeds: [errorEmbed('Trop long', 'Maximum 28 jours.')], ephemeral: true });

      const member = await interaction.guild.members.fetch(user.id).catch(() => null);
      if (!member) return interaction.reply({ embeds: [errorEmbed('Introuvable', 'Membre introuvable.')], ephemeral: true });

      await member.timeout(duree, raison);
      await user.send({ embeds: [warnEmbed(`Mute dans ${interaction.guild.name}`, `**Durée:** ${formatTime(duree)}\n**Raison:** ${raison}`)] }).catch(() => {});
      await sendModLog(interaction.guild, 'MUTE', interaction.user, user, raison, [{ name: '⏱️ Durée', value: formatTime(duree), inline: true }]);
      return interaction.reply({ embeds: [successEmbed('Membre mute', `${user} est en timeout pendant **${formatTime(duree)}**.\n**Raison:** ${raison}`)] });
    }
  },

  // ─── /unmute ─────────────────────────────────────────────────
  {
    data: new SlashCommandBuilder()
      .setName('unmute')
      .setDescription('Retirer le mute d\'un membre')
      .addUserOption(o => o.setName('user').setDescription('Utilisateur').setRequired(true))
      .addStringOption(o => o.setName('raison').setDescription('Raison').setRequired(false)),

    async execute(interaction) {
      if (!isMod(interaction.member)) return interaction.reply({ embeds: [errorEmbed('Accès refusé', 'Permission insuffisante.')], ephemeral: true });

      const user = interaction.options.getUser('user');
      const raison = interaction.options.getString('raison') || 'Aucune raison';
      const member = await interaction.guild.members.fetch(user.id).catch(() => null);
      if (!member) return interaction.reply({ embeds: [errorEmbed('Introuvable', 'Membre introuvable.')], ephemeral: true });

      await member.timeout(null, raison);
      await sendModLog(interaction.guild, 'UNMUTE', interaction.user, user, raison);
      return interaction.reply({ embeds: [successEmbed('Mute retiré', `${user} peut de nouveau parler.`)] });
    }
  },

  // ─── /warn ───────────────────────────────────────────────────
  {
    data: new SlashCommandBuilder()
      .setName('warn')
      .setDescription('Avertir un membre')
      .addUserOption(o => o.setName('user').setDescription('Utilisateur').setRequired(true))
      .addStringOption(o => o.setName('raison').setDescription('Raison').setRequired(true)),

    async execute(interaction) {
      if (!isMod(interaction.member)) return interaction.reply({ embeds: [errorEmbed('Accès refusé', 'Permission insuffisante.')], ephemeral: true });

      const user = interaction.options.getUser('user');
      const raison = interaction.options.getString('raison');
      const db = getDB('warnings');

      if (!db[user.id]) db[user.id] = [];
      const warnId = `W-${Date.now()}`;
      db[user.id].push({ id: warnId, reason: raison, by: interaction.user.id, at: new Date().toISOString() });
      saveDB('warnings', db);

      const count = db[user.id].length;
      await user.send({ embeds: [warnEmbed(`Avertissement dans ${interaction.guild.name}`, `**Raison:** ${raison}\n**Avertissements:** ${count}/3`)] }).catch(() => {});

      // Auto-mute à 3 warns
      if (count >= 3) {
        const member = await interaction.guild.members.fetch(user.id).catch(() => null);
        if (member) {
          await member.timeout(3600000, 'Auto-mute: 3 avertissements');
          await sendModLog(interaction.guild, 'AUTO-MUTE (3 warns)', interaction.client.user, user, 'Accumulation de 3 avertissements');
        }
      }

      await sendModLog(interaction.guild, 'WARN', interaction.user, user, raison, [{ name: '📊 Total warns', value: `${count}`, inline: true }, { name: '🆔 ID', value: warnId, inline: true }]);
      return interaction.reply({ embeds: [warnEmbed('Avertissement envoyé', `${user} a reçu un avertissement.\n**Raison:** ${raison}\n**Total:** ${count} warn(s)\n**ID:** \`${warnId}\``)] });
    }
  },

  // ─── /warnings ───────────────────────────────────────────────
  {
    data: new SlashCommandBuilder()
      .setName('warnings')
      .setDescription('Voir les avertissements d\'un membre')
      .addUserOption(o => o.setName('user').setDescription('Utilisateur').setRequired(false)),

    async execute(interaction) {
      const user = interaction.options.getUser('user') || interaction.user;
      if (user.id !== interaction.user.id && !isMod(interaction.member)) {
        return interaction.reply({ embeds: [errorEmbed('Accès refusé', 'Tu peux seulement voir tes propres warns.')], ephemeral: true });
      }

      const db = getDB('warnings');
      const warns = db[user.id] || [];

      if (!warns.length) return interaction.reply({ embeds: [successEmbed('Aucun avertissement', `${user} n'a aucun avertissement.`)] });

      const list = warns.map((w, i) => `\`${w.id}\` **#${i + 1}** — ${w.reason} \n┗ ${timestamp(new Date(w.at))} par <@${w.by}>`).join('\n\n');

      return interaction.reply({
        embeds: [new EmbedBuilder()
          .setColor(0xFEE75C)
          .setTitle(`⚠️ Avertissements de ${user.tag}`)
          .setDescription(list)
          .setFooter({ text: `${warns.length} avertissement(s) total` })
          .setThumbnail(user.displayAvatarURL())
        ],
        ephemeral: !isMod(interaction.member)
      });
    }
  },

  // ─── /unwarn ─────────────────────────────────────────────────
  {
    data: new SlashCommandBuilder()
      .setName('unwarn')
      .setDescription('Retirer un avertissement')
      .addUserOption(o => o.setName('user').setDescription('Utilisateur').setRequired(true))
      .addStringOption(o => o.setName('id').setDescription('ID du warn (laisser vide = tous)').setRequired(false)),

    async execute(interaction) {
      if (!isMod(interaction.member)) return interaction.reply({ embeds: [errorEmbed('Accès refusé', 'Permission insuffisante.')], ephemeral: true });

      const user = interaction.options.getUser('user');
      const warnId = interaction.options.getString('id');
      const db = getDB('warnings');

      if (!db[user.id]?.length) return interaction.reply({ embeds: [infoEmbed('Aucun warn', `${user} n'a aucun avertissement.`)], ephemeral: true });

      if (warnId) {
        const before = db[user.id].length;
        db[user.id] = db[user.id].filter(w => w.id !== warnId);
        if (db[user.id].length === before) return interaction.reply({ embeds: [errorEmbed('Introuvable', `Le warn \`${warnId}\` n'existe pas.`)], ephemeral: true });
        saveDB('warnings', db);
        return interaction.reply({ embeds: [successEmbed('Warn retiré', `Le warn \`${warnId}\` de ${user} a été supprimé.`)] });
      } else {
        const count = db[user.id].length;
        db[user.id] = [];
        saveDB('warnings', db);
        return interaction.reply({ embeds: [successEmbed('Warns effacés', `Les **${count}** avertissement(s) de ${user} ont été supprimés.`)] });
      }
    }
  },

  // ─── /purge ──────────────────────────────────────────────────
  {
    data: new SlashCommandBuilder()
      .setName('purge')
      .setDescription('Supprimer des messages en masse')
      .addIntegerOption(o => o.setName('nombre').setDescription('Nombre de messages (1-100)').setRequired(true).setMinValue(1).setMaxValue(100))
      .addUserOption(o => o.setName('user').setDescription('Filtrer par utilisateur').setRequired(false))
      .addStringOption(o => o.setName('contient').setDescription('Filtrer par contenu').setRequired(false)),

    async execute(interaction) {
      if (!isMod(interaction.member)) return interaction.reply({ embeds: [errorEmbed('Accès refusé', 'Permission insuffisante.')], ephemeral: true });

      const nombre = interaction.options.getInteger('nombre');
      const user = interaction.options.getUser('user');
      const contient = interaction.options.getString('contient')?.toLowerCase();

      await interaction.deferReply({ ephemeral: true });

      let messages = await interaction.channel.messages.fetch({ limit: 100 });
      if (user) messages = messages.filter(m => m.author.id === user.id);
      if (contient) messages = messages.filter(m => m.content.toLowerCase().includes(contient));
      messages = [...messages.values()].slice(0, nombre);

      const deleted = await interaction.channel.bulkDelete(messages, true).catch(() => null);
      const count = deleted?.size || 0;

      await sendModLog(interaction.guild, 'PURGE', interaction.user, interaction.channel, `${count} messages supprimés${user ? ` de ${user.tag}` : ''}`);
      return interaction.editReply({ embeds: [successEmbed('Purge effectuée', `**${count}** message(s) supprimé(s) dans ${interaction.channel}.`)] });
    }
  },

  // ─── /slowmode ───────────────────────────────────────────────
  {
    data: new SlashCommandBuilder()
      .setName('slowmode')
      .setDescription('Définir le slowmode d\'un salon')
      .addIntegerOption(o => o.setName('secondes').setDescription('Délai en secondes (0 = désactiver)').setRequired(true).setMinValue(0).setMaxValue(21600))
      .addChannelOption(o => o.setName('salon').setDescription('Salon cible (défaut: actuel)').setRequired(false)),

    async execute(interaction) {
      if (!isMod(interaction.member)) return interaction.reply({ embeds: [errorEmbed('Accès refusé', 'Permission insuffisante.')], ephemeral: true });

      const secs = interaction.options.getInteger('secondes');
      const channel = interaction.options.getChannel('salon') || interaction.channel;

      await channel.setRateLimitPerUser(secs);
      return interaction.reply({ embeds: [successEmbed('Slowmode', secs === 0 ? `Slowmode désactivé dans ${channel}.` : `Slowmode de **${secs}s** activé dans ${channel}.`)] });
    }
  },

  // ─── /lock ───────────────────────────────────────────────────
  {
    data: new SlashCommandBuilder()
      .setName('lock')
      .setDescription('Verrouiller un salon')
      .addChannelOption(o => o.setName('salon').setDescription('Salon à verrouiller').setRequired(false))
      .addStringOption(o => o.setName('raison').setDescription('Raison').setRequired(false)),

    async execute(interaction) {
      if (!isMod(interaction.member)) return interaction.reply({ embeds: [errorEmbed('Accès refusé', 'Permission insuffisante.')], ephemeral: true });

      const channel = interaction.options.getChannel('salon') || interaction.channel;
      const raison = interaction.options.getString('raison') || 'Aucune raison';

      await channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { SendMessages: false });
      await channel.send({ embeds: [warnEmbed('🔒 Salon verrouillé', `**Raison:** ${raison}\n**Par:** ${interaction.user}`)] });
      return interaction.reply({ embeds: [successEmbed('Salon verrouillé', `${channel} a été verrouillé.`)] });
    }
  },

  // ─── /unlock ─────────────────────────────────────────────────
  {
    data: new SlashCommandBuilder()
      .setName('unlock')
      .setDescription('Déverrouiller un salon')
      .addChannelOption(o => o.setName('salon').setDescription('Salon à déverrouiller').setRequired(false)),

    async execute(interaction) {
      if (!isMod(interaction.member)) return interaction.reply({ embeds: [errorEmbed('Accès refusé', 'Permission insuffisante.')], ephemeral: true });

      const channel = interaction.options.getChannel('salon') || interaction.channel;
      await channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { SendMessages: null });
      await channel.send({ embeds: [successEmbed('🔓 Salon déverrouillé', `Le salon est à nouveau ouvert.`)] });
      return interaction.reply({ embeds: [successEmbed('Salon déverrouillé', `${channel} est maintenant accessible.`)] });
    }
  },

  // ─── /note ───────────────────────────────────────────────────
  {
    data: new SlashCommandBuilder()
      .setName('note')
      .setDescription('Ajouter une note sur un utilisateur (staff seulement)')
      .addSubcommand(sub => sub.setName('add').setDescription('Ajouter une note')
        .addUserOption(o => o.setName('user').setDescription('Utilisateur').setRequired(true))
        .addStringOption(o => o.setName('note').setDescription('Contenu de la note').setRequired(true))
      )
      .addSubcommand(sub => sub.setName('view').setDescription('Voir les notes d\'un utilisateur')
        .addUserOption(o => o.setName('user').setDescription('Utilisateur').setRequired(true))
      )
      .addSubcommand(sub => sub.setName('clear').setDescription('Effacer les notes d\'un utilisateur')
        .addUserOption(o => o.setName('user').setDescription('Utilisateur').setRequired(true))
      ),

    async execute(interaction) {
      if (!isMod(interaction.member)) return interaction.reply({ embeds: [errorEmbed('Accès refusé', 'Staff seulement.')], ephemeral: true });

      const sub = interaction.options.getSubcommand();
      const user = interaction.options.getUser('user');
      const db = getDB('notes');

      if (sub === 'add') {
        const note = interaction.options.getString('note');
        if (!db[user.id]) db[user.id] = [];
        db[user.id].push({ note, by: interaction.user.id, at: new Date().toISOString() });
        saveDB('notes', db);
        return interaction.reply({ embeds: [successEmbed('Note ajoutée', `Note sur ${user} enregistrée.`)], ephemeral: true });
      }

      if (sub === 'view') {
        const notes = db[user.id] || [];
        if (!notes.length) return interaction.reply({ embeds: [infoEmbed('Aucune note', `Aucune note sur ${user}.`)], ephemeral: true });
        const list = notes.map((n, i) => `**#${i + 1}** — ${n.note}\n┗ ${timestamp(new Date(n.at))} par <@${n.by}>`).join('\n\n');
        return interaction.reply({ embeds: [new EmbedBuilder().setColor(0x5865F2).setTitle(`📝 Notes sur ${user.tag}`).setDescription(list)], ephemeral: true });
      }

      if (sub === 'clear') {
        db[user.id] = [];
        saveDB('notes', db);
        return interaction.reply({ embeds: [successEmbed('Notes effacées', `Toutes les notes sur ${user} ont été supprimées.`)], ephemeral: true });
      }
    }
  },

  // ─── /userinfo ───────────────────────────────────────────────
  {
    data: new SlashCommandBuilder()
      .setName('userinfo')
      .setDescription('Informations détaillées sur un utilisateur')
      .addUserOption(o => o.setName('user').setDescription('Utilisateur').setRequired(false)),

    async execute(interaction) {
      const user = interaction.options.getUser('user') || interaction.user;
      const member = await interaction.guild.members.fetch(user.id).catch(() => null);
      const warns = getDB('warnings')[user.id]?.length || 0;
      const wl = getDB('whitelist').users.find(u => u.id === user.id);

      const roles = member?.roles.cache.filter(r => r.id !== interaction.guild.id).sort((a, b) => b.position - a.position).map(r => `${r}`).join(' ') || 'Aucun';

      return interaction.reply({
        embeds: [new EmbedBuilder()
          .setColor(member?.displayColor || 0x5865F2)
          .setTitle(`👤 ${user.tag}`)
          .setThumbnail(user.displayAvatarURL({ size: 256 }))
          .addFields(
            { name: '🆔 ID', value: user.id, inline: true },
            { name: '🤖 Bot', value: user.bot ? 'Oui' : 'Non', inline: true },
            { name: '📅 Compte créé', value: timestamp(user.createdAt), inline: true },
            { name: '📥 Rejoint le', value: member ? timestamp(member.joinedAt) : 'N/A', inline: true },
            { name: '⚠️ Warns', value: `${warns}`, inline: true },
            { name: '✅ Whitelist', value: wl ? `Oui — ${wl.products.join(', ')}` : 'Non', inline: true },
            { name: `🎭 Rôles (${member?.roles.cache.size - 1 || 0})`, value: roles.slice(0, 1024) || 'Aucun', inline: false }
          )
          .setFooter({ text: `Demandé par ${interaction.user.tag}` })
        ],
        ephemeral: !isMod(interaction.member)
      });
    }
  }
];

// Import manquant dans unwarn
const { infoEmbed } = require('../../utils/helpers');
