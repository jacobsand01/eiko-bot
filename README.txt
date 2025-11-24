# 🥋 Eikō-Bot  
A custom-built Discord bot designed for **Eikō Academy** — a beginner-to-intermediate Japanese-learning community.  
Eikō-Bot provides **on-demand grammar practice quests**, keyword detection, and automatic XP reaction support.

Built with **Node.js** and **discord.js v14**.

---

## ✨ Features

### 📘 On-Demand Japanese Quests
Users can summon grammar-based study prompts anytime using:

!easyquest → N5 warm-ups
!mediumquest → N5–N4 practice
!hardquest → N3 challenges
!quest → random pull


Each quest includes:
- A grammar point  
- A keyword to practice  
- English + Japanese instructions  
- An example sentence  

The bot stores active quests per-channel and checks for keyword usage in replies.

---

## ⚡ XP Reaction System
Eikō-Bot automatically reacts to messages in approved channels using:
- A global or per-channel cooldown  
- Optional tag detection  
- Custom emoji per channel  

This encourages consistent posting and Japanese practice.

---

## 📁 Project Structure

eiko-bot/
│
├── index.js # main bot code
├── quests.json # grammar practice quests (N5–N3)
├── .env # bot token (not included in GitHub)
├── package.json
├── node_modules/
└── README.md


> ⚠️ `.env` and `node_modules` should **not** be uploaded. They are ignored via `.gitignore`.

---

## 🔧 Setup & Installation

1. Clone or download the repo:
```bash
git clone https://github.com/YOURUSERNAME/eiko-bot.git
cd eiko-bot

2. Install dependencies:
npm install

3. Create a .env file:
DISCORD_TOKEN=your_bot_token_here

4. Run the bot:
node index.js

🛠 Technologies Used

Node.js
Discord.js v14
JSON-based quest system
Per-channel state tracking

🌱 Roadmap

Daily auto-post quests
Leaderboards & streaks
Seasonal study arcs
User XP dashboards
Slash command support

💛 Credits
Developed by Jacob Sandlin for the Eikō Academy study community.
Always improving - suggestions welcome!

