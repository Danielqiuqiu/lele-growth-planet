const STORAGE_KEY = "lele-growth-planet-v1";

const initialState = {
  tasks: [
    { id: "reading", title: "朗读课文，读给家人听", category: "语文", time: "15 分钟", done: false },
    { id: "math", title: "完成今天的数学口算练习", category: "数学", time: "15 分钟", done: false },
    { id: "english", title: "复习 5 个英语单词", category: "英语", time: "10 分钟", done: false },
    { id: "schoolwork", title: "整理书包，检查明天的作业", category: "整理", time: "5 分钟", done: false },
  ],
  interests: { go: 0, blocks: 0, reading: 0, basketball: 0 },
  habits: {},
};

function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return { ...structuredClone(initialState), taskDate: localDateKey() };
    const parsed = JSON.parse(saved);
    const sameDay = parsed.taskDate === localDateKey();
    return {
      tasks: Array.isArray(parsed.tasks)
        ? parsed.tasks.map((task) => sameDay ? task : { ...task, done: false })
        : structuredClone(initialState.tasks),
      interests: { ...initialState.interests, ...(parsed.interests || {}) },
      habits: parsed.habits && typeof parsed.habits === "object" ? parsed.habits : {},
      taskDate: localDateKey(),
    };
  } catch (error) {
    console.error("无法读取乐乐的成长记录：", error);
    showToast("成长记录读取失败，刷新页面后请再试一次。");
    return structuredClone(initialState);
  }
}

let state = loadState();
let toastTimer;

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.error("无法保存乐乐的成长记录：", error);
    showToast("保存失败，请检查浏览器存储空间或隐私设置。");
  }
}

function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getTodayHabits() {
  return state.habits[localDateKey()] || {};
}

function getStreak() {
  let streak = 0;
  const date = new Date();
  while (state.habits[localDateKey(date)]?.complete) {
    streak += 1;
    date.setDate(date.getDate() - 1);
  }
  return streak;
}

function showToast(message) {
  const toast = document.querySelector("#toast");
  toast.textContent = message;
  toast.classList.add("visible");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove("visible"), 2400);
}

function renderTasks() {
  const list = document.querySelector("#task-list");
  list.replaceChildren();
  if (!state.tasks.length) {
    const empty = document.createElement("div");
    empty.className = "empty-tasks";
    const title = document.createElement("strong");
    title.textContent = "今天的任务完成啦！";
    const message = document.createElement("span");
    message.textContent = "想挑战新目标？添加一个小任务吧。";
    empty.append(title, message);
    list.append(empty);
    return;
  }

  state.tasks.forEach((task) => {
    const row = document.createElement("div");
    row.className = `task-row${task.done ? " done" : ""}`;
    const toggle = document.createElement("button");
    toggle.className = "task-toggle";
    toggle.type = "button";
    toggle.setAttribute("aria-label", `${task.done ? "取消完成" : "完成"}：${task.title}`);
    const check = document.createElement("span");
    check.textContent = task.done ? "✓" : "";
    toggle.append(check);
    toggle.addEventListener("click", () => {
      task.done = !task.done;
      saveState();
      render();
      if (task.done) showToast("太棒啦！一颗努力小星星已点亮 ✦");
    });

    const name = document.createElement("span");
    name.className = "task-name";
    name.textContent = task.title;
    const time = document.createElement("span");
    time.className = "task-time";
    time.textContent = task.time || "自定";
    const category = document.createElement("span");
    category.className = "task-category";
    category.textContent = task.category || "自定";
    const remove = document.createElement("button");
    remove.className = "task-delete";
    remove.type = "button";
    remove.setAttribute("aria-label", `删除任务：${task.title}`);
    remove.textContent = "×";
    remove.addEventListener("click", () => {
      state.tasks = state.tasks.filter((item) => item.id !== task.id);
      saveState();
      render();
    });
    row.append(toggle, name, time, category, remove);
    list.append(row);
  });
}

function renderHabits() {
  const today = getTodayHabits();
  document.querySelectorAll("[data-habit]").forEach((input) => {
    input.checked = Boolean(today[input.dataset.habit]);
  });
  const completed = ["reading", "routine"].filter((id) => today[id]).length;
  const complete = completed === 2;
  state.habits[localDateKey()] = { ...today, complete };
  document.querySelector("#habit-progress-label").textContent = `${completed} / 2`;
  document.querySelector("#streak-count").textContent = String(getStreak());
  document.querySelector("#streak-large").textContent = String(getStreak());
  const dots = document.querySelector("#streak-dots");
  dots.replaceChildren();
  for (let offset = 6; offset >= 0; offset -= 1) {
    const date = new Date();
    date.setDate(date.getDate() - offset);
    const dot = document.createElement("span");
    dot.className = `streak-dot${state.habits[localDateKey(date)]?.complete ? " checked" : ""}`;
    dot.textContent = "✓";
    dots.append(dot);
  }
}

function render() {
  renderTasks();
  renderHabits();
  const done = state.tasks.filter((task) => task.done).length;
  document.querySelector("#study-done").textContent = String(done);
  document.querySelector("#study-total").textContent = String(state.tasks.length);
  const interestCount = Object.values(state.interests).reduce((total, count) => total + count, 0);
  document.querySelector("#interest-count").textContent = String(interestCount);
  document.querySelectorAll("[data-interest-total]").forEach((counter) => {
    counter.textContent = String(state.interests[counter.dataset.interestTotal] || 0);
  });
}

function setupDate() {
  const formatted = new Intl.DateTimeFormat("zh-CN", {
    month: "long",
    day: "numeric",
    weekday: "long",
  }).format(new Date());
  document.querySelector("#today-date").textContent = `今天 · ${formatted}`;
}

document.querySelector("#add-task-button").addEventListener("click", () => {
  const form = document.querySelector("#task-form");
  form.hidden = !form.hidden;
  if (!form.hidden) document.querySelector("#task-input").focus();
});

document.querySelector("#cancel-task-button").addEventListener("click", () => {
  const form = document.querySelector("#task-form");
  form.reset();
  form.hidden = true;
});

document.querySelector("#task-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = document.querySelector("#task-input");
  const title = input.value.trim();
  if (!title) return;
  state.tasks.push({
    id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title,
    category: "自定",
    time: "自定",
    done: false,
  });
  saveState();
  render();
  event.currentTarget.reset();
  event.currentTarget.hidden = true;
  showToast("新任务加入计划啦！✦");
});

document.querySelectorAll("[data-interest]").forEach((button) => {
  button.addEventListener("click", () => {
    const interest = button.dataset.interest;
    state.interests[interest] = (state.interests[interest] || 0) + 1;
    saveState();
    render();
    showToast("又一次有趣的探索，记录下来啦！✦");
  });
});

document.querySelectorAll("[data-habit]").forEach((input) => {
  input.addEventListener("change", () => {
    const today = getTodayHabits();
    state.habits[localDateKey()] = { ...today, [input.dataset.habit]: input.checked };
    render();
    saveState();
    const completed = ["reading", "routine"].filter((id) => state.habits[localDateKey()][id]).length;
    if (completed === 2) showToast("两个好习惯都完成啦！今天的星星已点亮 ✦");
    else if (input.checked) showToast("好习惯 +1，乐乐真棒！✦");
  });
});

document.querySelectorAll("[data-nav]").forEach((link) => {
  link.addEventListener("click", () => {
    document.querySelectorAll("[data-nav]").forEach((item) => item.classList.remove("active"));
    link.classList.add("active");
  });
});

setupDate();
render();
