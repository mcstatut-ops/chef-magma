require('dotenv').config();
const { Client, GatewayIntentBits, PermissionsBitField } = require('discord.js');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
  ],
});

const MAX_TIMEOUT_MS = 28 * 24 * 60 * 60 * 1000;

function parseDuration(raw) {
  if (!raw) return null;
  const match = raw.trim().match(/^(\d+)(s|m|h|d)$/i);
  if (!match) return null;

  const value = parseInt(match[1], 10);
  const unit = match[2].toLowerCase();

  if (value <= 0) return null;

  const multipliers = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };

  const ms = value * multipliers[unit];
  if (ms > MAX_TIMEOUT_MS) return { error: 'exceeds_max' };
  return { ms, label: `${value}${unit}` };
}

client.once('ready', () => {
  console.log(`Logged in as ${client.user.tag}`);
});

client.on('messageCreate', async (message) => {
  if (message.author.bot || !message.guild) return;
  if (!message.content.startsWith('!out')) return;

  if (!message.member.permissions.has(PermissionsBitField.Flags.ModerateMembers)) {
    return message.reply('❌ You need the **Moderate Members** permission to use this command.');
  }

  const botMember = message.guild.members.me;
  if (!botMember || !botMember.permissions.has(PermissionsBitField.Flags.ModerateMembers)) {
    return message.reply('❌ I need the **Moderate Members** permission to time out members.');
  }

  const args = message.content.trim().split(/\s+/);
  const targetMention = args[1];
  const durationArg = args[2];
  const reason = args.slice(3).join(' ') || 'No reason provided';

  const targetMember = message.mentions.members.first();
  if (!targetMention || !targetMember) {
    return message.reply('❌ Usage: `!out @user <duration> <reason>` (e.g. `!out @user 10m spam`)');
  }

  if (targetMember.id === message.author.id) {
    return message.reply('❌ You cannot time yourself out.');
  }

  if (targetMember.id === botMember.id) {
    return message.reply('❌ I cannot time myself out.');
  }

  const parsed = parseDuration(durationArg);
  if (!parsed) {
    return message.reply('❌ Invalid duration. Use formats like `30s`, `5m`, `2h`, or `7d` (max `28d`).');
  }
  if (parsed.error === 'exceeds_max') {
    return message.reply('❌ Timeout duration cannot exceed **28 days**.');
  }

  if (!targetMember.moderatable || targetMember.roles.highest.position >= botMember.roles.highest.position) {
    return message.reply('❌ I cannot time out this member due to role hierarchy or server permissions.');
  }

  try {
    await targetMember.timeout(parsed.ms, reason);
    await message.reply(`✅ <@${targetMember.id}> has been timed out for ${parsed.label}.\n📝 Reason: ${reason}`);
  } catch (err) {
    console.error(err);
    await message.reply('❌ Failed to time out the member. Please check my role position and permissions.');
  }
});

client.login(process.env.DISCORD_TOKEN);
