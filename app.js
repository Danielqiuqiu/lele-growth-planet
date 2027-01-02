(() => {
  "use strict";

  const STORAGE_KEY = "lele-growth-planet-v1";
  let TODAY = localDateKey();
  const INTERESTS = ["go", "blocks", "reading", "basketball"];
  const HABITS = ["reading", "routine"];
  const PAGE_TITLES = {
    home: "成长总览",
    study: "学习计划",
    interests: "兴趣探索",
    habits: "习惯打卡",
    works: "乐乐的作品",
    activities: "参加的活动",
  };
  const DEFAULT_TASKS = [
    { id: "reading", title: "朗读课文，读给家人听", category: "语文", time: "15 分钟", done: false },
    { id: "math", title: "完成今天的数学口算练习", category: "数学", time: "15 分钟", done: false },
    { id: "english", title: "复习 5 个英语单词", category: "英语", time: "10 分钟", done: false },
    { id: "schoolwork", title: "整理书包，检查明天的作业", category: "整理", time: "5 分钟", done: false },
  ];

  let localBackup = readLegacyBackup();
  const backendConfigured = Boolean(window.LELE_SUPABASE_CONFIG?.url?.trim() && window.LELE_SUPABASE_CONFIG?.anonKey?.trim());
  let state = backendConfigured ? blankState() : loadLocalState(localBackup);
  let cloud = { client: null, configured: backendConfigured, connected: false, isAdmin: false };
  let mode = backendConfigured ? "locked" : "local";
  let busy = false;
  let trends = { tasks: [], interests: [], habits: [] };
  let cloudStateVersion = 0;

  function localDateKey(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function dateOffset(offset) {
    const date = new Date();
    date.setDate(date.getDate() + offset);
    return localDateKey(date);
  }

  function isDateKey(value) {
    return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
  }

  function blankState() {
    return {
      taskDate: TODAY,
      tasks: [],
      interests: Object.fromEntries(INTERESTS.map((key) => [key, 0])),
      interestLogs: [],
      habits: {},
    };
  }

  function readLegacyBackup() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch (error) {
      console.error("Could not read the local growth backup.", error);
      showToast("本机成长记录无法读取；原始数据未更改，请检查浏览器存储。");
      return null;
    }
  }

  function loadLocalState(backup = localBackup) {
    const initial = blankState();
    initial.tasks = DEFAULT_TASKS.map((task) => ({ ...task }));
    if (!backup) return initial;

    const taskDate = isDateKey(backup.taskDate) ? backup.taskDate : TODAY;
    if (Array.isArray(backup.tasks)) {
      initial.tasks = backup.tasks
        .filter((task) => task && typeof task.title === "string")
        .map((task, index) => ({
          id: String(task.id || `legacy-${index}`),
          title: task.title,
          category: task.category || "学习",
          time: task.time || "自定",
          done: taskDate === TODAY && Boolean(task.done),
        }));
    }
    if (backup.interests && typeof backup.interests === "object") {
      for (const key of INTERESTS) {
        const count = Number(backup.interests[key]);
        initial.interests[key] = Number.isFinite(count) && count > 0 ? count : 0;
      }
    }
    if (Array.isArray(backup.interestLogs)) {
      initial.interestLogs = backup.interestLogs.filter((log) =>
        log
        && INTERESTS.includes(log.interest_key)
        && isDateKey(log.occurred_on),
      );
    }
    if (backup.habits && typeof backup.habits === "object") {
      initial.habits = backup.habits;
    }
    return initial;
  }

  function saveLocalSnapshot() {
    state.taskDate = TODAY;
    try {
      const snapshot = JSON.stringify(state);
      localStorage.setItem(STORAGE_KEY, snapshot);
      localBackup = JSON.parse(snapshot);
      return true;
    } catch (error) {
      console.error("Could not save the local growth backup.", error);
      return false;
    }
  }

  function showToast(message) {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("is-visible");
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => toast.classList.remove("is-visible"), 2600);
  }
  window.showToast = showToast;

  function setNotice(message = "", retry = false) {
    const notice = document.getElementById("private-data-notice");
    const messageNode = document.getElementById("private-data-message");
    const retryButton = document.getElementById("retry-cloud-migration");
    if (!notice || !messageNode || !retryButton) return;
    notice.hidden = !message;
    messageNode.textContent = message;
    retryButton.hidden = !retry;
  }

  function setCloudStatus(message) {
    const node = document.getElementById("cloud-status");
    if (node) node.textContent = message;
    const homeNote = document.getElementById("home-data-note");
    if (homeNote) homeNote.textContent = message;
  }

  function getWeekDays() {
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date();
      date.setDate(date.getDate() - 6 + index);
      return { key: localDateKey(date), label: new Intl.DateTimeFormat("zh-CN", { weekday: "short" }).format(date) };
    });
  }

  function renderChart(containerId, values, { maxValue, suffix = "" } = {}) {
    const container = document.getElementById(containerId);
    if (!container) return;
    const days = getWeekDays();
    const peak = Math.max(1, maxValue || 0, ...values);
    container.replaceChildren(...days.map(({ key, label }, index) => {
      const value = Number(values[index]) || 0;
      const item = document.createElement("div");
      item.className = `chart-day${key === TODAY ? " is-today" : ""}`;
      item.setAttribute("aria-label", `${key}：${value}${suffix}`);
      const count = document.createElement("span");
      count.className = "chart-value";
      count.textContent = String(value);
      const track = document.createElement("span");
      track.className = "chart-track";
      const bar = document.createElement("i");
      bar.style.height = `${value > 0 ? Math.max(10, (value / peak) * 100) : 5}%`;
      track.append(bar);
      const dayLabel = document.createElement("span");
      dayLabel.className = "chart-label";
      dayLabel.textContent = label;
      item.append(count, track, dayLabel);
      return item;
    }));
  }

  function setProgressBar(id, current, total) {
    const bar = document.getElementById(id);
    if (!bar) return;
    const ratio = total > 0 ? Math.min(100, (current / total) * 100) : 0;
    bar.style.width = `${ratio}%`;
  }

  function renderTasks() {
    const list = document.getElementById("task-list");
    if (!list) return;
    list.replaceChildren();
    if (mode === "locked" || mode === "connection-error") {
      const message = document.createElement("p");
      message.className = "empty-state";
      message.textContent = "登录家长账号后，可以查看和管理家庭学习计划。";
      list.append(message);
      return;
    }
    if (!state.tasks.length) {
      const message = document.createElement("p");
      message.className = "empty-state";
      message.textContent = "今天还没有学习任务，从右侧添加一个小目标吧。";
      list.append(message);
      return;
    }

    for (const task of state.tasks) {
      const row = document.createElement("article");
      row.className = `task-item${task.done ? " is-done" : ""}`;
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = Boolean(task.done);
      checkbox.disabled = busy || !canWrite();
      checkbox.setAttribute("aria-label", `完成：${task.title}`);
      checkbox.addEventListener("change", () => toggleTask(task.id, checkbox.checked));
      const copy = document.createElement("span");
      copy.className = "task-copy";
      const title = document.createElement("strong");
      title.textContent = task.title;
      const meta = document.createElement("small");
      meta.textContent = `${task.category || "学习"} · ${task.time || "自定"}`;
      copy.append(title, meta);
      const remove = document.createElement("button");
      remove.className = "task-remove";
      remove.type = "button";
      remove.disabled = busy || !canWrite();
      remove.textContent = "×";
      remove.setAttribute("aria-label", `移除任务：${task.title}`);
      remove.addEventListener("click", () => removeTask(task.id));
      row.append(checkbox, copy, remove);
      list.append(row);
    }
  }

  function countCheckedHabits(date = TODAY) {
    const record = state.habits?.[date] || {};
    return HABITS.filter((key) => Boolean(record[key])).length;
  }

  function getStreak() {
    let streak = 0;
    for (let offset = 0; offset < 3650; offset += 1) {
      const date = dateOffset(-offset);
      if (countCheckedHabits(date) !== HABITS.length) break;
      streak += 1;
    }
    return streak;
  }

  function renderHabits() {
    const completed = countCheckedHabits();
    document.querySelectorAll("[data-habit]").forEach((checkbox) => {
      checkbox.checked = Boolean(state.habits?.[TODAY]?.[checkbox.dataset.habit]);
      checkbox.disabled = busy || !canWrite();
    });
    const count = `${completed} / ${HABITS.length}`;
    const railProgress = document.getElementById("rail-habit-progress");
    if (railProgress) railProgress.textContent = count;
    const homeCount = document.getElementById("context-habit-done");
    if (homeCount) homeCount.textContent = String(completed);
    const streak = getStreak();
    ["streak-count", "streak-large", "rail-streak-count"].forEach((id) => {
      const node = document.getElementById(id);
      if (node) node.textContent = String(streak);
    });
    const streakDots = document.getElementById("streak-dots");
    if (streakDots) {
      const dates = Array.from({ length: 7 }, (_, index) => dateOffset(index - 6));
      streakDots.replaceChildren(...dates.map((date) => {
        const dot = document.createElement("span");
        const complete = countCheckedHabits(date) === HABITS.length;
        dot.className = `streak-dot${complete ? " checked" : ""}`;
        dot.textContent = complete ? "✦" : "";
        dot.setAttribute("aria-label", `${date}：${complete ? "已完成" : "未完成"}`);
        return dot;
      }));
    }
    const progressLabel = document.getElementById("habit-progress-label");
    if (progressLabel) progressLabel.textContent = count;
    renderChart("habit-week-chart", trends.habits, { maxValue: HABITS.length, suffix: " 项习惯" });
    renderChart("rail-habit-week-chart", trends.habits, { maxValue: HABITS.length, suffix: " 项习惯" });
  }

  function renderInterests() {
    let total = 0;
    for (const key of INTERESTS) {
      const count = Number(state.interests?.[key]) || 0;
      total += count;
      document.querySelectorAll(`[data-interest-total="${key}"]`).forEach((node) => {
        node.textContent = String(count);
      });
      const railCount = document.getElementById(`rail-interest-${key}`);
      if (railCount) railCount.textContent = `${count} 次记录`;
    }
    const totalNode = document.getElementById("context-interest-total");
    if (totalNode) totalNode.textContent = String(total);
    const homeCount = document.getElementById("interest-count");
    if (homeCount) homeCount.textContent = String(total);
    renderChart("interest-week-chart", trends.interests, { suffix: " 次探索" });
  }

  function renderProgress() {
    const completed = state.tasks.filter((task) => task.done).length;
    const total = state.tasks.length;
    const ids = [
      ["study-done", completed],
      ["study-total", total],
      ["context-study-done", completed],
      ["context-study-total", total],
      ["rail-study-done", completed],
      ["rail-study-total", total],
    ];
    for (const [id, value] of ids) {
      const node = document.getElementById(id);
      if (node) node.textContent = String(value);
    }
    setProgressBar("task-progress-bar", completed, total);
    setProgressBar("rail-task-progress-bar", completed, total);
    const taskChart = trends.tasks;
    renderChart("study-week-chart", taskChart, { suffix: " 项任务" });
    renderChart("home-week-chart", taskChart.map((value, index) => value + trends.habits[index] + trends.interests[index]), { suffix: " 次成长记录" });
  }

  function canWrite() {
    return !busy && (mode === "local" || mode === "cloud");
  }

  function updateControls() {
    const locked = !canWrite();
    const taskForm = document.getElementById("task-form");
    if (taskForm) taskForm.querySelectorAll("input,button").forEach((element) => { element.disabled = locked; });
    document.querySelectorAll("[data-interest]").forEach((button) => { button.disabled = locked; });
    document.querySelectorAll("[data-habit]").forEach((checkbox) => { checkbox.disabled = locked; });
    renderTasks();
  }

  function renderAll() {
    renderTasks();
    renderProgress();
    renderInterests();
    renderHabits();
    updateControls();
  }

  function showWorkspacePage(page) {
    const routePage = page.startsWith("work/") ? "works" : page.startsWith("activity/") ? "activities" : page;
    const nextPage = PAGE_TITLES[routePage] ? routePage : "home";
    document.querySelectorAll("[data-page]").forEach((view) => { view.hidden = view.dataset.page !== nextPage; });
    const context = ["works", "activities"].includes(nextPage) ? "archives" : nextPage;
    document.querySelectorAll("[data-context]").forEach((view) => { view.hidden = view.dataset.context !== context; });
    document.querySelectorAll(".nav-link[data-nav]").forEach((link) => {
      const active = link.dataset.nav === nextPage;
      link.classList.toggle("is-active", active);
      link.classList.toggle("active", active);
      if (active) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
    const title = document.getElementById("workspace-title");
    if (title) title.textContent = PAGE_TITLES[nextPage];
    document.body.dataset.page = nextPage;
  }
  window.showWorkspacePage = showWorkspacePage;

  function daysSinceWeekStart() {
    return dateOffset(-6);
  }

  function setLocalTrends() {
    const days = getWeekDays();
    trends = {
      tasks: days.map(({ key }) => key === TODAY ? state.tasks.filter((task) => task.done).length : 0),
      interests: days.map(({ key }) => state.interestLogs.filter((log) => log.occurred_on === key).length),
      habits: days.map(({ key }) => countCheckedHabits(key)),
    };
  }

  async function checkResult(result) {
    const response = await result;
    if (response.error) throw response.error;
    return response.data;
  }

  async function fetchAllRows(createQuery) {
    const pageSize = 1000;
    const rows = [];
    for (let offset = 0; ; offset += pageSize) {
      const page = await checkResult(createQuery().range(offset, offset + pageSize - 1)) || [];
      rows.push(...page);
      if (page.length < pageSize) return rows;
    }
  }

  async function migrateLegacyData(client) {
    const marker = await checkResult(client.from("growth_data_migrations")
      .select("migration_key")
      .eq("migration_key", "local_v1")
      .maybeSingle());
    if (marker) return;

    const backup = localBackup || {
      taskDate: TODAY,
      tasks: DEFAULT_TASKS,
      interests: Object.fromEntries(INTERESTS.map((key) => [key, 0])),
      interestLogs: [],
      habits: {},
    };
    const checkinDate = isDateKey(backup.taskDate) ? backup.taskDate : TODAY;
    const sourceTasks = (Array.isArray(backup.tasks) ? backup.tasks : [])
      .map((task, index) => ({ task, index }));
    const tasks = sourceTasks
      .filter(({ task }) => task && typeof task.title === "string")
      .map(({ task, index }) => ({
        legacy_id: String(task.id || `legacy-${index}`),
        title: task.title.slice(0, 120),
        category: String(task.category || "学习").slice(0, 40),
        estimate: String(task.time || "自定").slice(0, 40),
        sort_order: index,
        active: true,
      }));

    let importedTasks = [];
    if (tasks.length) {
      importedTasks = await checkResult(client.from("growth_tasks")
        .upsert(tasks, { onConflict: "legacy_id" })
        .select("id,legacy_id"));
    }

    const taskIds = new Map((importedTasks || []).map((task) => [task.legacy_id, task.id]));
    const taskCheckins = sourceTasks
      .filter(({ task }) => task && task.done)
      .map(({ task, index }) => {
        const legacyId = String(task.id || `legacy-${index}`);
        const taskId = taskIds.get(legacyId);
        return taskId ? { task_id: taskId, checkin_date: checkinDate } : null;
      })
      .filter(Boolean);
    if (taskCheckins.length) {
      await checkResult(client.from("growth_task_checkins")
        .upsert(taskCheckins, { onConflict: "task_id,checkin_date", ignoreDuplicates: true }));
    }

    const habitCheckins = [];
    if (backup.habits && typeof backup.habits === "object") {
      for (const [date, entries] of Object.entries(backup.habits)) {
        if (!isDateKey(date) || !entries || typeof entries !== "object") continue;
        for (const key of HABITS) {
          if (entries[key]) habitCheckins.push({ habit_key: key, checkin_date: date });
        }
      }
    }
    if (habitCheckins.length) {
      await checkResult(client.from("growth_habit_checkins")
        .upsert(habitCheckins, { onConflict: "habit_key,checkin_date", ignoreDuplicates: true }));
    }

    const importedInterestLogs = (Array.isArray(backup.interestLogs) ? backup.interestLogs : [])
      .filter((log) => log && INTERESTS.includes(log.interest_key) && isDateKey(log.occurred_on))
      .map((log, index) => ({
        legacy_id: `local-v1-${index}`,
        interest_key: log.interest_key,
        occurred_on: log.occurred_on,
      }));
    if (importedInterestLogs.length) {
      await checkResult(client.from("growth_interest_logs")
        .upsert(importedInterestLogs, { onConflict: "legacy_id", ignoreDuplicates: true }));
    }
    const importedLogTotals = Object.fromEntries(INTERESTS.map((key) => [
      key,
      importedInterestLogs.filter((log) => log.interest_key === key).length,
    ]));
    const totals = INTERESTS.map((key) => {
      const count = Number(backup.interests?.[key]);
      return {
        interest_key: key,
        baseline_count: Number.isFinite(count) ? Math.max(0, Math.floor(count) - importedLogTotals[key]) : 0,
      };
    });
    await checkResult(client.from("growth_interest_totals").upsert(totals, { onConflict: "interest_key" }));
    await checkResult(client.from("growth_data_migrations").insert({
      migration_key: "local_v1",
      summary: {
        tasks: tasks.length,
        task_checkins: taskCheckins.length,
        habit_checkins: habitCheckins.length,
        interest_logs: importedInterestLogs.length,
        interest_baselines: totals.length,
      },
    }));
  }

  async function loadCloudData(client) {
    const [tasks, taskCheckins, habitCheckins, baselines, interestLogs] = await Promise.all([
      checkResult(client.from("growth_tasks").select("id,title,category,estimate,sort_order").eq("active", true).order("sort_order")),
      checkResult(client.from("growth_task_checkins").select("task_id,checkin_date").gte("checkin_date", daysSinceWeekStart())),
      fetchAllRows(() => client.from("growth_habit_checkins")
        .select("habit_key,checkin_date")
        .order("checkin_date")
        .order("habit_key")),
      checkResult(client.from("growth_interest_totals").select("interest_key,baseline_count")),
      fetchAllRows(() => client.from("growth_interest_logs")
        .select("interest_key,occurred_on")
        .order("occurred_on")
        .order("id")),
    ]);
    const todayDone = new Set(taskCheckins.filter((row) => row.checkin_date === TODAY).map((row) => row.task_id));
    state = {
      taskDate: TODAY,
      tasks: tasks.map((task) => ({
        id: task.id,
        title: task.title,
        category: task.category || "学习",
        time: task.estimate || "自定",
        done: todayDone.has(task.id),
      })),
      interests: Object.fromEntries(INTERESTS.map((key) => [key, 0])),
      interestLogs: interestLogs.map((log) => ({ interest_key: log.interest_key, occurred_on: log.occurred_on })),
      habits: {},
    };
    for (const row of baselines) state.interests[row.interest_key] = Number(row.baseline_count) || 0;
    for (const row of interestLogs) {
      if (Object.hasOwn(state.interests, row.interest_key)) state.interests[row.interest_key] += 1;
    }
    for (const row of habitCheckins) {
      state.habits[row.checkin_date] ||= {};
      state.habits[row.checkin_date][row.habit_key] = true;
    }

    const days = getWeekDays();
    trends = {
      tasks: days.map(({ key }) => taskCheckins.filter((row) => row.checkin_date === key).length),
      interests: days.map(({ key }) => interestLogs.filter((row) => row.occurred_on === key).length),
      habits: days.map(({ key }) => habitCheckins.filter((row) => row.checkin_date === key).length),
    };
    return saveLocalSnapshot();
  }

  async function syncCloudContext(detail) {
    const version = ++cloudStateVersion;
    cloud = {
      client: detail.client || cloud.client,
      configured: Boolean(detail.configured),
      connected: Boolean(detail.connected),
      isAdmin: Boolean(detail.isAdmin),
    };

    if (!cloud.configured) {
      mode = "local";
      state = loadLocalState(localBackup);
      setLocalTrends();
      setCloudStatus("本机成长记录");
      setNotice("");
      renderAll();
      return;
    }

    if (!cloud.connected || !cloud.isAdmin || !cloud.client) {
      mode = detail.error ? "connection-error" : "locked";
      state = blankState();
      trends = { tasks: Array(7).fill(0), interests: Array(7).fill(0), habits: Array(7).fill(0) };
      setCloudStatus(detail.error ? "云端连接异常" : "仅家长账号可访问");
      setNotice(detail.error
        ? "无法连接家庭云端。私人数据已锁定，请检查 Supabase 配置后重试。"
        : "学习计划、兴趣记录和习惯数据仅对家长账号开放。请从右侧档案管理登录。");
      renderAll();
      return;
    }

    mode = "cloud";
    setCloudStatus("正在同步家庭云端…");
    setNotice("正在安全同步家庭成长记录…");
    renderAll();
    try {
      await migrateLegacyData(cloud.client);
      if (version !== cloudStateVersion) return;
      const backupSaved = await loadCloudData(cloud.client);
      if (version !== cloudStateVersion) {
        if (!cloud.isAdmin) {
          mode = "locked";
          state = blankState();
          renderAll();
        }
        return;
      }
      mode = "cloud";
      setCloudStatus("家庭云端已同步");
      setNotice("");
      if (!backupSaved) showToast("云端已同步，但本机备份保存失败，请检查浏览器存储空间。");
      renderAll();
    } catch (error) {
      console.error("Could not synchronize private growth data.", error);
      if (version !== cloudStateVersion) {
        if (!cloud.isAdmin) {
          mode = "locked";
          state = blankState();
          renderAll();
        }
        return;
      }
      mode = "migration-error";
      state = loadLocalState(localBackup);
      setLocalTrends();
      setCloudStatus("云端同步失败");
      setNotice(`云端同步失败：${error.message || "未知错误"}。本机备份保留且当前为只读，请检查数据库迁移或网络后重试。`, true);
      renderAll();
    }
  }
  window.addEventListener("lele-cloud-state", (event) => {
    syncCloudContext(event.detail || {});
  });

  async function retryCloudSync() {
    if (!cloud.client || !cloud.isAdmin) {
      showToast("请先登录家长账号并确认 Supabase 配置。");
      return;
    }
    await syncCloudContext({
      client: cloud.client,
      configured: cloud.configured,
      connected: cloud.connected,
      isAdmin: cloud.isAdmin,
    });
  }

  async function runWrite(action, successMessage) {
    if (!canWrite()) {
      showToast("当前为只读状态，请登录家长账号后操作。");
      return false;
    }
    busy = true;
    updateControls();
    let succeeded = false;
    let remoteWriteCommitted = false;
    const version = cloudStateVersion;
    const previousLocalState = mode === "local" ? JSON.parse(JSON.stringify(state)) : null;
    try {
      if (mode === "cloud") {
        await action(cloud.client);
        remoteWriteCommitted = true;
        if (version !== cloudStateVersion || !cloud.isAdmin) {
          showToast("登录状态已改变，请重新登录后确认云端记录。");
          return false;
        }
        const backupSaved = await loadCloudData(cloud.client);
        if (version !== cloudStateVersion || !cloud.isAdmin) {
          if (!cloud.isAdmin) {
            mode = "locked";
            state = blankState();
          }
          showToast("登录状态已改变，请重新登录后确认云端记录。");
          return false;
        }
        if (!backupSaved) {
          showToast("云端已保存，但本机备份保存失败，请检查浏览器存储空间。");
          succeeded = true;
          return succeeded;
        }
      } else {
        await action(null);
        if (!saveLocalSnapshot()) throw new Error("本机备份保存失败，请检查浏览器存储空间。");
        setLocalTrends();
      }
      showToast(successMessage);
      succeeded = true;
    } catch (error) {
      console.error("Could not save a growth update.", error);
      if (previousLocalState && !remoteWriteCommitted) state = previousLocalState;
      if (version !== cloudStateVersion || !cloud.isAdmin) {
        if (!cloud.isAdmin) {
          mode = "locked";
          state = blankState();
        }
        showToast("登录状态已改变，请重新登录后确认云端记录。");
        return false;
      }
      if (remoteWriteCommitted) {
        mode = "migration-error";
        setCloudStatus("云端已写入，刷新失败");
        setNotice("数据已提交至云端，但刷新时遇到错误；当前为只读，请重试云端同步。", true);
        showToast("云端已写入，但刷新失败；请重试同步。");
      } else {
        showToast(`保存失败：${error.message || "请检查网络后重试"}`);
      }
    } finally {
      busy = false;
      renderAll();
    }
    return succeeded;
  }

  function makeLocalId() {
    return globalThis.crypto?.randomUUID?.() || `task-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  async function addTask(title) {
    const trimmed = title.trim();
    if (!trimmed) return;
    return runWrite(async (client) => {
      if (client) {
        await checkResult(client.from("growth_tasks").insert({
          title: trimmed,
          category: "自定",
          estimate: "自定",
          sort_order: state.tasks.length,
          active: true,
        }));
      } else {
        state.tasks.push({ id: makeLocalId(), title: trimmed, category: "自定", time: "自定", done: false });
      }
    }, "小目标已加入今天的计划！");
  }

  async function toggleTask(id, done) {
    const task = state.tasks.find((item) => item.id === id);
    if (!task) return;
    await runWrite(async (client) => {
      if (client) {
        if (done) {
          await checkResult(client.from("growth_task_checkins").upsert(
            { task_id: id, checkin_date: TODAY },
            { onConflict: "task_id,checkin_date", ignoreDuplicates: true },
          ));
        } else {
          await checkResult(client.from("growth_task_checkins").delete().eq("task_id", id).eq("checkin_date", TODAY));
        }
      } else {
        task.done = done;
      }
    }, done ? "完成一項任務，真棒！" : "已更新今天的任务。");
  }

  async function removeTask(id) {
    await runWrite(async (client) => {
      if (client) {
        await checkResult(client.from("growth_tasks").update({ active: false }).eq("id", id));
      } else {
        state.tasks = state.tasks.filter((task) => task.id !== id);
      }
    }, "已从计划中移除。");
  }

  async function toggleHabit(key, checked) {
    if (!HABITS.includes(key)) return;
    await runWrite(async (client) => {
      if (client) {
        if (checked) {
          await checkResult(client.from("growth_habit_checkins").upsert(
            { habit_key: key, checkin_date: TODAY },
            { onConflict: "habit_key,checkin_date", ignoreDuplicates: true },
          ));
        } else {
          await checkResult(client.from("growth_habit_checkins").delete().eq("habit_key", key).eq("checkin_date", TODAY));
        }
      } else {
        state.habits[TODAY] ||= {};
        state.habits[TODAY][key] = checked;
      }
    }, checked ? "好习惯已打卡，继续保持！" : "已更新今天的习惯记录。");
  }

  async function logInterest(key) {
    if (!INTERESTS.includes(key)) return;
    await runWrite(async (client) => {
      if (client) {
        await checkResult(client.from("growth_interest_logs").insert({ interest_key: key, occurred_on: TODAY }));
      } else {
        state.interests[key] = (Number(state.interests[key]) || 0) + 1;
        state.interestLogs.push({ interest_key: key, occurred_on: TODAY });
      }
    }, "新探索已记录，乐趣 +1！");
  }

  function bindEvents() {
    document.querySelectorAll("[data-nav]").forEach((link) => {
      link.addEventListener("click", (event) => {
        event.preventDefault();
        const page = link.dataset.nav;
        if (location.hash !== `#${page}`) location.hash = page;
        showWorkspacePage(page);
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    });
    window.addEventListener("hashchange", () => showWorkspacePage(location.hash.slice(1)));
    showWorkspacePage(location.hash.slice(1) || "home");

    document.getElementById("task-form")?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const input = document.getElementById("task-input");
      if (await addTask(input.value)) input.value = "";
    });
    document.querySelectorAll("[data-interest]").forEach((button) => {
      button.addEventListener("click", () => logInterest(button.dataset.interest));
    });
    document.querySelectorAll("[data-habit]").forEach((checkbox) => {
      checkbox.addEventListener("change", () => toggleHabit(checkbox.dataset.habit, checkbox.checked));
    });
    document.getElementById("retry-cloud-migration")?.addEventListener("click", retryCloudSync);
  }

  function setCurrentDate() {
    const dateNode = document.getElementById("today-date");
    if (dateNode) {
      dateNode.textContent = new Intl.DateTimeFormat("zh-CN", { month: "long", day: "numeric", weekday: "long" }).format(new Date());
    }
  }

  bindEvents();
  setCurrentDate();
  setLocalTrends();
  if (backendConfigured) {
    setCloudStatus("仅家长账号可访问");
    setNotice("学习计划、兴趣记录和习惯数据仅对家长账号开放。请从右侧档案管理登录。");
  }
  renderAll();
  window.setInterval(() => {
    const currentDate = localDateKey();
    if (currentDate === TODAY) return;
    TODAY = currentDate;
    setCurrentDate();
    if (cloud.isAdmin && cloud.connected) {
      void syncCloudContext(cloud);
    } else if (mode === "local") {
      localBackup = readLegacyBackup();
      state = loadLocalState(localBackup);
      setLocalTrends();
      renderAll();
    } else {
      renderAll();
    }
  }, 60_000);

  window.LeLeGrowth = {
    syncCloudContext,
    get mode() { return mode; },
  };
})();
