// Eikō-Bot — auto-reaction + quest helper (CommonJS, discord.js v14)
require('dotenv').config();

const {
    Client,
    GatewayIntentBits,
    Partials,
    MessageType,
    EmbedBuilder,
} = require('discord.js');

// Load quests.json
let quests = [];
try {
    const questsData = require('./quests.json');
    quests = questsData.quests || [];
    console.log(`Loaded ${quests.length} quests from quests.json`);
} catch (err) {
    console.error('Could not load quests.json:', err.message);
}

/* =======================
   CONFIG
   ======================= */

// We are NOT requiring [PRACTICE] / [DAILY] tags right now.
// Bot will react to any qualifying message in approved channels.
const USE_TAGS = false;

// If you ever turn USE_TAGS = true again, these are the tags it will match:
const TAGS_REGEX = /^\s*\[(practice|daily|weekly)\]/i;

// Emoji to use when a tag is matched (only used if USE_TAGS === true)
const REACTION_BY_TAG = {
    practice: '⚡',
    daily: '⚡',
    weekly: '💮',
};

// Channels to allow reactions in ONLY.
const ALLOWED_CHANNEL_IDS = [
    '1430696821340110878', // #proof-hall
    '1430696816688500736', // #study-logs
    '1430696818886311956', // #daily-assignments / training-grounds
    '1430696830793941186', // #progress-logs
    '1430696819838423102', // #japanese-chat
    // add weekly-trials ID here later if you want reactions there
];

// Per-channel emoji override (optional).
// If you want certain channels to get 💮 instead of ⚡, set it here.
const CHANNEL_EMOJI = {
    // '1430696821340110878': '💮', // proof-hall gets 💮, for example
    // '1430696816688500736': '⚡',
};

// Default emoji if no channel override applies:
const DEFAULT_EMOJI = '⚡';

// Ignore replies (true = do NOT react to replies/threads)
const IGNORE_REPLIES = true;

// Cooldown settings
// 30 min ~= XP window in Tatsu
const COOLDOWN_MS = 30 * 60 * 1000;

// Scope: 'guild' = one cooldown per user across entire server
//        'channel' = separate cooldown per user per channel
const COOLDOWN_SCOPE = 'guild'; // 'guild' | 'channel'

/* =======================
   QUEST STATE
   ======================= */

// Track the "active" quest for each channel
// key: channelId -> { quest, date }
const activeQuestsByChannel = new Map();

/* =======================
   BOOT
   ======================= */

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMessageReactions,
    ],
    partials: [Partials.Channel, Partials.Message, Partials.Reaction],
});

client.once('ready', () => {
    console.log(`Eikō-Bot online as ${client.user.tag}`);
});

/* =======================
   HELPERS
   ======================= */

const cooldowns = new Map(); // key -> timestamp

function isReply(msg) {
    return Boolean(msg.reference) || msg.type === MessageType.Reply;
}

// only react in channels we explicitly allow
function inAllowedChannel(msg) {
    return ALLOWED_CHANNEL_IDS.includes(msg.channelId);
}

function extractTag(content) {
    const m = content.match(TAGS_REGEX);
    return m ? m[1].toLowerCase() : null;
}

function cooldownKey(msg) {
    if (COOLDOWN_SCOPE === 'channel') {
        return `${msg.guildId}:${msg.channelId}:${msg.author.id}`;
    }
    return `${msg.guildId}:${msg.author.id}`;
}

function withinCooldown(key) {
    const last = cooldowns.get(key) || 0;
    return Date.now() - last < COOLDOWN_MS;
}

function setCooldown(key) {
    cooldowns.set(key, Date.now());
}

// decides which emoji to react with
function chooseEmoji(msg, tag) {
    // 1) if tags are on & matched, that wins
    if (USE_TAGS && tag && REACTION_BY_TAG[tag]) {
        return REACTION_BY_TAG[tag];
    }
    // 2) channel-specific override
    if (CHANNEL_EMOJI[msg.channelId]) {
        return CHANNEL_EMOJI[msg.channelId];
    }
    // 3) fallback
    return DEFAULT_EMOJI;
}

/* =======================
   QUEST HELPERS
   ======================= */

