import {
  Check,
  Copy,
  Download,
  Flame,
  GitBranch,
  History,
  RefreshCcw,
  Shuffle,
  Sparkles,
  Target,
  Trophy,
  Undo2,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import heroImage from './assets/streak-forge-hero.png'
import './App.css'

type Difficulty = 'Tiny' | 'Core' | 'Stretch'

type Quest = {
  id: string
  category: string
  detail: string
  difficulty: Difficulty
  points: number
  title: string
}

type Completion = Quest & {
  completedAt: string
  date: string
}

type StoredState = {
  completions: Completion[]
  currentDate: string
  currentQuest: Quest
}

type Stat = {
  label: string
  value: string
}

const STORAGE_KEY = 'streak-forge-state-v1'

const questBank: Quest[] = [
  {
    id: 'ui-motion-button',
    category: 'Frontend',
    detail: 'Ship one button with a deliberate hover, focus, and pressed state.',
    difficulty: 'Tiny',
    points: 20,
    title: 'Make one interaction feel expensive',
  },
  {
    id: 'readme-upgrade',
    category: 'Docs',
    detail: 'Add a screenshot slot, a roadmap, and a clean install section.',
    difficulty: 'Tiny',
    points: 15,
    title: 'Upgrade the README like a product page',
  },
  {
    id: 'empty-state',
    category: 'Product',
    detail: 'Design an empty state that still feels alive and useful.',
    difficulty: 'Core',
    points: 35,
    title: 'Create a premium empty state',
  },
  {
    id: 'local-storage',
    category: 'Frontend',
    detail: 'Persist one user action in localStorage and recover it on refresh.',
    difficulty: 'Core',
    points: 40,
    title: 'Make progress survive the reload',
  },
  {
    id: 'keyboard-flow',
    category: 'UX',
    detail: 'Tab through the main actions and fix one rough focus style.',
    difficulty: 'Tiny',
    points: 20,
    title: 'Polish the focus path',
  },
  {
    id: 'api-sketch',
    category: 'Backend',
    detail: 'Sketch one API contract in the README with request and response examples.',
    difficulty: 'Tiny',
    points: 25,
    title: 'Write tomorrow API before coding it',
  },
  {
    id: 'github-activity',
    category: 'GitHub',
    detail: 'Add a GitHub username field and store the selected handle.',
    difficulty: 'Core',
    points: 45,
    title: 'Prepare the GitHub connection',
  },
  {
    id: 'unit-test',
    category: 'Testing',
    detail: 'Extract one helper function and cover it with the smallest useful test.',
    difficulty: 'Stretch',
    points: 60,
    title: 'Carve out one tested function',
  },
  {
    id: 'calendar-grid',
    category: 'Frontend',
    detail: 'Render the last 14 days as a tiny contribution-style strip.',
    difficulty: 'Core',
    points: 45,
    title: 'Turn streaks into a visible pattern',
  },
  {
    id: 'deploy-notes',
    category: 'Ship',
    detail: 'Write a release note for what changed today and what ships next.',
    difficulty: 'Tiny',
    points: 15,
    title: 'Close the day with a tiny changelog',
  },
]

const formatDateKey = (date: Date) => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

const addDays = (date: Date, days: number) => {
  const nextDate = new Date(date)
  nextDate.setDate(nextDate.getDate() + days)

  return nextDate
}

const readDateKey = (dateKey: string) => {
  const [year, month, day] = dateKey.split('-').map(Number)

  return new Date(year, month - 1, day)
}

const hashString = (value: string) => {
  let hash = 0

  for (let index = 0; index < value.length; index += 1) {
    hash = (hash << 5) - hash + value.charCodeAt(index)
    hash |= 0
  }

  return Math.abs(hash)
}

const pickQuest = (dateKey: string, offset = 0) => {
  const index = (hashString(`${dateKey}-${offset}`) + offset) % questBank.length

  return questBank[index]
}

const loadState = (todayKey: string): StoredState => {
  if (typeof window === 'undefined') {
    return {
      completions: [],
      currentDate: todayKey,
      currentQuest: pickQuest(todayKey),
    }
  }

  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)

    if (!stored) {
      return {
        completions: [],
        currentDate: todayKey,
        currentQuest: pickQuest(todayKey),
      }
    }

    const parsed = JSON.parse(stored) as Partial<StoredState>
    const currentQuest =
      parsed.currentDate === todayKey && parsed.currentQuest
        ? parsed.currentQuest
        : pickQuest(todayKey)

    return {
      completions: Array.isArray(parsed.completions) ? parsed.completions : [],
      currentDate: todayKey,
      currentQuest,
    }
  } catch {
    return {
      completions: [],
      currentDate: todayKey,
      currentQuest: pickQuest(todayKey),
    }
  }
}

