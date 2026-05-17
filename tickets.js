const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits, ChannelType } = require('discord.js');
const { getDB, saveDB } = require('../../utils/database');
const { successEmbed, errorEmbed, infoEmbed, isAdmin, isMod, isSupport, timestamp } = require('../../utils/helpers');

// ─── Créer un ticket ────────────────────────────────────────────
async function createTicket(guild, user, category, topic) {
  const db = getDB('tickets');
  db.count = (db.count || 0) + 1;
  const ticketNum = String(db.count).padStart(4, '0');
  const channelName = `ticket-${ticketNum}-${user.username.toLowerCase().replace(/[^a-z0-9]/g, '')}`;

  const categoryChannel = guild.channels.cache.get(process.env.TICKETS_CATEGORY_ID);

  const channel = await guild.channels.create({
    name: channelName,
    type: ChannelType.GuildText,
    parent: categoryChannel?.id,
    topic: `Ticket de ${user.tag} | ${category}`,
    permissionOverwrites: [
      { id: guild.roles.everyone, deny: [PermissionFlagsBits.ViewChannel] },
      { id: user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles] },
      { id: process.env.SUPPORT_ROLE_ID, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] },
      { id: process.env.MOD_ROLE_ID, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] }
    ]
  });

  db.active[channel.id] = {
    id: ticketNum,
    userId: user.id,
    category,
    topic,
    createdAt: new Date().toISOString(),
    claimed: null,
    messages: 0
  };
  saveDB('tickets', db);

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('ticket_claim').setLabel('🙋 Prendre en charge').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('ticket_close').setLabel('🔒 Fermer').setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId('ticket_transcript').setLabel('📄 Transcript').setStyle(ButtonStyle.Secondary)
  );

  const CATEGORY_EMOJIS = { support: '🛠️', achat: '💳', bug: '🐛', autre: '❓' };

  await channel.send({
    content: `<@${user.id}> <@&${process.env.SUPPORT_ROLE_ID}>`,
    embeds: [new EmbedBuilder()
      .setColor(0x5865F2)
      .setTitle(`${CATEGORY_EMOJIS[category] || '🎫'} Ticket #${ticketNum} — ${category}`)
      .setDescription([
        `Bonjour ${user} !`,
        `Bienvenue dans ton ticket. Notre équipe va te répondre au plus vite.`,
        '',
        topic ? `**Sujet:** ${topic}` : '',
        '',
        '> Décris ton problème ou ta demande avec le plus de détails possible.'
      ].join('\n'))
      .addFields(
        { name: '👤 Utilisateur', value: `${user} (${user.tag})`, inline: true },
        { name: '📂 Catégorie', value: category, inline: true },
        { name: '📅 Ouvert le', value: timestamp(new Date()), inline: true }
      )
      .setFooter({ text: 'OkveHUB Support — Ticket #' + ticketNum })
    ],
    components: [row]
  });

  return { channel, ticketNum };
}

