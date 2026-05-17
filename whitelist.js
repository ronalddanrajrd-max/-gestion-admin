const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { getDB, saveDB } = require('../../utils/database');
const { successEmbed, errorEmbed, infoEmbed, isAdmin, isMod, generateLicense, timestamp, sendModLog } = require('../../utils/helpers');

module.exports = [

  // ─── /whitelist add ─────────────────────────────────────────────
  {
    data: new SlashCommandBuilder()
      .setName('whitelist')
      .setDescription('Gérer la whitelist OkveHUB')
      .addSubcommand(sub => sub
        .setName('add')
        .setDescription('Ajouter un utilisateur à la whitelist')
        .addUserOption(o => o.setName('user').setDescription('Utilisateur').setRequired(true))
        .addStringOption(o => o.setName('produit').setDescription('Produit acheté').setRequired(false))
        .addStringOption(o => o.setName('expiry').setDescription('Expiration (ex: 30d, 1y, lifetime)').setRequired(false))
      )
      .addSubcommand(sub => sub
        .setName('remove')
        .setDescription('Retirer un utilisateur de la whitelist')
        .addUserOption(o => o.setName('user').setDescription('Utilisateur').setRequired(true))
        .addStringOption(o => o.setName('raison').setDescription('Raison').setRequired(false))
      )
      .addSubcommand(sub => sub
        .setName('check')
        .setDescription('Vérifier le statut whitelist d\'un utilisateur')
        .addUserOption(o => o.setName('user').setDescription('Utilisateur').setRequired(false))
      )
      .addSubcommand(sub => sub
        .setName('list')
        .setDescription('Voir tous les membres whitelistés')
        .addIntegerOption(o => o.setName('page').setDescription('Page').setRequired(false))
      )
      .addSubcommand(sub => sub
        .setName('license')
        .setDescription('Générer une licence pour un produit')
        .addUserOption(o => o.setName('user').setDescription('Utilisateur').setRequired(true))
        .addStringOption(o => o.setName('produit').setDescription('Nom du produit').setRequired(true))
      )
      .addSubcommand(sub => sub
        .setName('verify')
        .setDescription('Vérifier une licence')
        .addStringOption(o => o.setName('licence').setDescription('Clé de licence').setRequired(true))
      )
      .addSubcommand(sub => sub
        .setName('revoke')
        .setDescription('Révoquer une licence')
        .addStringOption(o => o.setName('licence').setDescription('Clé de licence').setRequired(true))
        .addStringOption(o => o.setName('raison').setDescription('Raison').setRequired(false))
      )
      .addSubcommand(sub => sub
        .setName('sync')
        .setDescription('Synchroniser les rôles whitelist du serveur')
      ),

    async execute(interaction) {
      const sub = interaction.options.getSubcommand();
      const db = getDB('whitelist');
      const guild = interaction.guild;

      // ── ADD ──────────────────────────────────────────────────
      if (sub === 'add') {
        if (!isMod(interaction.member)) return interaction.reply({ embeds: [errorEmbed('Accès refusé', 'Tu n\'as pas la permission.')], ephemeral: true });

        const user = interaction.options.getUser('user');
        const produit = interaction.options.getString('produit') || 'Standard';
        const expiryStr = interaction.options.getString('expiry') || 'lifetime';

        let expiresAt = null;
        if (expiryStr !== 'lifetime') {
          const match = expiryStr.match(/^(\d+)(d|m|y)$/i);
          if (match) {
            const num = parseInt(match[1]);
            const unit = match[2].toLowerCase();
            const now = new Date();
            if (unit === 'd') now.setDate(now.getDate() + num);
            if (unit === 'm') now.setMonth(now.getMonth() + num);
            if (unit === 'y') now.setFullYear(now.getFullYear() + num);
            expiresAt = now.toISOString();
          }
        }

        const existing = db.users.find(u => u.id === user.id);
        if (existing) {
          existing.products = [...new Set([...existing.products, produit])];
          existing.expiresAt = expiresAt;
          existing.updatedAt = new Date().toISOString();
        } else {
          db.users.push({
            id: user.id,
            username: user.tag,
            products: [produit],
            addedBy: interaction.user.id,
            addedAt: new Date().toISOString(),
            expiresAt,
            updatedAt: new Date().toISOString()
          });
        }
        saveDB('whitelist', db);

        // Donner le rôle whitelist
        const member = await guild.members.fetch(user.id).catch(() => null);
        if (member && process.env.WHITELIST_ROLE_ID) {
          await member.roles.add(process.env.WHITELIST_ROLE_ID).catch(() => {});
        }
        if (member && process.env.CUSTOMER_ROLE_ID) {
          await member.roles.add(process.env.CUSTOMER_ROLE_ID).catch(() => {});
        }

        await sendModLog(guild, 'Whitelist Ajout', interaction.user, user, `Produit: ${produit} | Expiration: ${expiryStr}`);

        return interaction.reply({
          embeds: [new EmbedBuilder()
            .setColor(0x57F287)
            .setTitle('✅ Whitelist mise à jour')
            .setThumbnail(user.displayAvatarURL())
            .addFields(
              { name: '👤 Utilisateur', value: `${user} (${user.tag})`, inline: true },
              { name: '📦 Produit', value: produit, inline: true },
              { name: '⏰ Expiration', value: expiresAt ? timestamp(new Date(expiresAt)) : '♾️ À vie', inline: true },
              { name: '🛡️ Ajouté par', value: `${interaction.user}`, inline: true }
            )
            .setTimestamp()
          ]
        });
      }

      // ── REMOVE ───────────────────────────────────────────────
      if (sub === 'remove') {
        if (!isMod(interaction.member)) return interaction.reply({ embeds: [errorEmbed('Accès refusé', 'Permission manquante.')], ephemeral: true });

        const user = interaction.options.getUser('user');
        const raison = interaction.options.getString('raison') || 'Aucune raison';
        const idx = db.users.findIndex(u => u.id === user.id);

        if (idx === -1) return interaction.reply({ embeds: [errorEmbed('Non trouvé', 'Cet utilisateur n\'est pas dans la whitelist.')], ephemeral: true });

        db.users.splice(idx, 1);
        saveDB('whitelist', db);

        const member = await guild.members.fetch(user.id).catch(() => null);
        if (member && process.env.WHITELIST_ROLE_ID) {
          await member.roles.remove(process.env.WHITELIST_ROLE_ID).catch(() => {});
        }

        await sendModLog(guild, 'Whitelist Retrait', interaction.user, user, raison);
        return interaction.reply({ embeds: [successEmbed('Whitelist mise à jour', `${user} a été retiré de la whitelist.\n**Raison:** ${raison}`)] });
      }

      // ── CHECK ────────────────────────────────────────────────
      if (sub === 'check') {
        const user = interaction.options.getUser('user') || interaction.user;
        const entry = db.users.find(u => u.id === user.id);

        if (!entry) {
          return interaction.reply({
            embeds: [new EmbedBuilder()
              .setColor(0xED4245)
              .setTitle('❌ Non whitelisté')
              .setDescription(`${user} n'est pas dans la whitelist OkveHUB.`)
              .setThumbnail(user.displayAvatarURL())
            ],
            ephemeral: true
          });
        }

        const expired = entry.expiresAt && new Date(entry.expiresAt) < new Date();
        const userLicenses = Object.entries(db.licenses || {}).filter(([, l]) => l.userId === user.id);

        return interaction.reply({
          embeds: [new EmbedBuilder()
            .setColor(expired ? 0xFEE75C : 0x57F287)
            .setTitle(`${expired ? '⚠️' : '✅'} Statut Whitelist — ${user.tag}`)
            .setThumbnail(user.displayAvatarURL())
            .addFields(
              { name: '📦 Produits', value: entry.products.join(', ') || 'Aucun', inline: true },
              { name: '⏰ Expiration', value: entry.expiresAt ? (expired ? '❌ Expiré' : timestamp(new Date(entry.expiresAt))) : '♾️ À vie', inline: true },
              { name: '📅 Ajouté le', value: timestamp(new Date(entry.addedAt)), inline: true },
              { name: '🔑 Licences', value: userLicenses.length > 0 ? userLicenses.map(([k, l]) => `\`${k}\` — ${l.product}`).join('\n') : 'Aucune licence', inline: false }
            )
          ],
          ephemeral: !isMod(interaction.member)
        });
      }

      // ── LIST ─────────────────────────────────────────────────
      if (sub === 'list') {
        if (!isMod(interaction.member)) return interaction.reply({ embeds: [errorEmbed('Accès refusé', 'Permission manquante.')], ephemeral: true });

        const page = (interaction.options.getInteger('page') || 1) - 1;
        const perPage = 10;
        const total = db.users.length;
        const items = db.users.slice(page * perPage, (page + 1) * perPage);

        if (items.length === 0) return interaction.reply({ embeds: [infoEmbed('Whitelist vide', 'Aucun membre whitelisté pour le moment.')] });

        const list = items.map((u, i) => {
          const expired = u.expiresAt && new Date(u.expiresAt) < new Date();
          return `${page * perPage + i + 1}. <@${u.id}> — ${u.products.join(', ')} ${expired ? '❌' : '✅'}`;
        }).join('\n');

        return interaction.reply({
          embeds: [new EmbedBuilder()
            .setColor(0x5865F2)
            .setTitle(`📋 Whitelist OkveHUB — Page ${page + 1}`)
            .setDescription(list)
            .setFooter({ text: `${total} membres whitelistés au total` })
          ]
        });
      }

      // ── LICENSE ──────────────────────────────────────────────
      if (sub === 'license') {
        if (!isMod(interaction.member)) return interaction.reply({ embeds: [errorEmbed('Accès refusé', 'Permission manquante.')], ephemeral: true });

        const user = interaction.options.getUser('user');
        const produit = interaction.options.getString('produit');
        const key = generateLicense('OKVEHUB');

        if (!db.licenses) db.licenses = {};
        db.licenses[key] = {
          userId: user.id,
          username: user.tag,
          product: produit,
          createdBy: interaction.user.id,
          createdAt: new Date().toISOString(),
          active: true,
          usages: 0
        };
        saveDB('whitelist', db);

        // DM l'utilisateur avec sa licence
        try {
          await user.send({
            embeds: [new EmbedBuilder()
              .setColor(0x5865F2)
              .setTitle('🔑 Ta licence OkveHUB')
              .setDescription(`Merci pour ton achat ! Voici ta clé de licence.`)
              .addFields(
                { name: '📦 Produit', value: produit, inline: true },
                { name: '🔑 Clé de licence', value: `\`\`\`${key}\`\`\``, inline: false },
                { name: '⚠️ Important', value: 'Ne partage **jamais** cette clé. Elle est liée à ton compte.', inline: false }
              )
              .setFooter({ text: 'OkveHUB — Support disponible via /ticket' })
            ]
          });
        } catch (_) {}

        return interaction.reply({
          embeds: [successEmbed('Licence générée', `Licence créée pour ${user}\n\`\`\`${key}\`\`\`\nL'utilisateur a été notifié en DM.`)],
          ephemeral: true
        });
      }

      // ── VERIFY ───────────────────────────────────────────────
      if (sub === 'verify') {
        const key = interaction.options.getString('licence').toUpperCase();
        const license = db.licenses?.[key];

        if (!license) return interaction.reply({ embeds: [errorEmbed('Licence invalide', 'Cette clé de licence est introuvable.')], ephemeral: true });

        const status = license.active ? '✅ Active' : '❌ Révoquée';
        return interaction.reply({
          embeds: [new EmbedBuilder()
            .setColor(license.active ? 0x57F287 : 0xED4245)
            .setTitle('🔑 Vérification de licence')
            .addFields(
              { name: '🔑 Clé', value: `\`${key}\``, inline: false },
              { name: '👤 Propriétaire', value: `<@${license.userId}> (${license.username})`, inline: true },
              { name: '📦 Produit', value: license.product, inline: true },
              { name: '📊 Statut', value: status, inline: true },
              { name: '📅 Créée le', value: timestamp(new Date(license.createdAt)), inline: true }
            )
          ],
          ephemeral: true
        });
      }

      // ── REVOKE ───────────────────────────────────────────────
      if (sub === 'revoke') {
        if (!isAdmin(interaction.member)) return interaction.reply({ embeds: [errorEmbed('Accès refusé', 'Admins seulement.')], ephemeral: true });

        const key = interaction.options.getString('licence').toUpperCase();
        const raison = interaction.options.getString('raison') || 'Aucune raison';

        if (!db.licenses?.[key]) return interaction.reply({ embeds: [errorEmbed('Introuvable', 'Cette licence n\'existe pas.')], ephemeral: true });

        db.licenses[key].active = false;
        db.licenses[key].revokedAt = new Date().toISOString();
        db.licenses[key].revokedBy = interaction.user.id;
        db.licenses[key].revokeReason = raison;
        saveDB('whitelist', db);

        await sendModLog(guild, 'Licence révoquée', interaction.user, `Licence: ${key}`, raison);
        return interaction.reply({ embeds: [successEmbed('Licence révoquée', `La licence \`${key}\` a été révoquée.\n**Raison:** ${raison}`)] });
      }

      // ── SYNC ─────────────────────────────────────────────────
      if (sub === 'sync') {
        if (!isAdmin(interaction.member)) return interaction.reply({ embeds: [errorEmbed('Accès refusé', 'Admins seulement.')], ephemeral: true });

        await interaction.deferReply();
        let added = 0, removed = 0, expired = 0;
        const members = await guild.members.fetch();

        for (const u of db.users) {
          const member = members.get(u.id);
          if (!member) continue;

          const isExpired = u.expiresAt && new Date(u.expiresAt) < new Date();
          if (isExpired) {
            if (member.roles.cache.has(process.env.WHITELIST_ROLE_ID)) {
              await member.roles.remove(process.env.WHITELIST_ROLE_ID).catch(() => {});
              expired++;
            }
          } else {
            if (!member.roles.cache.has(process.env.WHITELIST_ROLE_ID)) {
              await member.roles.add(process.env.WHITELIST_ROLE_ID).catch(() => {});
              added++;
            }
          }
        }

        return interaction.editReply({
          embeds: [successEmbed('Sync terminée', `✅ Rôles ajoutés: **${added}**\n❌ Licences expirées: **${expired}**\n🔄 Traités: **${db.users.length}**`)]
        });
      }
    }
  }
];
