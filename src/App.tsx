import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  Download,
  ExternalLink,
  Flame,
  GitBranch,
  History,
  Radio,
  RefreshCcw,
  Search,
  ShieldCheck,
  Shuffle,
  Target,
  Terminal,
  Trophy,
  Undo2,
  User,
  Wifi,
} from 'lucide-react'
import type { FormEvent } from 'react'
import { useCallback, useEffect, useMemo, useState } from 'react'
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

type GitHubPush = {
  commitCount: number
  commitUrl: string
  createdAt: string
  date: string
  id: string
  message: string
  repo: string
  repoUrl: string
}

type StoredState = {
  completions: Completion[]
  currentDate: string
  currentQuest: Quest
  detectedPushes: GitHubPush[]
}

type GitHubActivity = {
  checkedAt?: string
  message: string
  pushes: GitHubPush[]
  status: 'idle' | 'loading' | 'connected' | 'empty' | 'error'
}

type GitHubEvent = {
  created_at: string
  id: string
  payload?: {
    commits?: Array<{
      message?: string
      sha?: string
    }>
  }
  repo?: {
    name?: string
  }
  type: string
}

type TimelineItem = {
  date: string
  detail: string
  href?: string
  id: string
  meta: string
  title: string
  type: 'github' | 'quest'
}

const STORAGE_KEY = 'streak-forge-state-v2'
const LEGACY_STORAGE_KEY = 'streak-forge-state-v1'
const GITHUB_USER_KEY = 'streak-forge-github-user-v1'
const DEFAULT_GITHUB_USER = 'Eclipxse'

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
    detail: 'Connect your username and let public push events update the streak.',
    difficulty: 'Core',
    points: 45,
    title: 'Wire the streak to GitHub',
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
    detail: 'Render recent coding days as a contribution-style strip.',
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

const createDefaultState = (todayKey: string): StoredState => ({
  completions: [],
  currentDate: todayKey,
  currentQuest: pickQuest(todayKey),
  detectedPushes: [],
})

const normalizeUsername = (value: string) => value.trim().replace(/^@+/, '')

const loadGithubUser = () => {
  if (typeof window === 'undefined') {
    return DEFAULT_GITHUB_USER
  }

  return (
    normalizeUsername(window.localStorage.getItem(GITHUB_USER_KEY) ?? '') ||
    DEFAULT_GITHUB_USER
  )
}