// Level mapping:
// 1 = easy, 2 = medium, 3 = hard (add level 3 quests in quests.json later)
function getRandomQuestByLevel(level) {
    let filtered;

    if (!level) {
        // any quest
        filtered = quests;
    } else {
        filtered = quests.filter(q => q.level === level);
    }

    if (!filtered || filtered.length === 0) return null;

    const idx = Math.floor(Math.random() * filtered.length);
    return filtered[idx];
}

function buildSingleQuestEmbed(quest, difficultyLabel) {
    const todayStr = new Date().toISOString().slice(0, 10); // YYYY-MM-DD

    let titleIcon = '📝';
    if (difficultyLabel === 'easy') titleIcon = '🥋';
    if (difficultyLabel === 'medium') titleIcon = '⚔️';
    if (difficultyLabel === 'hard') titleIcon = '💀';

    const descLines = [
        `**Keyword:** \`${quest.keyword}\``,
        '',
        quest.prompt_en,
        quest.prompt_jp,
        '',
        `*Example:* ${quest.example}`,
        '',
        '➡ Post a Japanese sentence in this channel using the keyword!'
    ];

    return new EmbedBuilder()
        .setTitle(`${titleIcon} ${difficultyLabel ? difficultyLabel.toUpperCase() : 'QUEST'} — ${todayStr}`)
        .setDescription(descLines.join('\n'));
}

// check if a message in a channel clears that channel's active quest
// (green checkmark reaction removed)
function checkQuestCompletion(message) {
    const active = activeQuestsByChannel.get(message.channelId);
    if (!active || !active.quest) return;

    const content = (message.content || '').trim();
    if (!content) return;

    if (content.includes(active.quest.keyword)) {
        // Previously: message.react('✅').catch(() => null);
        // Completion detection is still possible later if you want to hook into this.
        return;
    }
}

/* =======================
   CORE
   ======================= */

client.on('messageCreate', async (message) => {
    try {
        // Ignore DMs, bots, system messages
        if (!message.guild) return;
        if (message.author.bot) return;
        if (message.system) return;

        const content = message.content || '';

        /* -----------------------
           QUEST COMMANDS
           ----------------------- */

        if (content === '!easyquest' || content === '!mediumquest' || content === '!hardquest' || content === '!quest') {
            let level = null;
            let label = 'quest';

            if (content === '!easyquest') {
                level = 1;
                label = 'easy';
            } else if (content === '!mediumquest') {
                level = 2;
                label = 'medium';
            } else if (content === '!hardquest') {
                level = 3;
                label = 'hard';
            } else {
                // !quest = any level
                level = null;
                label = 'quest';
            }

            const quest = getRandomQuestByLevel(level);
            if (!quest) {
                await message.reply("I don't have a quest for that difficulty yet — add more to `quests.json`!");
                return;
            }

            const embed = buildSingleQuestEmbed(quest, label);
            const todayStr = new Date().toISOString().slice(0, 10);

            // Store as active quest for this channel
            activeQuestsByChannel.set(message.channelId, {
                quest,
                date: todayStr,
            });

            await message.channel.send({ embeds: [embed] });
            return; // don't run XP reaction logic on the command
        }

        /* -----------------------
           XP REACTION LOGIC
           ----------------------- */

        // Ignore replies if configured
        if (IGNORE_REPLIES && isReply(message)) {
            // Still allow quest completion check
            checkQuestCompletion(message);
            return;
        }

        // Must be in our approved list of channels for XP reaction
        if (!inAllowedChannel(message)) {
            // But still let quests work anywhere
            checkQuestCompletion(message);
            return;
        }

        // Optional: If we ever flip USE_TAGS back on,
        // require a [PRACTICE]/[DAILY]/[WEEKLY] tag at start.
        let tag = null;
        if (USE_TAGS) {
            tag = extractTag(content);
            if (!tag) {
                checkQuestCompletion(message);
                return;
            }
        }

        // Cooldown check (for XP reaction)
        const key = cooldownKey(message);
        if (!withinCooldown(key)) {
            // React with emoji
            const emoji = chooseEmoji(message, tag);
            await message.react(emoji).catch(() => null);

            // Set cooldown
            setCooldown(key);
        }

        // After normal XP reaction, also check quests
        checkQuestCompletion(message);
    } catch (err) {
        console.error('messageCreate error:', err);
    }
});

/* =======================
   LOGIN
   ======================= */

const token = process.env.DISCORD_TOKEN;
if (!token) {
    console.error('Missing DISCORD_TOKEN in .env');
    process.exit(1);
}

client.login(token);
