import { useCallback, useEffect, useMemo, useState } from 'react';

const STORAGE_KEY = 'tiny-missions:v1';
const MAX_MINUTES = 25;
const LOW_ENERGY_MAX_MINUTES = 10;
const CONFETTI_COLORS = ['#F7D7E1', '#FFD2C2', '#F28BA8', '#BFD9C6', '#C9B2A6'];
const CONFETTI_COUNT = 26;

const COLOR_OPTIONS = [
  { name: 'Blush', value: '#F7D7E1' },
  { name: 'Peach', value: '#FFD2C2' },
  { name: 'Rose', value: '#F28BA8' },
  { name: 'Sage', value: '#BFD9C6' },
  { name: 'Clay', value: '#C9B2A6' },
  { name: 'Butter', value: '#FFE9BF' },
];

const DEFAULT_CATEGORIES = [
  { id: 'cat-self', name: 'Self-care', color: '#F7D7E1' },
  { id: 'cat-home', name: 'Home', color: '#FFD2C2' },
  { id: 'cat-work', name: 'Work', color: '#BFD9C6' },
  { id: 'cat-mind', name: 'Mind reset', color: '#C9B2A6' },
];

const DEFAULT_TASKS = [
  {
    id: 'task-1',
    title: 'Drink a glass of water',
    categoryId: 'cat-self',
    minutes: 5,
    notes: 'Tiny hydration win.',
    active: true,
    lastShownAt: 0,
  },
  {
    id: 'task-2',
    title: 'Clear one surface',
    categoryId: 'cat-home',
    minutes: 10,
    notes: 'Desk, counter, or nightstand.',
    active: true,
    lastShownAt: 0,
  },
  {
    id: 'task-3',
    title: 'Brain dump 5 thoughts',
    categoryId: 'cat-mind',
    minutes: 7,
    notes: 'Write them down, no editing.',
    active: true,
    lastShownAt: 0,
  },
  {
    id: 'task-4',
    title: 'Reply to one message',
    categoryId: 'cat-work',
    minutes: 8,
    notes: 'Just one. That counts.',
    active: true,
    lastShownAt: 0,
  },
  {
    id: 'task-5',
    title: 'Tidy your bag or purse',
    categoryId: 'cat-home',
    minutes: 12,
    notes: 'Trash out, essentials only.',
    active: true,
    lastShownAt: 0,
  },
  {
    id: 'task-6',
    title: 'Stretch for 5 minutes',
    categoryId: 'cat-self',
    minutes: 5,
    notes: 'Neck, shoulders, wrists.',
    active: true,
    lastShownAt: 0,
  },
];

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const makeId = () => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
};

const getLocalDateKey = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatSeconds = (seconds) => {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

const isLowEnergyTask = (task) => (task.minutes || 0) <= LOW_ENERGY_MAX_MINUTES;

const createConfettiPieces = (burstId) =>
  Array.from({ length: CONFETTI_COUNT }, (_, index) => {
    const size = 10 + Math.random() * 10;
    return {
      id: `${burstId}-${index}`,
      left: 5 + Math.random() * 90,
      delay: Math.random() * 0.3,
      duration: 1.8 + Math.random() * 1.2,
      size,
      color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
    };
  });

const normalizeHeader = (value) => value.replace(/[^a-z0-9]/gi, '').toLowerCase();

const parseCsv = (text) => {
  const rows = [];
  let row = [];
  let value = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          value += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        value += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      row.push(value);
      value = '';
    } else if (char === '\n') {
      row.push(value);
      rows.push(row);
      row = [];
      value = '';
    } else if (char === '\r') {
      continue;
    } else {
      value += char;
    }
  }

  row.push(value);
  rows.push(row);
  return rows;
};

const ensureCategories = (existingCategories, incomingNames) => {
  const nextCategories = [...existingCategories];
  const byName = new Map(
    existingCategories.map((category) => [category.name.toLowerCase(), category])
  );

  let colorIndex = nextCategories.length % COLOR_OPTIONS.length;

  incomingNames.forEach((rawName) => {
    const name = rawName?.trim();
    if (!name) return;
    const key = name.toLowerCase();
    if (byName.has(key)) return;

    const newCategory = {
      id: makeId(),
      name,
      color: COLOR_OPTIONS[colorIndex % COLOR_OPTIONS.length].value,
    };

    colorIndex += 1;
    nextCategories.push(newCategory);
    byName.set(key, newCategory);
  });

  return { nextCategories, byName };
};