module.exports = [

  // ─── /ticket ─────────────────────────────────────────────────
  {
    data: new SlashCommandBuilder()
      .setName('ticket')
      .setDescription('Gérer les tickets support')
      .addSubcommand(sub => sub
        .setName('create')
        .setDescription('Ouvrir un ticket support')
        .addStringOption(o => o.setName('categorie').setDescription('Type de ticket').setRequired(true)
          .addChoices(
            { name: '🛠️ Support technique', value: 'support' },
            { name: '💳 Achat / Commande', value: 'achat' },
            { name: '🐛 Bug / Erreur', value: 'bug' },
            { name: '❓ Autre', value: 'autre' }
          ))
        .addStringOption(o => o.setName('sujet').setDescription('Résumé de ta demande').setRequired(false))
      )
      .addSubcommand(sub => sub
        .setName('close')
        .setDescription('Fermer le ticket actuel')
        .addStringOption(o => o.setName('raison').setDescription('Raison de fermeture').setRequired(false))
      )
      .addSubcommand(sub => sub
        .setName('claim')
        .setDescription('Prendre en charge ce ticket')
      )
      .addSubcommand(sub => sub
        .setName('add')
        .setDescription('Ajouter un utilisateur au ticket')
        .addUserOption(o => o.setName('user').setDescription('Utilisateur').setRequired(true))
      )
      .addSubcommand(sub => sub
        .setName('remove')
        .setDescription('Retirer un utilisateur du ticket')
        .addUserOption(o => o.setName('user').setDescription('Utilisateur').setRequired(true))
      )
      .addSubcommand(sub => sub
        .setName('list')
        .setDescription('Lister les tickets ouverts')
      )
      .addSubcommand(sub => sub
        .setName('stats')
        .setDescription('Statistiques des tickets')
      ),

    async execute(interaction) {
      const sub = interaction.options.getSubcommand();
      const db = getDB('tickets');

      // ── CREATE ────────────────────────────────────────────────
      if (sub === 'create') {
        const userTickets = Object.values(db.active).filter(t => t.userId === interaction.user.id);
        if (userTickets.length >= 2) return interaction.reply({ embeds: [errorEmbed('Limite atteinte', 'Tu as déjà 2 tickets ouverts. Ferme-en un avant d\'en créer un nouveau.')], ephemeral: true });

        const categorie = interaction.options.getString('categorie');
        const sujet = interaction.options.getString('sujet') || '';

        await interaction.deferReply({ ephemeral: true });
        const { channel, ticketNum } = await createTicket(interaction.guild, interaction.user, categorie, sujet);
        return interaction.editReply({ embeds: [successEmbed('Ticket créé !', `Ton ticket **#${ticketNum}** a été ouvert dans ${channel}.`)] });
      }

      // ── CLOSE ─────────────────────────────────────────────────
      if (sub === 'close') {
        const ticket = db.active[interaction.channel.id];
        if (!ticket) return interaction.reply({ embeds: [errorEmbed('Erreur', 'Ce salon n\'est pas un ticket.')], ephemeral: true });
        if (ticket.userId !== interaction.user.id && !isSupport(interaction.member)) {
          return interaction.reply({ embeds: [errorEmbed('Accès refusé', 'Seul le créateur du ticket ou le staff peut le fermer.')], ephemeral: true });
        }

        const raison = interaction.options.getString('raison') || 'Résolu';
        await interaction.reply({ embeds: [infoEmbed('Fermeture du ticket', `Ticket fermé par ${interaction.user}\n**Raison:** ${raison}\n\nLe salon sera supprimé dans 10 secondes.`)] });

        ticket.closedAt = new Date().toISOString();
        ticket.closedBy = interaction.user.id;
        ticket.closeReason = raison;
        db.closed.push(ticket);
        delete db.active[interaction.channel.id];
        saveDB('tickets', db);

        setTimeout(() => interaction.channel.delete().catch(() => {}), 10000);
        return;
      }

      // ── CLAIM ─────────────────────────────────────────────────
      if (sub === 'claim') {
        if (!isSupport(interaction.member)) return interaction.reply({ embeds: [errorEmbed('Accès refusé', 'Staff seulement.')], ephemeral: true });
        const ticket = db.active[interaction.channel.id];
        if (!ticket) return interaction.reply({ embeds: [errorEmbed('Erreur', 'Pas un ticket.')], ephemeral: true });
        if (ticket.claimed) return interaction.reply({ embeds: [warnEmbed('Déjà pris en charge', `Ce ticket est déjà géré par <@${ticket.claimed}>.`)], ephemeral: true });

        ticket.claimed = interaction.user.id;
        ticket.claimedAt = new Date().toISOString();
        saveDB('tickets', db);
        return interaction.reply({ embeds: [successEmbed('Ticket pris en charge', `${interaction.user} gère maintenant ce ticket.`)] });
      }

      // ── ADD ───────────────────────────────────────────────────
      if (sub === 'add') {
        if (!isSupport(interaction.member)) return interaction.reply({ embeds: [errorEmbed('Accès refusé', 'Staff seulement.')], ephemeral: true });
        const user = interaction.options.getUser('user');
        await interaction.channel.permissionOverwrites.edit(user.id, { ViewChannel: true, SendMessages: true });
        return interaction.reply({ embeds: [successEmbed('Utilisateur ajouté', `${user} a accès au ticket.`)] });
      }

      // ── REMOVE ────────────────────────────────────────────────
      if (sub === 'remove') {
        if (!isSupport(interaction.member)) return interaction.reply({ embeds: [errorEmbed('Accès refusé', 'Staff seulement.')], ephemeral: true });
        const user = interaction.options.getUser('user');
        await interaction.channel.permissionOverwrites.edit(user.id, { ViewChannel: false });
        return interaction.reply({ embeds: [successEmbed('Utilisateur retiré', `${user} n'a plus accès au ticket.`)] });
      }

      // ── LIST ──────────────────────────────────────────────────
      if (sub === 'list') {
        if (!isSupport(interaction.member)) return interaction.reply({ embeds: [errorEmbed('Accès refusé', 'Staff seulement.')], ephemeral: true });
        const actifs = Object.entries(db.active);
        if (!actifs.length) return interaction.reply({ embeds: [infoEmbed('Aucun ticket', 'Pas de ticket ouvert en ce moment.')] });

        const list = actifs.map(([chId, t]) => `**#${t.id}** — <@${t.userId}> | ${t.category} | <#${chId}>${t.claimed ? ` ✅ <@${t.claimed}>` : ' ⏳ Non pris'}`).join('\n');
        return interaction.reply({ embeds: [new EmbedBuilder().setColor(0x5865F2).setTitle(`🎫 Tickets ouverts (${actifs.length})`).setDescription(list)], ephemeral: true });
      }

      // ── STATS ─────────────────────────────────────────────────
      if (sub === 'stats') {
        if (!isMod(interaction.member)) return interaction.reply({ embeds: [errorEmbed('Accès refusé', 'Staff seulement.')], ephemeral: true });
        const actifs = Object.keys(db.active).length;
        const fermes = db.closed.length;
        const categories = db.closed.reduce((acc, t) => { acc[t.category] = (acc[t.category] || 0) + 1; return acc; }, {});

        return interaction.reply({
          embeds: [new EmbedBuilder()
            .setColor(0x5865F2)
            .setTitle('📊 Statistiques Tickets')
            .addFields(
              { name: '🟢 Ouverts', value: `${actifs}`, inline: true },
              { name: '🔴 Fermés', value: `${fermes}`, inline: true },
              { name: '📊 Total', value: `${actifs + fermes}`, inline: true },
              { name: '📂 Par catégorie', value: Object.entries(categories).map(([k, v]) => `${k}: **${v}**`).join('\n') || 'N/A', inline: false }
            )
          ]
        });
      }
    }
  },

  // ─── Panel de création de ticket ──────────────────────────────
  {
    data: new SlashCommandBuilder()
      .setName('ticket-panel')
      .setDescription('Envoyer le panel de création de tickets')
      .addChannelOption(o => o.setName('salon').setDescription('Salon cible').setRequired(false)),

    async execute(interaction) {
      if (!isAdmin(interaction.member)) return interaction.reply({ embeds: [errorEmbed('Accès refusé', 'Admins seulement.')], ephemeral: true });

      const channel = interaction.options.getChannel('salon') || interaction.channel;

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('open_ticket_support').setLabel('🛠️ Support').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('open_ticket_achat').setLabel('💳 Achat').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId('open_ticket_bug').setLabel('🐛 Bug').setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId('open_ticket_autre').setLabel('❓ Autre').setStyle(ButtonStyle.Primary)
      );

      await channel.send({
        embeds: [new EmbedBuilder()
          .setColor(0x5865F2)
          .setTitle('🎫 Support OkveHUB')
          .setDescription([
            '**Besoin d\'aide ? Ouvre un ticket !**',
            '',
            '🛠️ **Support** — Problème technique, installation, configuration',
            '💳 **Achat** — Commande, paiement, accès à un produit',
            '🐛 **Bug** — Signaler un bug dans un script',
            '❓ **Autre** — Toute autre demande',
            '',
            '> Notre équipe répond généralement sous **24h**.'
          ].join('\n'))
          .setFooter({ text: 'OkveHUB — 1 ticket à la fois max par membre' })
        ],
        components: [row]
      });

      return interaction.reply({ embeds: [successEmbed('Panel envoyé', `Le panel de tickets a été envoyé dans ${channel}.`)], ephemeral: true });
    }
  }
];

const { warnEmbed } = require('../../utils/helpers');
