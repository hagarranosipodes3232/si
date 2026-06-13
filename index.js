require("dotenv").config();

const express = require("express");
const {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
  SlashCommandBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  StringSelectMenuBuilder,
  EmbedBuilder
} = require("discord.js");

const { GoogleGenerativeAI } = require("@google/generative-ai");

const app = express();
const client = new Client({
  intents: [GatewayIntentBits.Guilds]
});

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

const setupDescriptions = new Map();
const setupPlans = new Map();

const inviteURL = `https://discord.com/oauth2/authorize?client_id=${process.env.CLIENT_ID}&permissions=8&scope=bot%20applications.commands`;

// =======================
// WEB INVITE
// =======================

app.get("/", (req, res) => {
  res.send(`
  <html>
  <head>
    <title>AI Server Builder</title>
    <style>
      body {
        background:#0f172a;
        color:white;
        font-family:Arial;
        text-align:center;
        padding-top:120px;
      }
      .box {
        background:#111827;
        padding:40px;
        border-radius:20px;
        display:inline-block;
        box-shadow:0 0 30px rgba(0,0,0,.4);
      }
      a {
        background:#5865F2;
        color:white;
        padding:15px 25px;
        border-radius:12px;
        text-decoration:none;
        font-weight:bold;
        display:inline-block;
        margin-top:20px;
      }
    </style>
  </head>
  <body>
    <div class="box">
      <h1>🤖 AI Server Builder</h1>
      <p>Crea servidores de Discord automáticamente con IA.</p>
      <a href="${inviteURL}">➕ Añadir bot a servidor</a>
    </div>
  </body>
  </html>
  `);
});

app.get("/invite", (req, res) => {
  res.redirect(inviteURL);
});

app.listen(process.env.PORT || 3000, () => {
  console.log(`🌐 Web online en puerto ${process.env.PORT || 3000}`);
});

// =======================
// DISCORD BOT
// =======================

client.once("ready", async () => {
  console.log(`✅ Bot conectado como ${client.user.tag}`);

  const rest = new REST({ version: "10" }).setToken(process.env.TOKEN);

  const commands = [
    new SlashCommandBuilder()
      .setName("crear-servidor")
      .setDescription("Crear estructura del servidor con IA"),

    new SlashCommandBuilder()
      .setName("invite-bot")
      .setDescription("Obtener enlace para invitar el bot")
  ];

  await rest.put(
    Routes.applicationCommands(process.env.CLIENT_ID),
    { body: commands.map(cmd => cmd.toJSON()) }
  );

  console.log("✅ Comandos registrados: /crear-servidor y /invite-bot");
});