const getCategoryById = (categories, categoryId) =>
  categories.find((category) => category.id === categoryId) || categories[0];

const buildRandomPick = (tasks, avoidId, lowEnergyMode) => {
  const activeTasks = tasks.filter((task) => task.active !== false);
  const eligibleTasks = lowEnergyMode
    ? activeTasks.filter((task) => isLowEnergyTask(task))
    : activeTasks;

  if (!eligibleTasks.length) return null;

  const sorted = [...eligibleTasks].sort(
    (a, b) => (a.lastShownAt || 0) - (b.lastShownAt || 0)
  );

  let candidates = sorted.slice(0, Math.min(5, sorted.length));
  if (avoidId) {
    const filtered = candidates.filter((task) => task.id !== avoidId);
    if (filtered.length) candidates = filtered;
  }

  return candidates[Math.floor(Math.random() * candidates.length)];
};

export default function App() {
  const [hydrated, setHydrated] = useState(false);
  const [tasks, setTasks] = useState(DEFAULT_TASKS);
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);
  const [sessions, setSessions] = useState([]);
  const [currentTaskId, setCurrentTaskId] = useState(null);
  const [missionMinutes, setMissionMinutes] = useState(15);
  const [isRunning, setIsRunning] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [celebration, setCelebration] = useState('');
  const [confettiBurst, setConfettiBurst] = useState(0);
  const [showConfetti, setShowConfetti] = useState(false);
  const [lowEnergyMode, setLowEnergyMode] = useState(false);

  const [formState, setFormState] = useState({
    title: '',
    minutes: 10,
    categoryId: DEFAULT_CATEGORIES[0]?.id,
    notes: '',
  });
  const [editingId, setEditingId] = useState(null);
  const [bulkText, setBulkText] = useState('');
  const [categoryDraft, setCategoryDraft] = useState({
    name: '',
    color: COLOR_OPTIONS[0].value,
  });
  const [importStatus, setImportStatus] = useState('');

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        const data = JSON.parse(saved);
        setTasks(data.tasks?.length ? data.tasks : DEFAULT_TASKS);
        setCategories(data.categories?.length ? data.categories : DEFAULT_CATEGORIES);
        setSessions(Array.isArray(data.sessions) ? data.sessions : []);
        setCurrentTaskId(data.currentTaskId || null);
        setLowEnergyMode(Boolean(data.lowEnergyMode));
      } catch (error) {
        setTasks(DEFAULT_TASKS);
        setCategories(DEFAULT_CATEGORIES);
      }
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        tasks,
        categories,
        sessions,
        currentTaskId,
        lowEnergyMode,
      })
    );
  }, [hydrated, tasks, categories, sessions, currentTaskId, lowEnergyMode]);

  const currentTask = useMemo(
    () => tasks.find((task) => task.id === currentTaskId) || null,
    [tasks, currentTaskId]
  );

  const confettiPieces = useMemo(
    () => createConfettiPieces(confettiBurst),
    [confettiBurst]
  );

  useEffect(() => {
    if (!hydrated) return;
    if (currentTask && currentTask.active === false) {
      setCurrentTaskId(null);
      setIsRunning(false);
      setRemainingSeconds(0);
      return;
    }
    if (currentTask && lowEnergyMode && !isLowEnergyTask(currentTask)) {
      setCurrentTaskId(null);
      setIsRunning(false);
      setRemainingSeconds(0);
      return;
    }
    if (!currentTaskId && tasks.length) {
      const pick = buildRandomPick(tasks, null, lowEnergyMode);
      if (pick) {
        setCurrentTaskId(pick.id);
        setMissionMinutes(pick.minutes);
        setTasks((prev) =>
          prev.map((task) =>
            task.id === pick.id ? { ...task, lastShownAt: Date.now() } : task
          )
        );
      }
    }
  }, [hydrated, tasks, currentTaskId, currentTask, lowEnergyMode]);

  useEffect(() => {
    if (!celebration) return;
    const timeout = setTimeout(() => setCelebration(''), 3000);
    return () => clearTimeout(timeout);
  }, [celebration]);

  useEffect(() => {
    if (confettiBurst == 0) return;
    setShowConfetti(true);
    const timeout = setTimeout(() => setShowConfetti(false), 2200);
    return () => clearTimeout(timeout);
  }, [confettiBurst]);

  const pickRandomTask = useCallback(
    (avoidId) => {
      setTasks((prev) => {
        const pick = buildRandomPick(prev, avoidId, lowEnergyMode);
        if (!pick) {
          setCurrentTaskId(null);
          setIsRunning(false);
          setRemainingSeconds(0);
          return prev;
        }

        setCurrentTaskId(pick.id);
        setMissionMinutes(pick.minutes || 10);
        setRemainingSeconds(0);
        setIsRunning(false);

        return prev.map((task) =>
          task.id === pick.id ? { ...task, lastShownAt: Date.now() } : task
        );
      });
    },
    [lowEnergyMode]
  );

  const selectTask = (taskId) => {
    const task = tasks.find((item) => item.id === taskId);
    if (!task) return;
    setCurrentTaskId(taskId);
    setMissionMinutes(task.minutes || 10);
    setRemainingSeconds(0);
    setIsRunning(false);
    setTasks((prev) =>
      prev.map((item) =>
        item.id === taskId ? { ...item, lastShownAt: Date.now() } : item
      )
    );
  };

  const totalSeconds = clamp(Math.round(missionMinutes) || 0, 1, MAX_MINUTES) * 60;

  useEffect(() => {
    if (!isRunning) return;
    const interval = setInterval(() => {
      setRemainingSeconds((prev) => Math.max(prev - 1, 0));
    }, 1000);

    return () => clearInterval(interval);
  }, [isRunning]);

  const triggerConfetti = useCallback(() => {
    setConfettiBurst((prev) => prev + 1);
  }, []);

  const completeMission = useCallback(() => {
    if (!currentTask) return;
    const finishedAt = new Date().toISOString();
    const entry = {
      id: makeId(),
      taskId: currentTask.id,
      date: getLocalDateKey(),
      completed: true,
      finishedAt,
    };

    setSessions((prev) => [entry, ...prev].slice(0, 300));
    setCelebration('You showed up. That counts.');
    triggerConfetti();
    pickRandomTask(currentTask.id);
  }, [currentTask, triggerConfetti, pickRandomTask]);

  useEffect(() => {
    if (isRunning && remainingSeconds === 0) {
      setIsRunning(false);
      completeMission();
    }
  }, [isRunning, remainingSeconds, completeMission]);

  const progressPercent = remainingSeconds > 0 ? ((totalSeconds - remainingSeconds) / totalSeconds) * 100 : 0;

  const todayKey = getLocalDateKey();
  const completedSessions = sessions.filter((session) => session.completed);
  const todayWins = completedSessions.filter((session) => session.date === todayKey).length;
  const totalWins = completedSessions.length;

  const streakCount = useMemo(() => {
    const completedDates = new Set(completedSessions.map((session) => session.date));
    let streak = 0;
    const cursor = new Date();

    while (true) {
      const key = getLocalDateKey(cursor);
      if (!completedDates.has(key)) break;
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }

    return streak;
  }, [completedSessions]);

  const handleStartTimer = () => {
    if (!currentTask) return;
    const minutes = clamp(Math.round(missionMinutes) || currentTask.minutes || 10, 1, MAX_MINUTES);
    setMissionMinutes(minutes);

    if (remainingSeconds > 0) {
      setIsRunning(true);
      return;
    }

    setRemainingSeconds(minutes * 60);
    setIsRunning(true);
  };

  const handlePauseTimer = () => setIsRunning(false);

  const handleResetTimer = () => {
    setIsRunning(false);
    setRemainingSeconds(0);
  };

  const handleMarkDone = () => {
    handleResetTimer();
    completeMission();
  };

  const handleSkip = () => {
    handleResetTimer();
    pickRandomTask(currentTask?.id);
  };

  const handleAddTask = (event) => {
    event.preventDefault();
    if (!formState.title.trim()) return;

    const minutes = clamp(Number(formState.minutes) || 10, 1, MAX_MINUTES);

    if (editingId) {
      setTasks((prev) =>
        prev.map((task) =>
          task.id === editingId
            ? {
                ...task,
                title: formState.title.trim(),
                minutes,
                categoryId: formState.categoryId,
                notes: formState.notes.trim(),
              }
            : task
        )
      );
      setEditingId(null);
    } else {
      const newTask = {
        id: makeId(),
        title: formState.title.trim(),
        categoryId: formState.categoryId,
        minutes,
        notes: formState.notes.trim(),
        active: true,
        lastShownAt: 0,
      };

      setTasks((prev) => [newTask, ...prev]);
    }

    setFormState({
      title: '',
      minutes: 10,
      categoryId: categories[0]?.id,
      notes: '',
    });
  };

  const handleBulkAdd = () => {
    const lines = bulkText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    if (!lines.length) return;

    const newTasks = lines.map((title) => ({
      id: makeId(),
      title,
      categoryId: categories[0]?.id,
      minutes: 10,
      notes: '',
      active: true,
      lastShownAt: 0,
    }));

    setTasks((prev) => [...newTasks, ...prev]);
    setBulkText('');
  };

  const handleEditTask = (task) => {
    setEditingId(task.id);
    setFormState({
      title: task.title,
      minutes: task.minutes,
      categoryId: task.categoryId,
      notes: task.notes || '',
    });
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setFormState({
      title: '',
      minutes: 10,
      categoryId: categories[0]?.id,
      notes: '',
    });
  };

  const handleToggleTask = (taskId) => {
    setTasks((prev) =>
      prev.map((task) =>
        task.id === taskId ? { ...task, active: !task.active } : task
      )
    );
  };

  const handleDeleteTask = (taskId) => {
    setTasks((prev) => prev.filter((task) => task.id !== taskId));
    if (currentTaskId === taskId) {
      setCurrentTaskId(null);
    }
  };

  const handleAddCategory = (event) => {
    event.preventDefault();
    if (!categoryDraft.name.trim()) return;

    const newCategory = {
      id: makeId(),
      name: categoryDraft.name.trim(),
      color: categoryDraft.color,
    };

    setCategories((prev) => [...prev, newCategory]);
    setCategoryDraft({ name: '', color: COLOR_OPTIONS[0].value });
  };

  const handleImportFile = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '').trim();
      if (!text) {
        setImportStatus('That file looks empty.');
        return;
      }

      const rows = parseCsv(text);
      if (!rows.length) {
        setImportStatus('Unable to read that CSV.');
        return;
      }

      const headers = rows[0].map((header) => normalizeHeader(header || ''));
      const titleIndex = headers.findIndex((header) =>
        ['name', 'title', 'task'].some((key) => header.includes(key))
      );
      const categoryIndex = headers.findIndex((header) =>
        ['category', 'tag', 'type', 'group', 'status'].some((key) => header.includes(key))
      );
      const minutesIndex = headers.findIndex((header) =>
        ['minutes', 'minute', 'time', 'duration', 'min'].some((key) => header.includes(key))
      );

      const dataRows = rows.slice(1).filter((row) => row.some((cell) => cell.trim()));

      setCategories((prevCategories) => {
        const incomingNames = dataRows
          .map((row) => row[categoryIndex])
          .filter(Boolean);

        const { nextCategories, byName } = ensureCategories(
          prevCategories,
          incomingNames
        );

        const newTasks = dataRows
          .map((row) => {
            const title = row[titleIndex] || row[0] || '';
            if (!title.trim()) return null;
            const minutes = clamp(
              Number.parseInt(row[minutesIndex], 10) || 10,
              1,
              MAX_MINUTES
            );
            const categoryName = row[categoryIndex]?.trim();
            const category = categoryName
              ? byName.get(categoryName.toLowerCase())
              : nextCategories[0];

            return {
              id: makeId(),
              title: title.trim(),
              categoryId: category?.id || nextCategories[0]?.id,
              minutes,
              notes: '',
              active: true,
              lastShownAt: 0,
            };
          })
          .filter(Boolean);

        if (newTasks.length) {
          setTasks((prevTasks) => [...newTasks, ...prevTasks]);
          setImportStatus(`Imported ${newTasks.length} tasks.`);
        } else {
          setImportStatus('No tasks found in that CSV.');
        }

        return nextCategories;
      });

      event.target.value = '';
    };

    reader.readAsText(file);
  };

  const shareWin = async () => {
    const message = 'I finished a tiny mission today. Anything counts.';
    try {
      if (navigator.share) {
        await navigator.share({ text: message });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(message);
        setCelebration('Copied a tiny win to your clipboard.');
      }
    } catch (error) {
      setCelebration('Sharing paused, but your win still counts.');
    }
  };

  const activeCount = tasks.filter((task) => task.active !== false).length;
  const lowEnergyCount = tasks.filter(
    (task) => task.active !== false && isLowEnergyTask(task)
  ).length;
  const showLowEnergyEmpty = lowEnergyMode && lowEnergyCount === 0;

  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -top-20 -left-20 h-80 w-80 rounded-full bg-blush/50 blur-3xl" />
        <div className="absolute top-40 -right-20 h-96 w-96 rounded-full bg-peach/50 blur-3xl" />
        <div className="absolute bottom-0 left-1/3 h-80 w-80 rounded-full bg-sage/40 blur-3xl" />
      </div>

      {showConfetti ? (
        <div className="confetti-layer" aria-hidden="true">
          {confettiPieces.map((piece) => (
            <span
              key={piece.id}
              className="confetti-piece confetti-flower"
              style={{
                left: `${piece.left}%`,
                width: `${piece.size}px`,
                height: `${piece.size}px`,
                animationDelay: `${piece.delay}s`,
                animationDuration: `${piece.duration}s`,
                '--petal': piece.color,
                '--center': '#FFF6F2',
              }}
            />
          ))}
        </div>
      ) : null}

      <main className="relative z-10 mx-auto max-w-6xl px-6 py-10">
        <header className="flex flex-col gap-3">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-ink/50">
            Tiny Missions
          </p>
          <h1 className="font-display text-4xl text-ink md:text-5xl">
            One tiny mission. Gentle momentum.
          </h1>
          <p className="max-w-2xl text-sm text-ink/70">
            Built for ADHD brains and avoiders. Randomized tasks under 25 minutes, with
            no shame and plenty of softness. Anything counts.
          </p>
        </header>

        {celebration ? (
          <div className="mt-6 rounded-2xl bg-rose/10 px-4 py-3 text-sm text-ink shadow-mini">
            {celebration}
          </div>
        ) : null}

        <section className="mt-8 grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="card p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 className="font-display text-2xl">Your tiny mission</h2>
                <p className="text-sm text-ink/60">Under 25 minutes. Zero pressure.</p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-xs text-ink/60">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-rose"
                    checked={lowEnergyMode}
                    onChange={() => setLowEnergyMode((prev) => !prev)}
                    disabled={isRunning}
                  />
                  Low energy mode ({LOW_ENERGY_MAX_MINUTES} min or less)
                </label>
                <button
                  className="btn btn-secondary"
                  onClick={() => pickRandomTask(currentTask?.id)}
                  disabled={isRunning}
                >
                  Swap task
                </button>
              </div>
            </div>

            {lowEnergyMode ? (
              <p className="mt-3 text-xs text-ink/60">
                Low energy mode is on. {lowEnergyCount} tiny tasks available.
              </p>
            ) : null}

            {currentTask ? (
              <div className="mt-5 space-y-5">
                <div className="rounded-3xl bg-blush/40 p-5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-ink/60">
                    <span
                      className="pill"
                      style={{ background: getCategoryById(categories, currentTask.categoryId)?.color }}
                    >
                      {getCategoryById(categories, currentTask.categoryId)?.name}
                    </span>
                    <span>{currentTask.minutes} min</span>
                    {isLowEnergyTask(currentTask) ? (
                      <span className="pill bg-sage/70 text-ink">Low energy</span>
                    ) : null}
                  </div>
                  <h3 className="mt-3 text-2xl font-semibold text-ink">
                    {currentTask.title}
                  </h3>
                  {currentTask.notes ? (
                    <p className="mt-2 text-sm text-ink/70">{currentTask.notes}</p>
                  ) : null}
                </div>

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="label">Timer</p>
                      <p className="text-3xl font-semibold text-ink">
                        {formatSeconds(isRunning || remainingSeconds ? remainingSeconds : totalSeconds)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {!isRunning ? (
                        <button className="btn btn-primary" onClick={handleStartTimer}>
                          {remainingSeconds > 0 ? 'Resume' : 'Start timer'}
                        </button>
                      ) : (
                        <button className="btn btn-secondary" onClick={handlePauseTimer}>
                          Pause
                        </button>
                      )}
                      <button className="btn btn-ghost" onClick={handleResetTimer}>
                        Reset
                      </button>
                      <button className="btn btn-secondary" onClick={handleMarkDone}>
                        Mark done
                      </button>
                      <button className="btn btn-ghost" onClick={handleSkip}>
                        Skip (no guilt)
                      </button>
                    </div>
                  </div>

                  <div className="mt-4">
                    <p className="label">Timer length (minutes)</p>
                    <div className="mt-2 flex items-center gap-3">
                      <input
                        type="range"
                        min="1"
                        max={MAX_MINUTES}
                        value={missionMinutes}
                        onChange={(event) => setMissionMinutes(Number(event.target.value))}
                        className="w-full accent-rose"
                        disabled={isRunning}
                      />
                      <input
                        type="number"
                        min="1"
                        max={MAX_MINUTES}
                        value={missionMinutes}
                        onChange={(event) => setMissionMinutes(Number(event.target.value))}
                        className="input w-20"
                        disabled={isRunning}
                      />
                    </div>
                    <div className="mt-3 h-2 rounded-full bg-blush/60">
                      <div
                        className="h-2 rounded-full bg-rose transition-all"
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-6 rounded-2xl border border-dashed border-clay/50 bg-white/60 px-4 py-6 text-center text-sm text-ink/60">
                {showLowEnergyEmpty ? (
                  <div className="space-y-3">
                    <p>Low energy mode needs tasks that are {LOW_ENERGY_MAX_MINUTES} minutes or less.</p>
                    <p>Add a few, or turn it off for now.</p>
                    <button
                      className="btn btn-secondary"
                      onClick={() => setLowEnergyMode(false)}
                    >
                      Turn off low energy mode
                    </button>
                  </div>
                ) : (
                  <p>Add a few active tasks, then hit "Swap task."</p>
                )}
              </div>
            )}
          </div>

          <div className="space-y-6">
            <div className="card p-6">
              <h3 className="font-display text-xl">Streaks & wins</h3>
              <div className="mt-4 grid grid-cols-3 gap-4 text-center">
                <div>
                  <p className="text-3xl font-semibold text-ink">{todayWins}</p>
                  <p className="text-xs text-ink/60">Today</p>
                </div>
                <div>
                  <p className="text-3xl font-semibold text-ink">{streakCount}</p>
                  <p className="text-xs text-ink/60">Streak</p>
                </div>
                <div>
                  <p className="text-3xl font-semibold text-ink">{totalWins}</p>
                  <p className="text-xs text-ink/60">Total wins</p>
                </div>
              </div>
              <p className="mt-4 text-sm text-ink/60">
                Streaks count any day you complete at least one tiny mission.
              </p>
              <button className="btn btn-secondary mt-4" onClick={shareWin}>
                Share a win
              </button>
            </div>

            <div className="card p-6">
              <h3 className="font-display text-xl">Categories</h3>
              <div className="mt-4 flex flex-wrap gap-2">
                {categories.map((category) => (
                  <span
                    key={category.id}
                    className="pill text-ink"
                    style={{ background: category.color }}
                  >
                    {category.name}
                  </span>
                ))}
              </div>
              <p className="label mt-4">Auto tags</p>
              <div className="mt-2 flex items-center gap-2 text-xs text-ink/70">
                <span className="pill bg-sage/70 text-ink">Low energy</span>
                <span>Tasks {LOW_ENERGY_MAX_MINUTES} min or less.</span>
              </div>
              <form onSubmit={handleAddCategory} className="mt-4 space-y-2">
                <label className="label">Add a category</label>
                <input
                  className="input"
                  value={categoryDraft.name}
                  onChange={(event) =>
                    setCategoryDraft((prev) => ({ ...prev, name: event.target.value }))
                  }
                  placeholder="e.g. Admin, Errands"
                />
                <div className="flex items-center gap-3">
                  <select
                    className="input"
                    value={categoryDraft.color}
                    onChange={(event) =>
                      setCategoryDraft((prev) => ({ ...prev, color: event.target.value }))
                    }
                  >
                    {COLOR_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.name}
                      </option>
                    ))}
                  </select>
                  <button className="btn btn-primary" type="submit">
                    Add
                  </button>
                </div>
              </form>
            </div>
          </div>
        </section>

        <section className="mt-8 grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="card p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-xl">Your tasks</h3>
                <p className="text-sm text-ink/60">{activeCount} active tasks</p>
              </div>
              <button
                className="btn btn-secondary"
                onClick={() => pickRandomTask(currentTask?.id)}
              >
                Pick for me
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {tasks.length ? (
                tasks.map((task) => {
                  const category = getCategoryById(categories, task.categoryId);
                  return (
                    <div
                      key={task.id}
                      className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-clay/30 bg-white/70 px-4 py-3"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className="pill text-ink"
                            style={{ background: category?.color }}
                          >
                            {category?.name}
                          </span>
                          <span className="text-xs text-ink/60">{task.minutes} min</span>
                          {isLowEnergyTask(task) ? (
                            <span className="text-xs text-ink/50">Low energy</span>
                          ) : null}
                          {!task.active ? (
                            <span className="text-xs text-ink/40">Paused</span>
                          ) : null}
                        </div>
                        <p className="mt-2 text-sm font-medium text-ink">{task.title}</p>
                        {task.notes ? (
                          <p className="text-xs text-ink/60">{task.notes}</p>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button className="btn btn-secondary" onClick={() => selectTask(task.id)}>
                          Use
                        </button>
                        <button className="btn btn-ghost" onClick={() => handleEditTask(task)}>
                          Edit
                        </button>
                        <button className="btn btn-ghost" onClick={() => handleToggleTask(task.id)}>
                          {task.active ? 'Pause' : 'Activate'}
                        </button>
                        <button className="btn btn-ghost" onClick={() => handleDeleteTask(task.id)}>
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })
              ) : (
                <p className="text-sm text-ink/60">No tasks yet. Add a few below.</p>
              )}
            </div>
          </div>

          <div className="space-y-6">
            <div className="card p-6">
              <h3 className="font-display text-xl">Import tasks</h3>
              <p className="mt-2 text-sm text-ink/60">
                Import a Notion CSV or any simple task list. We look for columns like
                Name, Category, Minutes.
              </p>
              <input
                type="file"
                accept=".csv"
                onChange={handleImportFile}
                className="mt-4 block w-full text-sm text-ink/70 file:mr-4 file:rounded-full file:border-0 file:bg-blush file:px-4 file:py-2 file:text-sm file:font-medium file:text-ink file:shadow-mini file:transition hover:file:bg-[#f1c8d4]"
              />
              {importStatus ? (
                <p className="mt-3 text-sm text-ink/60">{importStatus}</p>
              ) : null}
            </div>

            <div className="card p-6">
              <h3 className="font-display text-xl">{editingId ? 'Edit task' : 'Add a task'}</h3>
              <form className="mt-4 space-y-3" onSubmit={handleAddTask}>
                <div>
                  <label className="label">Task name</label>
                  <input
                    className="input"
                    value={formState.title}
                    onChange={(event) =>
                      setFormState((prev) => ({ ...prev, title: event.target.value }))
                    }
                    placeholder="e.g. Start the laundry"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label">Minutes</label>
                    <input
                      type="number"
                      min="1"
                      max={MAX_MINUTES}
                      className="input"
                      value={formState.minutes}
                      onChange={(event) =>
                        setFormState((prev) => ({ ...prev, minutes: event.target.value }))
                      }
                    />
                  </div>
                  <div>
                    <label className="label">Category</label>
                    <select
                      className="input"
                      value={formState.categoryId}
                      onChange={(event) =>
                        setFormState((prev) => ({ ...prev, categoryId: event.target.value }))
                      }
                    >
                      {categories.map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <p className="text-xs text-ink/60">
                  Tasks {LOW_ENERGY_MAX_MINUTES} minutes or less are auto-tagged as Low energy.
                </p>
                <div>
                  <label className="label">Notes (optional)</label>
                  <textarea
                    className="input min-h-[90px]"
                    value={formState.notes}
                    onChange={(event) =>
                      setFormState((prev) => ({ ...prev, notes: event.target.value }))
                    }
                    placeholder="Anything comforting or clarifying."
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <button className="btn btn-primary" type="submit">
                    {editingId ? 'Save changes' : 'Add task'}
                  </button>
                  {editingId ? (
                    <button className="btn btn-secondary" type="button" onClick={handleCancelEdit}>
                      Cancel edit
                    </button>
                  ) : null}
                </div>
              </form>

              <div className="mt-6">
                <label className="label">Quick add list</label>
                <textarea
                  className="input mt-2 min-h-[90px]"
                  value={bulkText}
                  onChange={(event) => setBulkText(event.target.value)}
                  placeholder="Each line becomes a task"
                />
                <button className="btn btn-secondary mt-3" onClick={handleBulkAdd}>
                  Add list
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
