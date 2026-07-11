import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock3,
  Command,
  Copy,
  Database,
  Download,
  ExternalLink,
  Flame,
  Gauge,
  GitBranch,
  GitCommitHorizontal,
  History,
  Layers3,
  ListFilter,
  Radar,
  RefreshCcw,
  Route,
  Search,
  ShieldCheck,
  Shuffle,
  SlidersHorizontal,
  SquareActivity,
  Target,
  Terminal,
  TrendingUp,
  Undo2,
  User,
  Wifi,
  Workflow,
  Zap,
} from 'lucide-react'
import type { FormEvent } from 'react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import gothicSeraph from './assets/gothic-seraph.png'
import './App.css'

type Difficulty = 'Tiny' | 'Core' | 'Stretch'
type ActivityFilter = 'all' | 'github' | 'quest'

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

type GitHubCommit = {
  commit: {
    author?: {
      date?: string
    }
    message?: string
  }
  html_url: string
  sha: string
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

type RepoSummary = {
  commits: number
  lastPush: string
  name: string
  pushes: number
  url: string
}

const STORAGE_KEY = 'streak-forge-state-v2'
const LEGACY_STORAGE_KEY = 'streak-forge-state-v1'
const GITHUB_USER_KEY = 'streak-forge-github-user-v1'
const WATCHED_REPO_KEY = 'streak-forge-watched-repo-v1'
const DEFAULT_GITHUB_USER = 'Eclipxse'
const DEFAULT_WATCHED_REPO = 'Eclipxse/Streak_firge'

const questBank: Quest[] = [
  {
    id: 'ui-motion-button',
    category: 'Frontend',
    detail: 'Ship one button with deliberate hover, focus, and pressed states.',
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
const normalizeRepoName = (value: string) =>
  value.trim().replace(/^https:\/\/github\.com\//, '').replace(/\/+$/, '')

const loadGithubUser = () => {
  if (typeof window === 'undefined') {
    return DEFAULT_GITHUB_USER
  }

  return (
    normalizeUsername(window.localStorage.getItem(GITHUB_USER_KEY) ?? '') ||
    DEFAULT_GITHUB_USER
  )
}

const loadWatchedRepo = () => {
  if (typeof window === 'undefined') {
    return DEFAULT_WATCHED_REPO
  }

  return (
    normalizeRepoName(window.localStorage.getItem(WATCHED_REPO_KEY) ?? '') ||
    DEFAULT_WATCHED_REPO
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
    .slice(0, 100)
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
        id: sha ? `commit-${sha}` : `event-${event.id}`,
        message,
        repo,
        repoUrl: `https://github.com/${repo}`,
      }
    })

const normalizeRepoCommits = (repo: string, commits: GitHubCommit[]) =>
  commits.map((commit) => ({
    commitCount: 1,
    commitUrl: commit.html_url,
    createdAt: commit.commit.author?.date ?? new Date().toISOString(),
    date: formatDateKey(new Date(commit.commit.author?.date ?? Date.now())),
    id: `commit-${commit.sha}`,
    message: commit.commit.message?.split('\n')[0] || 'Commit pushed',
    repo,
    repoUrl: `https://github.com/${repo}`,
  }))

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

const formatRelativeTime = (isoDate?: string) => {
  if (!isoDate) {
    return 'No sync yet'
  }

  const deltaMs = Date.now() - new Date(isoDate).getTime()
  const minutes = Math.max(0, Math.floor(deltaMs / 60_000))

  if (minutes < 1) {
    return 'Just now'
  }

  if (minutes < 60) {
    return `${minutes}m ago`
  }

  const hours = Math.floor(minutes / 60)

  if (hours < 24) {
    return `${hours}h ago`
  }

  return `${Math.floor(hours / 24)}d ago`
}

function App() {
  const today = useMemo(() => new Date(), [])
  const todayKey = formatDateKey(today)
  const [{ completions, currentDate, currentQuest, detectedPushes }, setState] =
    useState(() => loadState(todayKey))
  const [githubUser, setGithubUser] = useState(loadGithubUser)
  const [watchedRepo, setWatchedRepo] = useState(loadWatchedRepo)
  const [draftGithubUser, setDraftGithubUser] = useState(githubUser)
  const [draftWatchedRepo, setDraftWatchedRepo] = useState(watchedRepo)
  const [copied, setCopied] = useState(false)
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('all')
  const [githubActivity, setGithubActivity] = useState<GitHubActivity>({
    message: 'Ready to sync public GitHub pushes.',
    pushes: [],
    status: 'idle',
  })

  const fetchGithubActivity = useCallback(
    async (targetUser: string, silent = false, repoOverride = watchedRepo) => {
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
        const repo = normalizeRepoName(repoOverride)
        const since = addDays(new Date(), -31).toISOString()
        let pushes: GitHubPush[] = []

        if (repo.includes('/')) {
          const repoResponse = await fetch(
            `https://api.github.com/repos/${repo}/commits?author=${encodeURIComponent(
              username,
            )}&since=${encodeURIComponent(since)}&per_page=60`,
            {
              headers: {
                Accept: 'application/vnd.github+json',
              },
            },
          )

          if (!repoResponse.ok) {
            const rateRemaining = repoResponse.headers.get('x-ratelimit-remaining')
            const message =
              repoResponse.status === 404
                ? `Could not find ${repo}.`
                : rateRemaining === '0'
                  ? 'GitHub rate limit hit. Try again later.'
                  : `GitHub returned ${repoResponse.status}.`

            setGithubActivity({
              checkedAt: new Date().toISOString(),
              message,
              pushes: [],
              status: 'error',
            })
            return
          }

          const commits = (await repoResponse.json()) as GitHubCommit[]
          pushes = normalizeRepoCommits(repo, commits)
        } else {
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
          pushes = normalizePushEvents(events)
        }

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
              ? `${todaysPushes.length} public push event${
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
    [todayKey, watchedRepo],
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
  const days = Array.from({ length: 28 }, (_, index) =>
    addDays(today, index - 27),
  )
  const commitsDetected = detectedPushes.reduce(
    (sum, push) => sum + push.commitCount,
    0,
  )
  const streakProgress = Math.min(100, Math.round((streak / 28) * 100))
  const commandLine = `git add . && git commit -m "feat: complete ${todayKey} quest" && git push`
  const latestPush = detectedPushes[0]
  const syncAge = formatRelativeTime(githubActivity.checkedAt)

  const repoSummaries = useMemo<RepoSummary[]>(() => {
    const byRepo = new Map<string, RepoSummary>()

    for (const push of detectedPushes) {
      const current = byRepo.get(push.repo)

      if (!current) {
        byRepo.set(push.repo, {
          commits: push.commitCount,
          lastPush: push.createdAt,
          name: push.repo,
          pushes: 1,
          url: push.repoUrl,
        })
        continue
      }

      current.commits += push.commitCount
      current.pushes += 1
      current.lastPush =
        push.createdAt > current.lastPush ? push.createdAt : current.lastPush
    }

    return Array.from(byRepo.values())
      .sort((first, second) => second.lastPush.localeCompare(first.lastPush))
      .slice(0, 4)
  }, [detectedPushes])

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
        .slice(0, 12),
    [completions, detectedPushes],
  )

  const filteredTimeline = timelineItems.filter((item) =>
    activityFilter === 'all' ? true : item.type === activityFilter,
  )

  const todayStatus = githubCompletedToday
    ? 'Push detected'
    : manualCompletedToday
      ? 'Quest saved'
      : 'Open'
  const todayDetail = githubCompletedToday
    ? todayPushes[0]?.repo ?? 'GitHub activity'
    : manualCompletedToday
      ? 'Manual completion counted'
      : 'Awaiting push'
  const githubSignalStatus = githubCompletedToday
    ? 'connected'
    : githubActivity.status
  const githubSignalMessage = githubCompletedToday
    ? `${todayPushes.length} push event${
        todayPushes.length === 1 ? '' : 's'
      } saved today.`
    : githubActivity.message

  const persistState = (nextState: StoredState) => {
    setState(nextState)
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState))
  }

  const saveGithubSettings = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const username = normalizeUsername(draftGithubUser)
    const repo = normalizeRepoName(draftWatchedRepo)
    setDraftGithubUser(username)
    setDraftWatchedRepo(repo)
    setGithubUser(username)
    setWatchedRepo(repo)
    window.localStorage.setItem(GITHUB_USER_KEY, username)
    window.localStorage.setItem(WATCHED_REPO_KEY, repo)
    void fetchGithubActivity(username, false, repo)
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

  const copyCommand = async () => {
    try {
      await navigator.clipboard.writeText(commandLine)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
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
      <div className="ambient-layer" aria-hidden="true" />

      <aside className="side-rail" aria-label="Workspace navigation">
        <a className="brand-lockup" href="#overview" aria-label="Streak Forge home">
          <span className="brand-glyph">
            <Flame size={18} strokeWidth={2.4} />
          </span>
          <span className="brand-copy">
            <strong>Streak Forge</strong>
            <small>GitHub cockpit</small>
          </span>
        </a>

        <nav className="rail-nav">
          <a href="#overview" aria-label="Overview">
            <Gauge size={18} />
          </a>
          <a href="#activity" aria-label="Activity">
            <SquareActivity size={18} />
          </a>
          <a href="#command" aria-label="Command">
            <Terminal size={18} />
          </a>
        </nav>

        <div className="rail-meter" aria-label="Streak progress">
          <div className="meter-track">
            <span style={{ height: `${streakProgress}%` }} />
          </div>
          <small>{streakProgress}%</small>
        </div>
      </aside>

      <section className="workspace">
        <header className="command-bar">
          <div className="workspace-title">
            <p>
              <CalendarDays size={15} />
              {today.toLocaleDateString(undefined, {
                day: 'numeric',
                month: 'short',
                weekday: 'short',
              })}
            </p>
            <h1>{completedToday ? 'Streak secured.' : 'Ship once. Let GitHub prove it.'}</h1>
          </div>

          <div className="command-actions">
            <span className="status-chip" data-state={completedToday ? 'done' : 'open'}>
              {completedToday ? <CheckCircle2 size={16} /> : <Clock3 size={16} />}
              {todayStatus}
            </span>
            <button
              aria-label="Refresh GitHub activity"
              type="button"
              onClick={() => void fetchGithubActivity(githubUser)}
            >
              <RefreshCcw size={17} />
              Sync
            </button>
          </div>
        </header>

        <section className="tool-grid" id="overview">
          <section className="primary-panel today-cockpit">
            <div className="panel-head">
              <div>
                <p className="panel-kicker">
                  <Radar size={15} />
                  Today
                </p>
                <h2>{todayDetail}</h2>
              </div>
              {completedToday ? (
                <button type="button" onClick={undoToday}>
                  <Undo2 size={17} />
                  Undo
                </button>
              ) : null}
            </div>

            <div className="cockpit-body">
              <div className="streak-orbit" aria-label={`${streak} day streak`}>
                <svg viewBox="0 0 140 140" role="img">
                  <circle className="orbit-base" cx="70" cy="70" r="58" />
                  <circle
                    className="orbit-progress"
                    cx="70"
                    cy="70"
                    r="58"
                    style={{
                      strokeDasharray: `${streakProgress * 3.64} 364`,
                    }}
                  />
                </svg>
                <div>
                  <strong>{streak}</strong>
                  <span>day streak</span>
                </div>
              </div>

              <div className="hero-slab">
                <div className="halo-crown" aria-hidden="true" />
                <img src={gothicSeraph} alt="" />
                <div className="scan-beam" />
              </div>
            </div>

            <div className="metrics-grid" aria-label="GitHub metrics">
              <div>
                <GitCommitHorizontal size={18} />
                <strong>{commitsDetected}</strong>
                <span>Commits</span>
              </div>
              <div>
                <GitBranch size={18} />
                <strong>{detectedPushes.length}</strong>
                <span>Pushes</span>
              </div>
              <div>
                <Workflow size={18} />
                <strong>{repoSummaries.length}</strong>
                <span>Repos</span>
              </div>
              <div>
                <Target size={18} />
                <strong>{completions.length}</strong>
                <span>Quests</span>
              </div>
            </div>
          </section>

          <section className="panel github-panel">
            <div className="panel-head">
              <div>
                <p className="panel-kicker">
                  <Wifi size={15} />
                  Sync source
                </p>
                <h2>GitHub monitor</h2>
              </div>
              <span className="sync-age">{syncAge}</span>
            </div>

            <form className="github-form" onSubmit={saveGithubSettings}>
              <div className="field-stack">
                <label htmlFor="github-user">
                  <User size={15} />
                  Username
                </label>
                <input
                  id="github-user"
                  placeholder="username"
                  type="text"
                  value={draftGithubUser}
                  onChange={(event) => setDraftGithubUser(event.target.value)}
                />
              </div>
              <div className="field-stack">
                <label htmlFor="watched-repo">
                  <GitBranch size={15} />
                  Watched repo
                </label>
                <div className="input-group">
                  <input
                    id="watched-repo"
                    placeholder="owner/repo"
                    type="text"
                    value={draftWatchedRepo}
                    onChange={(event) => setDraftWatchedRepo(event.target.value)}
                  />
                  <button type="submit">
                    <Search size={17} />
                    Connect
                  </button>
                </div>
              </div>
            </form>

            <div className="signal-card" data-state={githubSignalStatus}>
              <div className="signal-icon">
                {githubSignalStatus === 'error' ? (
                  <AlertCircle size={22} />
                ) : (
                  <Zap size={22} />
                )}
              </div>
              <div>
                <strong>{githubSignalMessage}</strong>
                <span>{latestPush ? latestPush.message : 'Waiting for the next public push'}</span>
              </div>
            </div>

            <div className="repo-stack">
              {repoSummaries.length > 0 ? (
                repoSummaries.map((repo) => (
                  <a className="repo-row" href={repo.url} key={repo.name} rel="noreferrer" target="_blank">
                    <Database size={17} />
                    <span>
                      <strong>{repo.name}</strong>
                      <small>
                        {repo.pushes} pushes / {repo.commits} commits
                      </small>
                    </span>
                    <ArrowUpRight size={16} />
                  </a>
                ))
              ) : (
                <div className="empty-row">
                  <ShieldCheck size={18} />
                  <span>Public repository pushes will stack here.</span>
                </div>
              )}
            </div>
          </section>

          <section className="panel quest-panel">
            <div className="panel-head">
              <div>
                <p className="panel-kicker">
                  <Route size={15} />
                  Backup task
                </p>
                <h2>{currentQuest.title}</h2>
              </div>
              <span className="tag-chip">
                {currentQuest.category} / {currentQuest.difficulty}
              </span>
            </div>

            <p className="quest-copy">{currentQuest.detail}</p>

            <div className="button-row">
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
                {completedToday ? 'Locked' : 'Mark done'}
              </button>
            </div>
          </section>

          <section className="panel streak-panel">
            <div className="panel-head">
              <div>
                <p className="panel-kicker">
                  <TrendingUp size={15} />
                  Momentum
                </p>
                <h2>28-day runway</h2>
              </div>
              <div className="legend">
                <span data-kind="github">GitHub</span>
                <span data-kind="quest">Quest</span>
              </div>
            </div>

            <div className="day-grid" aria-label="Twenty-eight day streak grid">
              {days.map((day) => {
                const key = formatDateKey(day)
                const hasPush = githubPushDates.has(key)
                const hasManual = manualDates.has(key)
                const isComplete = hasPush || hasManual

                return (
                  <div
                    className="day-cell"
                    data-complete={isComplete}
                    data-source={hasPush ? 'github' : hasManual ? 'quest' : 'open'}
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

          <section className="panel command-panel" id="command">
            <div className="panel-head">
              <div>
                <p className="panel-kicker">
                  <Command size={15} />
                  Run
                </p>
                <h2>Commit line</h2>
              </div>
              <span className="tag-chip">main</span>
            </div>

            <code>{commandLine}</code>

            <div className="button-row">
              <button type="button" onClick={copyCommand}>
                <Copy size={17} />
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button type="button" onClick={exportLog}>
                <Download size={17} />
                Export
              </button>
            </div>
          </section>

          <section className="panel activity-panel" id="activity">
            <div className="panel-head">
              <div>
                <p className="panel-kicker">
                  <History size={15} />
                  Event stream
                </p>
                <h2>Recent activity</h2>
              </div>
              <div className="segmented-control" aria-label="Activity filter">
                {(['all', 'github', 'quest'] as ActivityFilter[]).map((filter) => (
                  <button
                    aria-pressed={activityFilter === filter}
                    data-active={activityFilter === filter}
                    key={filter}
                    type="button"
                    onClick={() => setActivityFilter(filter)}
                  >
                    {filter === 'all' ? <ListFilter size={15} /> : null}
                    {filter}
                  </button>
                ))}
              </div>
            </div>

            <div className="activity-list">
              {filteredTimeline.length > 0 ? (
                filteredTimeline.map((item) =>
                  item.href ? (
                    <a
                      className="activity-row"
                      data-type={item.type}
                      href={item.href}
                      key={item.id}
                      rel="noreferrer"
                      target="_blank"
                    >
                      <Activity size={17} />
                      <span>
                        <small>
                          {item.date} / {item.meta}
                        </small>
                        <strong>{item.detail}</strong>
                      </span>
                      <ExternalLink size={16} />
                    </a>
                  ) : (
                    <article className="activity-row" data-type={item.type} key={item.id}>
                      <Layers3 size={17} />
                      <span>
                        <small>
                          {item.date} / {item.meta}
                        </small>
                        <strong>{item.title}</strong>
                      </span>
                    </article>
                  ),
                )
              ) : (
                <div className="empty-row">
                  <SlidersHorizontal size={18} />
                  <span>No events match this filter.</span>
                </div>
              )}
            </div>
          </section>
        </section>
      </section>
    </main>
  )
}

export default App