client.on("interactionCreate", async interaction => {
  try {
    // /invite-bot
    if (interaction.isChatInputCommand() && interaction.commandName === "invite-bot") {
      const embed = new EmbedBuilder()
        .setTitle("🤖 AI Server Builder")
        .setDescription("Agregá este bot a otro servidor desde la web.")
        .setColor("#5865F2");

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setLabel("🌐 Abrir web")
          .setStyle(ButtonStyle.Link)
          .setURL(process.env.BASE_URL || inviteURL),

        new ButtonBuilder()
          .setLabel("➕ Añadir bot")
          .setStyle(ButtonStyle.Link)
          .setURL(inviteURL)
      );

      return interaction.reply({
        embeds: [embed],
        components: [row],
        ephemeral: true
      });
    }

    // /crear-servidor
    if (interaction.isChatInputCommand() && interaction.commandName === "crear-servidor") {
      const modal = new ModalBuilder()
        .setCustomId("crear_servidor_modal")
        .setTitle("Crear servidor con IA");

      const descripcion = new TextInputBuilder()
        .setCustomId("descripcion")
        .setLabel("Describí cómo querés tu servidor")
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder("Ej: comunidad con verificación, reglas, logs, staff y soporte")
        .setRequired(true);

      modal.addComponents(
        new ActionRowBuilder().addComponents(descripcion)
      );

      return interaction.showModal(modal);
    }

    // Modal descripción
    if (interaction.isModalSubmit() && interaction.customId === "crear_servidor_modal") {
      const descripcion = interaction.fields.getTextInputValue("descripcion");

      setupDescriptions.set(interaction.user.id, descripcion);

      const menu = new StringSelectMenuBuilder()
        .setCustomId("select_server_style")
        .setPlaceholder("Elegí un estilo visual")
        .addOptions(
          {
            label: "Premium",
            description: "Diseño elegante con emojis y separadores",
            value: "premium",
            emoji: "👑"
          },
          {
            label: "Futurista",
            description: "Estilo tecnológico moderno",
            value: "futurista",
            emoji: "🤖"
          },
          {
            label: "Gamer",
            description: "Ideal para comunidades gamer",
            value: "gamer",
            emoji: "🎮"
          },
          {
            label: "Minimalista",
            description: "Simple, limpio y ordenado",
            value: "minimalista",
            emoji: "✨"
          },
          {
            label: "Oscuro",
            description: "Serio, staff, logs y seguridad",
            value: "oscuro",
            emoji: "🖤"
          }
        );

      return interaction.reply({
        content: "✅ Descripción recibida. Elegí el estilo visual:",
        components: [new ActionRowBuilder().addComponents(menu)],
        ephemeral: true
      });
    }

    // Selección de estilo
    if (interaction.isStringSelectMenu() && interaction.customId === "select_server_style") {
      await interaction.deferUpdate();

      const descripcion = setupDescriptions.get(interaction.user.id);

      if (!descripcion) {
        return interaction.editReply({
          content: "❌ No encontré la descripción. Usá /crear-servidor de nuevo.",
          components: []
        });
      }

      const estilo = interaction.values[0];

      await interaction.editReply({
        content: `🤖 Generando servidor con estilo **${estilo}**...`,
        components: []
      });

      const model = genAI.getGenerativeModel({
        model: "gemini-2.5-flash"
      });

      const prompt = `
Respondé SOLO JSON válido. Sin markdown.

El usuario quiere crear un servidor de Discord con esta descripción:
"${descripcion}"

Estilo visual elegido:
"${estilo}"

Generá esta estructura:

{
  "roles": ["rol1", "rol2"],
  "categories": [
    {
      "name": "Nombre categoría con emoji y diseño",
      "channels": [
        { "name": "emoji┃nombre-canal", "type": "text" }
      ]
    }
  ]
}

Reglas:
- Máximo 6 categorías.
- Máximo 5 canales por categoría.
- Usá emojis en categorías y canales.
- Usá diseño bonito según el estilo visual elegido.
- Los canales deben estar en minúscula.
- No uses espacios en nombres de canales.
- Usá guiones, puntos o símbolos decorativos.
- No crees tiendas ni ventas si el usuario no lo pidió.
- Incluí logs si el usuario pide logs.
- Incluí staff si el usuario pide staff.
- Incluí verificación si el usuario la pide.
- Incluí soporte si el usuario lo pide.
- No crees nada peligroso.
`;

      console.log("🤖 Enviando pedido a Gemini...");

      let result;

      try {
        result = await Promise.race([
          model.generateContent(prompt),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error("Gemini tardó demasiado")), 20000)
          )
        ]);
      } catch (error) {
        console.log("❌ Error Gemini:", error);
        return interaction.editReply("❌ Gemini tardó mucho o falló. Probá de nuevo.");
      }

      const raw = result.response.text();

      console.log("✅ Respuesta Gemini:");
      console.log(raw);

      let plan;

      try {
        plan = JSON.parse(raw.trim());
      } catch (error) {
        console.log("❌ JSON inválido:", raw);
        return interaction.editReply("❌ La IA respondió mal. Probá de nuevo.");
      }

      setupPlans.set(interaction.user.id, plan);

      const preview =
        `🤖 **Plan generado por IA**\n\n` +
        `🎨 **Estilo:** ${estilo}\n\n` +
        `**Roles:**\n${(plan.roles || []).map(r => `- ${r}`).join("\n")}\n\n` +
        `**Categorías y canales:**\n` +
        (plan.categories || []).map(cat =>
          `\n📁 **${cat.name}**\n` +
          (cat.channels || []).map(ch => `- #${ch.name}`).join("\n")
        ).join("\n");

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`confirm_create_server_${interaction.user.id}`)
          .setLabel("✅ Crear servidor")
          .setStyle(ButtonStyle.Success),

        new ButtonBuilder()
          .setCustomId("cancel_create_server")
          .setLabel("❌ Cancelar")
          .setStyle(ButtonStyle.Danger)
      );

      return interaction.editReply({
        content: preview.slice(0, 1900),
        components: [row]
      });
    }

    // Cancelar
    if (interaction.isButton() && interaction.customId === "cancel_create_server") {
      setupPlans.delete(interaction.user.id);
      setupDescriptions.delete(interaction.user.id);

      return interaction.reply({
        content: "❌ Creación cancelada.",
        ephemeral: true
      });
    }

    // Confirmar creación
    if (interaction.isButton() && interaction.customId.startsWith("confirm_create_server_")) {
      await interaction.deferReply({ ephemeral: true });

      const plan = setupPlans.get(interaction.user.id);

      if (!plan) {
        return interaction.editReply("❌ No encontré el plan. Usá /crear-servidor de nuevo.");
      }

      const guild = interaction.guild;

      for (const roleName of plan.roles || []) {
        await guild.roles.create({
          name: roleName,
          reason: "Servidor creado con IA"
        }).catch(console.error);
      }

      for (const cat of plan.categories || []) {
        const category = await guild.channels.create({
          name: cat.name,
          type: ChannelType.GuildCategory
        });

        for (const ch of cat.channels || []) {
          await guild.channels.create({
            name: ch.name,
            type: ChannelType.GuildText,
            parent: category.id
          }).catch(console.error);
        }
      }

      setupPlans.delete(interaction.user.id);
      setupDescriptions.delete(interaction.user.id);

      return interaction.editReply("✅ Servidor creado correctamente con IA.");
    }

  } catch (error) {
    console.log("❌ Error general:", error);

    if (!interaction.replied && !interaction.deferred) {
      return interaction.reply({
        content: "❌ Ocurrió un error.",
        ephemeral: true
      }).catch(() => {});
    }
  }
});

client.login(process.env.TOKEN);