const loadState = (todayKey: string): StoredState => {
  if (typeof window === 'undefined') {
    return createDefaultState(todayKey)
  }

  try {
    const stored =
      window.localStorage.getItem(STORAGE_KEY) ??
      window.localStorage.getItem(LEGACY_STORAGE_KEY)

    if (!stored) {
      return createDefaultState(todayKey)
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
      detectedPushes: Array.isArray(parsed.detectedPushes)
        ? parsed.detectedPushes
        : [],
    }
  } catch {
    return createDefaultState(todayKey)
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

const mergePushes = (existingPushes: GitHubPush[], nextPushes: GitHubPush[]) => {
  const byId = new Map<string, GitHubPush>()

  for (const push of [...existingPushes, ...nextPushes]) {
    byId.set(push.id, push)
  }

  return Array.from(byId.values())
    .sort((first, second) => second.createdAt.localeCompare(first.createdAt))
    .slice(0, 80)
}

const normalizePushEvents = (events: GitHubEvent[]) =>
  events
    .filter((event) => event.type === 'PushEvent' && event.repo?.name)
    .map((event) => {
      const commits = event.payload?.commits ?? []
      const latestCommit = commits[commits.length - 1]
      const repo = event.repo?.name ?? ''
      const sha = latestCommit?.sha
      const message =
        latestCommit?.message?.split('\n')[0] || `${commits.length || 1} pushed commit`

      return {
        commitCount: commits.length || 1,
        commitUrl: sha ? `https://github.com/${repo}/commit/${sha}` : `https://github.com/${repo}`,
        createdAt: event.created_at,
        date: formatDateKey(new Date(event.created_at)),
        id: event.id,
        message,
        repo,
        repoUrl: `https://github.com/${repo}`,
      }
    })

const makeExport = (items: TimelineItem[]) => {
  const lines = [
    '# Streak Forge Log',
    '',
    `Generated: ${new Date().toLocaleString()}`,
    '',
    ...items.map((item) => `- ${item.date}: ${item.title} (${item.meta})`),
  ]

  return lines.join('\n')
}

function App() {
  const today = useMemo(() => new Date(), [])
  const todayKey = formatDateKey(today)
  const [{ completions, currentDate, currentQuest, detectedPushes }, setState] =
    useState(() => loadState(todayKey))
  const [githubUser, setGithubUser] = useState(loadGithubUser)
  const [draftGithubUser, setDraftGithubUser] = useState(githubUser)
  const [copied, setCopied] = useState(false)
  const [githubActivity, setGithubActivity] = useState<GitHubActivity>({
    message: 'Ready to sync public GitHub pushes.',
    pushes: [],
    status: 'idle',
  })

  const fetchGithubActivity = useCallback(
    async (targetUser: string, silent = false) => {
      const username = normalizeUsername(targetUser)

      if (!username) {
        setGithubActivity({
          message: 'Add a GitHub username.',
          pushes: [],
          status: 'idle',
        })
        return
      }

      if (!silent) {
        setGithubActivity((current) => ({
          ...current,
          message: `Checking @${username}...`,
          status: 'loading',
        }))
      }

      try {
        const response = await fetch(
          `https://api.github.com/users/${encodeURIComponent(
            username,
          )}/events/public?per_page=60`,
          {
            headers: {
              Accept: 'application/vnd.github+json',
            },
          },
        )

        if (!response.ok) {
          const rateRemaining = response.headers.get('x-ratelimit-remaining')
          const message =
            response.status === 404
              ? `Could not find @${username}.`
              : rateRemaining === '0'
                ? 'GitHub rate limit hit. Try again later.'
                : `GitHub returned ${response.status}.`

          setGithubActivity({
            checkedAt: new Date().toISOString(),
            message,
            pushes: [],
            status: 'error',
          })
          return
        }

        const events = (await response.json()) as GitHubEvent[]
        const pushes = normalizePushEvents(events)

        setState((previous) => {
          const nextState = {
            ...previous,
            detectedPushes: mergePushes(previous.detectedPushes, pushes),
          }
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState))

          return nextState
        })

        const todaysPushes = pushes.filter((push) => push.date === todayKey)

        setGithubActivity({
          checkedAt: new Date().toISOString(),
          message:
            todaysPushes.length > 0
              ? `${todaysPushes.length} push event${
                  todaysPushes.length === 1 ? '' : 's'
                } found today.`
              : 'No public push found for today yet.',
          pushes,
          status: todaysPushes.length > 0 ? 'connected' : 'empty',
        })
      } catch {
        setGithubActivity({
          checkedAt: new Date().toISOString(),
          message: 'GitHub check failed. Network or CORS may be blocking it.',
          pushes: [],
          status: 'error',
        })
      }
    },
    [todayKey],
  )

  useEffect(() => {
    void fetchGithubActivity(githubUser)

    const intervalId = window.setInterval(() => {
      void fetchGithubActivity(githubUser, true)
    }, 120_000)

    return () => window.clearInterval(intervalId)
  }, [fetchGithubActivity, githubUser])

  const githubPushDates = useMemo(
    () => new Set(detectedPushes.map((push) => push.date)),
    [detectedPushes],
  )
  const manualDates = useMemo(
    () => new Set(completions.map((completion) => completion.date)),
    [completions],
  )
  const completedDates = useMemo(
    () => new Set([...manualDates, ...githubPushDates]),
    [githubPushDates, manualDates],
  )
  const manualCompletedToday = manualDates.has(todayKey)
  const githubCompletedToday = githubPushDates.has(todayKey)
  const completedToday = completedDates.has(todayKey)
  const todayPushes = detectedPushes.filter((push) => push.date === todayKey)
  const streak = calculateStreak(completedDates, todayKey)
  const days = Array.from({ length: 21 }, (_, index) =>
    addDays(today, index - 20),
  )
  const timelineItems = useMemo<TimelineItem[]>(
    () =>
      [
        ...detectedPushes.map((push) => ({
          date: push.date,
          detail: push.message,
          href: push.commitUrl,
          id: `github-${push.id}`,
          meta: `${push.repo} / ${push.commitCount} commit${
            push.commitCount === 1 ? '' : 's'
          }`,
          title: 'GitHub push detected',
          type: 'github' as const,
        })),
        ...completions.map((completion) => ({
          date: completion.date,
          detail: completion.detail,
          id: `quest-${completion.date}-${completion.id}`,
          meta: `${completion.category} / ${completion.points} pts`,
          title: completion.title,
          type: 'quest' as const,
        })),
      ]
        .sort((first, second) => second.date.localeCompare(first.date))
        .slice(0, 8),
    [completions, detectedPushes],
  )
  const latestPush = detectedPushes[0]
  const todayStatus = githubCompletedToday
    ? 'Push detected'
    : manualCompletedToday
      ? 'Quest saved'
      : 'Waiting for push'
  const githubSignalStatus = githubCompletedToday
    ? 'connected'
    : githubActivity.status
  const githubSignalMessage = githubCompletedToday
    ? `${todayPushes.length} push event${
        todayPushes.length === 1 ? '' : 's'
      } saved today.`
    : githubActivity.message
  const statusDetail = githubCompletedToday
    ? latestPush?.repo ?? 'GitHub activity'
    : manualCompletedToday
      ? 'Manual completion counted'
      : `Watching @${githubUser}`
  const commitCommand = `git add . && git commit -m "feat: complete ${todayKey} quest" && git push`

  const persistState = (nextState: StoredState) => {
    setState(nextState)
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState))
  }

  const saveGithubUser = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const username = normalizeUsername(draftGithubUser)
    setDraftGithubUser(username)
    setGithubUser(username)
    window.localStorage.setItem(GITHUB_USER_KEY, username)
    void fetchGithubActivity(username)
  }

  const rerollQuest = () => {
    if (completedToday) {
      return
    }

    persistState({
      completions,
      currentDate,
      currentQuest: pickQuest(todayKey, Date.now()),
      detectedPushes,
    })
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
      detectedPushes,
    })
  }

  const undoToday = () => {
    persistState({
      completions: completions.filter((completion) => completion.date !== todayKey),
      currentDate,
      currentQuest,
      detectedPushes: detectedPushes.filter((push) => push.date !== todayKey),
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
    const blob = new Blob([makeExport(timelineItems)], {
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
      <div className="ambient-grid" aria-hidden="true" />

      <header className="topbar">
        <a className="brand-mark" href="#today" aria-label="Streak Forge home">
          <span className="brand-icon">
            <Flame size={17} strokeWidth={2.4} />
          </span>
          <span>Streak Forge</span>
        </a>

        <div className="topbar-status" data-state={completedToday ? 'done' : 'open'}>
          {completedToday ? <CheckCircle2 size={16} /> : <Clock3 size={16} />}
          <span>{todayStatus}</span>
        </div>
      </header>

      <section className="dashboard-grid" id="today">
        <section className="today-panel">
          <div className="today-copy">
            <p className="section-kicker">
              <CalendarDays size={16} />
              {today.toLocaleDateString(undefined, {
                day: 'numeric',
                month: 'short',
                weekday: 'short',
              })}
            </p>
            <h1>{completedToday ? 'Your streak is locked.' : 'Push today, keep the chain alive.'}</h1>
            <p>{statusDetail}</p>
          </div>

          <div className="hero-window" aria-hidden="true">
            <img src={heroImage} alt="" />
            <div className="hero-scan" />
          </div>

          <div className="metric-row" aria-label="Streak stats">
            <div>
              <strong>{streak}</strong>
              <span>Streak</span>
            </div>
            <div>
              <strong>{detectedPushes.length}</strong>
              <span>Pushes</span>
            </div>
            <div>
              <strong>{completions.length}</strong>
              <span>Quests</span>
            </div>
          </div>
        </section>

        <section className="github-panel" aria-labelledby="github-title">
          <div className="panel-heading">
            <div>
              <p className="section-kicker">
                <Radio size={16} />
                Live signal
              </p>
              <h2 id="github-title">GitHub activity</h2>
            </div>
            <button
              aria-label="Refresh GitHub activity"
              type="button"
              onClick={() => void fetchGithubActivity(githubUser)}
            >
              <RefreshCcw size={17} />
              Refresh
            </button>
          </div>

          <form className="github-form" onSubmit={saveGithubUser}>
            <label htmlFor="github-user">
              <User size={16} />
              <span>GitHub username</span>
            </label>
            <div className="input-row">
              <input
                id="github-user"
                placeholder="username"
                type="text"
                value={draftGithubUser}
                onChange={(event) => setDraftGithubUser(event.target.value)}
              />
              <button type="submit">
                <Search size={17} />
                Connect
              </button>
            </div>
          </form>

          <div className="signal-card" data-state={githubSignalStatus}>
            <div className="signal-icon">
              {githubSignalStatus === 'error' ? (
                <AlertCircle size={22} />
              ) : (
                <Wifi size={22} />
              )}
            </div>
            <div>
              <strong>{githubSignalMessage}</strong>
              <span>
                {githubActivity.checkedAt
                  ? `Checked ${new Date(githubActivity.checkedAt).toLocaleTimeString()}`
                  : 'Auto-refreshing every 2 minutes'}
              </span>
            </div>
          </div>

          <div className="push-list" aria-label="Latest GitHub pushes">
            {todayPushes.length > 0 ? (
              todayPushes.slice(0, 3).map((push) => (
                <a
                  className="push-item"
                  href={push.commitUrl}
                  key={push.id}
                  rel="noreferrer"
                  target="_blank"
                >
                  <GitBranch size={17} />
                  <span>
                    <strong>{push.repo}</strong>
                    <small>{push.message}</small>
                  </span>
                  <ArrowUpRight size={16} />
                </a>
              ))
            ) : (
              <div className="push-empty">
                <ShieldCheck size={18} />
                <span>Public pushes from @{githubUser} will appear here.</span>
              </div>
            )}
          </div>
        </section>

        <section className="quest-panel" aria-labelledby="quest-title">
          <div className="panel-heading">
            <div>
              <p className="section-kicker">
                <Target size={16} />
                Backup quest
              </p>
              <h2 id="quest-title">{currentQuest.title}</h2>
            </div>
            <span className="quest-pill">
              {currentQuest.category} / {currentQuest.difficulty}
            </span>
          </div>

          <p className="quest-detail">{currentQuest.detail}</p>

          <div className="action-row">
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
              {completedToday ? 'Complete' : 'Mark done'}
            </button>
          </div>
        </section>

        <section className="streak-panel" aria-labelledby="streak-title">
          <div className="panel-heading">
            <div>
              <p className="section-kicker">
                <Trophy size={16} />
                Momentum
              </p>
              <h2 id="streak-title">21-day grid</h2>
            </div>
            {completedToday ? (
              <button type="button" onClick={undoToday}>
                <Undo2 size={17} />
                Undo today
              </button>
            ) : null}
          </div>

          <div className="day-grid" aria-label="Twenty-one day streak grid">
            {days.map((day) => {
              const key = formatDateKey(day)
              const hasPush = githubPushDates.has(key)
              const hasManual = manualDates.has(key)
              const isComplete = hasPush || hasManual

              return (
                <div
                  className="day-cell"
                  data-complete={isComplete}
                  data-source={hasPush ? 'github' : hasManual ? 'manual' : 'open'}
                  key={key}
                  title={`${key}${isComplete ? ' complete' : ' open'}`}
                >
                  <span>{day.toLocaleDateString(undefined, { weekday: 'short' })}</span>
                  <strong>{day.getDate()}</strong>
                </div>
              )
            })}
          </div>
        </section>

        <section className="command-panel" aria-labelledby="command-title">
          <div>
            <p className="section-kicker">
              <Terminal size={16} />
              Ship line
            </p>
            <h2 id="command-title">Commit and push</h2>
          </div>
          <code>{commitCommand}</code>
          <div className="action-row">
            <button type="button" onClick={copyCommitCommand}>
              <Copy size={17} />
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button type="button" onClick={exportLog}>
              <Download size={17} />
              Export log
            </button>
          </div>
        </section>

        <section className="history-panel" id="history">
          <div className="panel-heading">
            <div>
              <p className="section-kicker">
                <History size={16} />
                Timeline
              </p>
              <h2>Recent activity</h2>
            </div>
            <span className="history-count">{timelineItems.length} items</span>
          </div>

          <div className="history-list">
            {timelineItems.length > 0 ? (
              timelineItems.map((item) =>
                item.href ? (
                  <a
                    className="history-item"
                    href={item.href}
                    key={item.id}
                    rel="noreferrer"
                    target="_blank"
                  >
                    <Activity size={17} />
                    <span>
                      <small>{item.date} / {item.meta}</small>
                      <strong>{item.detail}</strong>
                    </span>
                    <ExternalLink size={16} />
                  </a>
                ) : (
                  <article className="history-item" key={item.id}>
                    <Activity size={17} />
                    <span>
                      <small>{item.date} / {item.meta}</small>
                      <strong>{item.title}</strong>
                    </span>
                  </article>
                ),
              )
            ) : (
              <div className="empty-state">
                <Flame size={18} />
                <span>No activity logged yet.</span>
              </div>
            )}
          </div>
        </section>
      </section>
    </main>
  )
}

export default App