const calculateStreak = (completedDates: Set<string>, todayKey: string) => {
  let cursor = completedDates.has(todayKey)
    ? readDateKey(todayKey)
    : addDays(readDateKey(todayKey), -1)
  let streak = 0

  while (completedDates.has(formatDateKey(cursor))) {
    streak += 1
    cursor = addDays(cursor, -1)
  }

  return streak
}

const makeExport = (completions: Completion[]) => {
  const lines = [
    '# Streak Forge Log',
    '',
    `Generated: ${new Date().toLocaleString()}`,
    '',
    ...completions
      .slice()
      .sort((first, second) => second.date.localeCompare(first.date))
      .map(
        (completion) =>
          `- ${completion.date}: ${completion.title} (${completion.category}, ${completion.points} pts)`,
      ),
  ]

  return lines.join('\n')
}

function App() {
  const today = useMemo(() => new Date(), [])
  const todayKey = formatDateKey(today)
  const [{ completions, currentDate, currentQuest }, setState] = useState(() =>
    loadState(todayKey),
  )
  const [copied, setCopied] = useState(false)

  const completedDates = useMemo(
    () => new Set(completions.map((completion) => completion.date)),
    [completions],
  )
  const completedToday = completedDates.has(todayKey)
  const streak = calculateStreak(completedDates, todayKey)
  const totalPoints = completions.reduce(
    (sum, completion) => sum + completion.points,
    0,
  )
  const sortedHistory = completions
    .slice()
    .sort((first, second) => second.date.localeCompare(first.date))
    .slice(0, 6)
  const days = Array.from({ length: 14 }, (_, index) =>
    addDays(today, index - 13),
  )
  const stats: Stat[] = [
    { label: 'Active streak', value: `${streak}` },
    { label: 'Total points', value: `${totalPoints}` },
    { label: 'Quests done', value: `${completions.length}` },
  ]
  const commitCommand = `git add . && git commit -m "feat: complete ${todayKey} quest"`

  const persistState = (nextState: StoredState) => {
    setState(nextState)
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState))
  }

  const rerollQuest = () => {
    if (completedToday) {
      return
    }

    const offset = Date.now()
    const nextState = {
      completions,
      currentDate,
      currentQuest: pickQuest(todayKey, offset),
    }

    persistState(nextState)
  }

  const completeQuest = () => {
    if (completedToday) {
      return
    }

    persistState({
      completions: [
        ...completions,
        {
          ...currentQuest,
          completedAt: new Date().toISOString(),
          date: todayKey,
        },
      ],
      currentDate,
      currentQuest,
    })
  }

  const undoToday = () => {
    persistState({
      completions: completions.filter((completion) => completion.date !== todayKey),
      currentDate,
      currentQuest,
    })
  }

  const copyCommitCommand = async () => {
    try {
      await navigator.clipboard.writeText(commitCommand)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      setCopied(false)
    }
  }

  const exportLog = () => {
    const blob = new Blob([makeExport(completions)], {
      type: 'text/markdown;charset=utf-8',
    })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `streak-forge-${todayKey}.md`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  return (
    <main className="app-shell">
      <div className="texture" aria-hidden="true" />

      <header className="topbar">
        <a className="brand-mark" href="#today" aria-label="Streak Forge home">
          <span className="brand-icon">
            <Flame size={17} strokeWidth={2.4} />
          </span>
          <span>Streak Forge</span>
        </a>
        <nav className="nav-actions" aria-label="Primary">
          <a href="#history">History</a>
          <a href="https://github.com/new" target="_blank">
            GitHub
          </a>
        </nav>
      </header>

      <section className="hero-grid" id="today">
        <div className="hero-copy">
          <p className="eyebrow">
            <Sparkles size={16} />
            Daily build ritual
          </p>
          <h1>Forge the commit before the day wins.</h1>
          <div className="stat-strip" aria-label="Streak stats">
            {stats.map((stat) => (
              <div className="stat-item" key={stat.label}>
                <strong>{stat.value}</strong>
                <span>{stat.label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="visual-stage">
          <img
            alt="Dark workbench with a glowing streak grid"
            className="hero-art"
            src={heroImage}
          />
          <div className="scanline" aria-hidden="true" />
          <div className="today-stamp">
            <span>{today.toLocaleDateString(undefined, { weekday: 'short' })}</span>
            <strong>{todayKey}</strong>
          </div>
        </div>

        <section className="quest-panel" aria-labelledby="quest-title">
          <div className="panel-kicker">
            <Target size={16} />
            Today's quest
          </div>
          <div>
            <p className="quest-meta">
              {currentQuest.category} / {currentQuest.difficulty} /{' '}
              {currentQuest.points} pts
            </p>
            <h2 id="quest-title">{currentQuest.title}</h2>
            <p className="quest-detail">{currentQuest.detail}</p>
          </div>

          <div className="quest-actions">
            <button disabled={completedToday} type="button" onClick={rerollQuest}>
              <Shuffle size={17} />
              Generate
            </button>
            <button
              className="primary-action"
              disabled={completedToday}
              type="button"
              onClick={completeQuest}
            >
              <Check size={17} />
              {completedToday ? 'Done Today' : 'Mark Done'}
            </button>
          </div>
        </section>
      </section>

      <section className="workbench">
        <div className="timeline-panel">
          <div className="panel-heading">
            <div>
              <p className="panel-kicker">
                <Trophy size={16} />
                Last 14 days
              </p>
              <h2>Momentum map</h2>
            </div>
            {completedToday ? (
              <button aria-label="Undo today's completion" type="button" onClick={undoToday}>
                <Undo2 size={17} />
                Undo
              </button>
            ) : null}
          </div>

          <div className="day-grid" aria-label="Fourteen day streak grid">
            {days.map((day) => {
              const key = formatDateKey(day)
              const isComplete = completedDates.has(key)

              return (
                <div className="day-cell" data-complete={isComplete} key={key}>
                  <span>{day.toLocaleDateString(undefined, { weekday: 'short' })}</span>
                  <strong>{day.getDate()}</strong>
                </div>
              )
            })}
          </div>
        </div>

        <div className="command-panel">
          <p className="panel-kicker">
            <GitBranch size={16} />
            Commit command
          </p>
          <code>{commitCommand}</code>
          <div className="command-actions">
            <button type="button" onClick={copyCommitCommand}>
              <Copy size={17} />
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button type="button" onClick={exportLog}>
              <Download size={17} />
              Export
            </button>
          </div>
        </div>
      </section>

      <section className="history-panel" id="history">
        <div className="panel-heading">
          <div>
            <p className="panel-kicker">
              <History size={16} />
              Quest archive
            </p>
            <h2>Recent wins</h2>
          </div>
          <button disabled={completedToday} type="button" onClick={rerollQuest}>
            <RefreshCcw size={17} />
            New prompt
          </button>
        </div>

        <div className="history-list">
          {sortedHistory.length > 0 ? (
            sortedHistory.map((completion) => (
              <article className="history-item" key={`${completion.date}-${completion.id}`}>
                <div>
                  <span>{completion.date}</span>
                  <h3>{completion.title}</h3>
                </div>
                <strong>{completion.points} pts</strong>
              </article>
            ))
          ) : (
            <div className="empty-state">
              <Sparkles size={22} />
              <p>First win lands here after today's quest is marked done.</p>
            </div>
          )}
        </div>
      </section>
    </main>
  )
}

export default App
