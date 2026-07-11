# Streak Forge

A gothic-seraph daily coding cockpit for keeping a GitHub streak alive.

Streak Forge watches a chosen GitHub repository, gives you a small backup quest
for the day, tracks completed days in localStorage, and prepares a commit command
so the daily ritual stays focused.

## Features

- Daily coding quest generator
- GitHub username connection
- Direct watched-repository commit detection
- Public GitHub Events fallback when no watched repo is set
- Automatic refresh every 2 minutes
- One-click completion for today's quest
- Active streak, push count, and quest stats
- 21-day momentum grid
- LocalStorage persistence
- Markdown export of completed quests
- Copyable Git commit command
- Gothic angel ink visual system

## Tech

- React
- TypeScript
- Vite
- lucide-react

## Run Locally

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
```

## Daily Roadmap

1. Day 1: MVP quest tracker and visual system
2. Day 2: GitHub username input and watched-repository push detection
3. Day 3: Private repo support with a GitHub token or backend proxy
4. Day 4: Contribution-style heatmap
5. Day 5: Difficulty and category filters
6. Day 6: Weekly Markdown progress report
7. Day 7: Deploy and add screenshots

## Suggested First Commit

```bash
git add .
git commit -m "feat: launch streak forge mvp"
```
