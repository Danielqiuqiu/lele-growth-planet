(() => {
  "use strict";

  const BUCKET = "lele-archives";
  const SEED_ENTRIES = [
    {
      kind: "work",
      slug: "national-day-drawing-2026",
      title: "喜迎国庆 77",
      subtitle: "2026 国庆主题手绘",
      description: "用红色、蓝色和金色画下对国庆的祝福。画面里有五星红旗、灯笼、烟花、白鸽、长城和天安门，每一种颜色都藏着自己的小心思。",
      happened_on: "2026-10-01",
      ends_on: null,
      location: "",
      images: [
        {
          url: "./assets/archives/national-day-drawing.jpg",
          alt_text: "乐乐创作的国庆主题手绘，画有五星红旗、灯笼、长城和天安门",
          sort_order: 0,
          local: true,
        },
      ],
    },
    {
      kind: "activity",
      slug: "songya-lake-go-tournament-2026",
      title: "松雅湖小学围棋精英赛",
      subtitle: "11 月 5 日精英赛第二名 · 11 月 6 日个人定级赛棋力九级",
      description: "两天的围棋挑战，既有精英赛，也有个人定级赛。乐乐在 11 月 5 日的松雅湖小学围棋精英赛获得第二名；11 月 6 日参加个人定级赛，棋力达到九级。把赛场上的专注、挑战和这段难忘经历一起收藏起来。",
      happened_on: "2026-11-05",
      ends_on: "2026-11-06",
      location: "松雅湖小学",
      images: [
        { url: "./assets/archives/go-awards.jpg", alt_text: "松雅湖小学围棋精英赛颁奖合影", sort_order: 0, local: true },
        { url: "./assets/archives/go-match.jpg", alt_text: "乐乐在围棋活动现场参加对弈", sort_order: 1, local: true },
        { url: "./assets/archives/go-certificate.jpg", alt_text: "乐乐展示围棋活动证书和奖牌", sort_order: 2, local: true },
      ],
    },
  ];

  const state = {
    client: null,
    session: null,
    isAdmin: false,
    connected: false,
    loadFailed: false,
    removedImagePaths: new Set(),
    entries: SEED_ENTRIES,
    selectedEntry: null,
  };
  let lastGrowthStateKey = "";

  const byId = (id) => document.getElementById(id);

  function setText(element, message) {
    if (element) element.textContent = message;
  }

  function setArchiveStatus(message, isError = false) {
    const status = byId("archive-status");
    setText(status, message);
    status?.classList.toggle("error", isError);
  }

  function setAdminStatus(message, isError = false) {
    const status = byId("admin-status");
    setText(status, message);
    status?.classList.toggle("error", isError);
  }

  function dispatchGrowthCloudState(error = null) {
    const detail = {
      client: state.client,
      configured: isConfigured(),
      connected: state.connected,
      isAdmin: state.isAdmin,
      error: error?.message || "",
    };
    const key = JSON.stringify([
      detail.configured,
      detail.connected,
      detail.isAdmin,
      state.session?.user?.id || "",
      detail.error,
    ]);
    if (key === lastGrowthStateKey) return;
    lastGrowthStateKey = key;
    window.dispatchEvent(new CustomEvent("lele-cloud-state", {
      detail,
    }));
  }

  function escapeDate(date) {
    if (!date) return "";
    const [year, month, day] = date.slice(0, 10).split("-");
    return `${year}.${month}.${day}`;
  }

  function formatDateRange(entry) {
    const start = escapeDate(entry.happened_on);
    if (!entry.ends_on || entry.ends_on === entry.happened_on) return start;
    const end = escapeDate(entry.ends_on);
    return `${start} — ${end}`;
  }

  function imageUrl(image) {
    if (image.url) return image.url;
    const { data } = state.client.storage.from(BUCKET).getPublicUrl(image.storage_path);
    return data.publicUrl;
  }

  function orderedImages(entry) {
    return [...(entry.images || [])].sort((left, right) => (left.sort_order || 0) - (right.sort_order || 0));
  }

  function makeImage(image, className = "") {
    const img = document.createElement("img");
    img.src = imageUrl(image);
    img.alt = image.alt_text || "";
    img.loading = "lazy";
    if (className) img.className = className;
    img.addEventListener("error", () => {
      img.classList.add("image-load-error");
      setArchiveStatus("有一张照片无法载入，请检查图片地址或云端存储权限。", true);
    });
    return img;
  }

  function detailHref(entry) {
    return `#${entry.kind}/${encodeURIComponent(entry.slug)}`;
  }

  function makeEmpty(message, description) {
    const empty = document.createElement("div");
    empty.className = "archive-empty glass-panel";
    const title = document.createElement("strong");
    title.textContent = message;
    const caption = document.createElement("span");
    caption.textContent = description;
    empty.append(title, caption);
    return empty;
  }

  function makeWorkCard(entry) {
    const card = document.createElement("article");
    card.className = "work-card";
    const link = document.createElement("a");
    link.className = "work-card-link";
    link.setAttribute("aria-label", `查看作品：${entry.title}`);
    link.href = detailHref(entry);
    const visual = document.createElement("div");
    visual.className = "work-visual";
    const images = orderedImages(entry);
    if (images[0]) visual.append(makeImage(images[0]));
    const year = document.createElement("span");
    year.className = "work-year";
    year.textContent = entry.happened_on.slice(0, 4);
    const open = document.createElement("span");
    open.className = "work-open";
    open.setAttribute("aria-hidden", "true");
    open.textContent = "↗";
    visual.append(year, open);

    const copy = document.createElement("div");
    copy.className = "work-copy";
    const meta = document.createElement("span");
    meta.className = "work-meta";
    meta.textContent = entry.subtitle || "乐乐的原创作品";
    const title = document.createElement("h3");
    title.textContent = entry.title;
    const description = document.createElement("p");
    description.textContent = entry.description;
    copy.append(meta, title, description);
    link.append(visual, copy);
    card.append(link);
    return card;
  }

  function makeActivityCard(entry) {
    const card = document.createElement("article");
    card.className = "activity-row";
    const link = document.createElement("a");
    link.className = "activity-link";
    link.href = detailHref(entry);
    const copy = document.createElement("div");
    copy.className = "activity-copy";
    const date = document.createElement("span");
    date.className = "activity-date";
    date.textContent = formatDateRange(entry);
    const title = document.createElement("h3");
    title.textContent = entry.title;
    const result = document.createElement("p");
    result.className = "activity-result";
    result.textContent = entry.subtitle;
    const description = document.createElement("p");
    description.className = "activity-description";
    description.textContent = entry.description;
    copy.append(date, title, result, description);
    if (entry.location) {
      const location = document.createElement("span");
      location.className = "activity-location";
      const marker = document.createElement("span");
      marker.setAttribute("aria-hidden", "true");
      marker.textContent = "⌖";
      location.append(marker);
      location.append(document.createTextNode(entry.location));
      copy.append(location);
    }

    const preview = document.createElement("div");
    preview.className = "activity-preview";
    const image = orderedImages(entry)[0];
    if (image) preview.append(makeImage(image));
    const more = document.createElement("span");
    more.className = "activity-more";
    more.textContent = `查看详情 · ${orderedImages(entry).length} 张照片 ↗`;
    preview.append(more);
    link.append(copy, preview);
    card.append(link);
    return card;
  }

  function renderEntries() {
    const workGrid = byId("works-grid");
    const activityList = byId("activities-list");
    workGrid.replaceChildren();
    activityList.replaceChildren();
    const works = state.entries.filter((entry) => entry.kind === "work");
    const activities = state.entries.filter((entry) => entry.kind === "activity");
    setText(byId("rail-work-count"), String(works.length));
    setText(byId("rail-activity-count"), String(activities.length));
    if (works.length) works.forEach((entry) => workGrid.append(makeWorkCard(entry)));
    else workGrid.append(makeEmpty("还没有收藏作品", "登录家长管理台，添加第一份作品。"));
    if (activities.length) activities.forEach((entry) => activityList.append(makeActivityCard(entry)));
    else activityList.append(makeEmpty("还没有活动足迹", "记录一次勇敢的尝试和新体验吧。"));
    renderAdminRecords();
  }

  function renderDetail(entry) {
    state.selectedEntry = entry;
    const content = byId("detail-content");
    content.replaceChildren();
    const layout = document.createElement("div");
    layout.className = "detail-layout";

    const gallery = document.createElement("div");
    gallery.className = "detail-gallery";
    const images = orderedImages(entry);
    const mainImage = document.createElement("img");
    mainImage.className = "detail-main-image";
    mainImage.alt = images[0]?.alt_text || entry.title;
    mainImage.src = images[0] ? imageUrl(images[0]) : "";
    gallery.append(mainImage);
    if (images.length > 1) {
      const thumbnails = document.createElement("div");
      thumbnails.className = "detail-thumbnails";
      images.forEach((image, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = `detail-thumb${index === 0 ? " active" : ""}`;
        button.setAttribute("aria-label", `查看第 ${index + 1} 张照片`);
        button.append(makeImage(image));
        button.addEventListener("click", () => {
          mainImage.src = imageUrl(image);
          mainImage.alt = image.alt_text || entry.title;
          thumbnails.querySelectorAll(".detail-thumb").forEach((item) => item.classList.remove("active"));
          button.classList.add("active");
        });
        thumbnails.append(button);
      });
      gallery.append(thumbnails);
    }

    const copy = document.createElement("section");
    copy.className = "detail-copy";
    const kicker = document.createElement("span");
    kicker.className = "detail-kicker";
    kicker.textContent = entry.kind === "work" ? "A LITTLE MASTERPIECE" : "A DAY TO REMEMBER";
    const title = document.createElement("h2");
    title.id = "detail-title";
    title.textContent = entry.title;
    const subtitle = document.createElement("p");
    subtitle.className = "detail-subtitle";
    subtitle.textContent = entry.subtitle;
    const date = document.createElement("span");
    date.className = "detail-date";
    date.textContent = `日期  ·  ${formatDateRange(entry)}`;
    const description = document.createElement("p");
    description.className = "detail-description";
    description.textContent = entry.description;
    copy.append(kicker, title, subtitle, date, description);
    if (entry.location) {
      const location = document.createElement("span");
      location.className = "detail-location";
      location.textContent = `地点  ·  ${entry.location}`;
      copy.append(location);
    }
    if (state.isAdmin && !entry.isSeed) {
      const edit = document.createElement("button");
      edit.className = "primary-button detail-edit";
      edit.type = "button";
      edit.textContent = "编辑这份档案";
      edit.addEventListener("click", () => startEdit(entry));
      copy.append(edit);
    }
    layout.append(gallery, copy);
    content.append(layout);
    if (!byId("archive-dialog").open) byId("archive-dialog").showModal();
  }

  function updateNavigation() {
    const hash = window.location.hash.slice(1);
    const section = hash.startsWith("work/") ? "works"
      : hash.startsWith("activity/") ? "activities"
        : hash || "home";
    document.querySelectorAll(".nav-link[data-nav]").forEach((link) => {
      link.classList.toggle("active", link.dataset.nav === section);
    });
  }

  function syncRoute() {
    updateNavigation();
    const match = window.location.hash.match(/^#(work|activity)\/(.+)$/);
    const dialog = byId("archive-dialog");
    if (!match) {
      if (dialog.open) dialog.close();
      return;
    }
    let slug;
    try {
      slug = decodeURIComponent(match[2]);
    } catch {
      setArchiveStatus("档案链接格式无效，请从档案列表重新打开。", true);
      closeDetail();
      return;
    }
    const entry = state.entries.find((item) => item.kind === match[1] && item.slug === slug);
    if (entry && (!dialog.open || state.selectedEntry?.slug !== entry.slug)) renderDetail(entry);
    else if (!entry) {
      if (dialog.open) dialog.close();
      const section = match[1] === "work" ? "#works" : "#activities";
      history.replaceState(null, "", `${location.pathname}${location.search}${section}`);
      updateNavigation();
    }
  }

  function normalizeDetailHash() {
    if (/^#(work|activity)\//.test(window.location.hash)) {
      const section = window.location.hash.startsWith("#work/") ? "#works" : "#activities";
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${section}`);
    }
    updateNavigation();
  }

  function closeDetail() {
    normalizeDetailHash();
    if (byId("archive-dialog").open) byId("archive-dialog").close();
  }

  async function loadSupabaseLibrary() {
    if (window.supabase?.createClient) return;
    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0";
      script.integrity = "sha384-xPlYsSCG/gQjLwknZeAPdZpraBh7KIZ+GVbdBo3yzz8sCINvO7Kj215CUGYANena";
      script.crossOrigin = "anonymous";
      script.onload = resolve;
      script.onerror = () => reject(new Error("Supabase 客户端加载失败，请检查网络后重试。"));
      document.head.append(script);
    });
    if (!window.supabase?.createClient) throw new Error("Supabase 客户端未能初始化。");
  }

  function isConfigured() {
    const config = window.LELE_SUPABASE_CONFIG;
    return Boolean(config?.url?.trim() && config?.anonKey?.trim());
  }

  function setEditorMessage(message, isError = false) {
    const element = byId("editor-message");
    setText(element, message);
    element?.classList.toggle("error", isError);
  }

  function renderAdminRecords() {
    const list = byId("admin-record-list");
    const importPanel = byId("admin-import");
    if (!list || !importPanel) return;
    list.replaceChildren();
    list.hidden = !state.isAdmin || !state.connected;
    const missingSeeds = SEED_ENTRIES.some((seed) => !state.entries.some((entry) => entry.slug === seed.slug));
    importPanel.hidden = !state.isAdmin || !state.connected || !missingSeeds;
    if (!state.isAdmin || !state.connected) return;
    state.entries.forEach((entry) => {
      const row = document.createElement("div");
      row.className = "admin-record-row";
      const title = document.createElement("span");
      title.textContent = `${entry.kind === "work" ? "作品" : "活动"} · ${entry.title}`;
      const edit = document.createElement("button");
      edit.className = "soft-button";
      edit.type = "button";
      edit.textContent = "编辑";
      edit.addEventListener("click", () => startEdit(entry));
      const remove = document.createElement("button");
      remove.className = "danger-button";
      remove.type = "button";
      remove.textContent = "删除";
      remove.addEventListener("click", () => void deleteEntry(entry));
      row.append(title, edit, remove);
      list.append(row);
    });
  }

  async function loadEntries() {
    const { data, error } = await state.client
      .from("archive_entries")
      .select("*, archive_images(*)")
      .eq("published", true)
      .order("happened_on", { ascending: false })
      .order("sort_order", { ascending: true });
    if (error) throw error;
    state.entries = data.map((entry) => ({
      ...entry,
      images: (entry.archive_images || []).sort((left, right) => left.sort_order - right.sort_order),
    }));
    state.loadFailed = false;
    renderEntries();
    setArchiveStatus(
      state.entries.length
        ? "每一份作品与回忆，都由乐乐和家人一起珍藏。"
        : "云端档案还是空的，家长可以在管理台导入首批记录。",
    );
    syncRoute();
  }

  async function cleanupStorage(paths) {
    if (!paths.length) return;
    const { error } = await state.client.storage.from(BUCKET).remove(paths);
    if (error) throw error;
  }

  function validateFiles(files, existingCount = 0) {
    if (existingCount + files.length > 8) throw new Error("每份档案最多保存 8 张照片。");
    for (const file of files) {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        throw new Error(`“${file.name}”格式不支持，请选择 JPG、PNG 或 WebP 图片。`);
      }
      if (file.size > 10 * 1024 * 1024) throw new Error(`“${file.name}”超过 10 MB，请先压缩后再上传。`);
    }
  }

  async function uploadFiles(files, userId, slug, startOrder = 0) {
    const paths = [];
    const images = [];
    try {
      for (const [index, file] of files.entries()) {
        const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
        const path = `${userId}/${slug}/${crypto.randomUUID()}.${extension}`;
        const { error } = await state.client.storage.from(BUCKET).upload(path, file, {
          contentType: file.type,
          cacheControl: "31536000",
          upsert: false,
        });
        if (error) throw error;
        paths.push(path);
        images.push({
          storage_path: path,
          alt_text: file.name.slice(0, 180),
          sort_order: startOrder + index,
        });
      }
      return { images, paths };
    } catch (error) {
      try {
        await cleanupStorage(paths);
      } catch (cleanupError) {
        console.error("上传失败后，部分图片未能清理：", cleanupError);
      }
      throw error;
    }
  }

  function makeSlug(title) {
    const random = crypto.randomUUID().slice(0, 8);
    const readable = title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 50);
    return `${readable || "archive"}-${random}`;
  }

  async function addEntry(payload, files, existingSlug = null) {
    validateFiles(files);
    if (!files.length) throw new Error("请至少选择一张照片。");
    const slug = existingSlug || makeSlug(payload.title);
    const upload = await uploadFiles(files, state.session.user.id, slug);
    try {
      const { data: entry, error } = await state.client
        .from("archive_entries")
        .insert({ ...payload, slug })
        .select()
        .single();
      if (error) throw error;
      const rows = upload.images.map((image) => ({ ...image, entry_id: entry.id }));
      const { error: imageError } = await state.client.from("archive_images").insert(rows);
      if (imageError) {
        const { error: deleteError } = await state.client.from("archive_entries").delete().eq("id", entry.id);
        if (deleteError) console.error("新增照片失败后，档案记录未能回滚：", deleteError);
        throw imageError;
      }
    } catch (error) {
      try {
        await cleanupStorage(upload.paths);
      } catch (cleanupError) {
        console.error("保存档案失败后，部分图片未能清理：", cleanupError);
      }
      throw error;
    }
  }

  async function updateEntry(entry, payload, files, removedPaths) {
    const oldImages = orderedImages(entry);
    const remainingCount = oldImages.filter((image) => !removedPaths.has(image.storage_path)).length;
    validateFiles(files, remainingCount);
    const uploaded = await uploadFiles(files, state.session.user.id, entry.slug, oldImages.length);
    let imageRowsInserted = false;
    try {
      if (uploaded.images.length) {
        const rows = uploaded.images.map((image) => ({ ...image, entry_id: entry.id }));
        const { error: imageError } = await state.client.from("archive_images").insert(rows);
        if (imageError) throw imageError;
        imageRowsInserted = true;
      }
      const { error } = await state.client.from("archive_entries").update(payload).eq("id", entry.id);
      if (error) throw error;
    } catch (error) {
      if (imageRowsInserted) {
        const { error: rollbackError } = await state.client.from("archive_images").delete().in("storage_path", uploaded.paths);
        if (rollbackError) console.error("更新失败后，新增照片记录未能回滚：", rollbackError);
      }
      try {
        await cleanupStorage(uploaded.paths);
      } catch (cleanupError) {
        console.error("更新档案失败后，部分图片未能清理：", cleanupError);
      }
      throw error;
    }
    if (removedPaths.size) {
      const { error } = await state.client.from("archive_images")
        .delete()
        .eq("entry_id", entry.id)
        .in("storage_path", [...removedPaths]);
      if (error) throw error;
      try {
        await cleanupStorage([...removedPaths]);
      } catch (error) {
        setAdminStatus("档案已更新，但部分旧照片未能从存储中清理；请检查 Supabase Storage。", true);
      }
    }
  }

  function resetEditor() {
    const form = byId("archive-editor");
    form.reset();
    form.elements.namedItem("id").value = "";
    byId("editor-title").textContent = "添加一份成长记录";
    byId("delete-entry-button").hidden = true;
    byId("existing-images").replaceChildren();
    state.removedImagePaths.clear();
    setEditorMessage("");
  }

  function startNewEntry() {
    resetEditor();
    byId("archive-editor").hidden = !state.isAdmin;
    byId("archive-editor").elements.namedItem("kind").value = "work";
    const now = new Date();
    const localToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    byId("archive-editor").elements.namedItem("date").value = localToday;
    byId("editor-title").textContent = "添加一份成长记录";
    byId("archive-editor").scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function startEdit(entry) {
    if (!state.isAdmin) return;
    closeDetail();
    const section = entry.kind === "work" ? "#works" : "#activities";
    history.replaceState(null, "", `${location.pathname}${location.search}${section}`);
    updateNavigation();
    byId("admin-panel").hidden = false;
    const form = byId("archive-editor");
    form.hidden = false;
    form.reset();
    form.elements.namedItem("id").value = entry.id;
    form.elements.namedItem("kind").value = entry.kind;
    form.elements.namedItem("title").value = entry.title;
    form.elements.namedItem("date").value = entry.happened_on;
    form.elements.namedItem("ends_on").value = entry.ends_on || "";
    form.elements.namedItem("location").value = entry.location || "";
    form.elements.namedItem("subtitle").value = entry.subtitle || "";
    form.elements.namedItem("description").value = entry.description || "";
    byId("editor-title").textContent = `编辑：${entry.title}`;
    byId("delete-entry-button").hidden = false;
    const images = byId("existing-images");
    images.replaceChildren();
    state.removedImagePaths.clear();
    orderedImages(entry).forEach((image) => {
      const item = document.createElement("div");
      item.className = "existing-image";
      item.dataset.path = image.storage_path;
      item.append(makeImage(image));
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "existing-image-remove";
      remove.setAttribute("aria-label", "标记移除此照片");
      remove.textContent = "×";
      remove.addEventListener("click", () => {
        const removed = state.removedImagePaths.has(image.storage_path);
        if (removed) state.removedImagePaths.delete(image.storage_path);
        else state.removedImagePaths.add(image.storage_path);
        item.classList.toggle("marked-remove", !removed);
        remove.setAttribute("aria-label", removed ? "标记移除此照片" : "保留此照片");
      });
      item.append(remove);
      images.append(item);
    });
    setEditorMessage("选择新照片可追加到当前相册。");
    byId("admin-panel").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function saveEditor(event) {
    event.preventDefault();
    if (!state.isAdmin || !state.connected) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const entryId = values.get("id");
    const existing = state.entries.find((entry) => entry.id === entryId);
    const files = [...values.getAll("images")].filter((file) => file instanceof File && file.size > 0);
    const payload = {
      kind: values.get("kind"),
      title: String(values.get("title")).trim(),
      subtitle: String(values.get("subtitle") || "").trim(),
      description: String(values.get("description") || "").trim(),
      happened_on: values.get("date"),
      ends_on: values.get("ends_on") || null,
      location: String(values.get("location") || "").trim(),
      published: true,
    };
    if (!payload.title || !payload.happened_on) {
      setEditorMessage("请填写标题和日期。", true);
      return;
    }
    if (payload.ends_on && payload.ends_on < payload.happened_on) {
      setEditorMessage("结束日期不能早于开始日期。", true);
      return;
    }
    try {
      setEditorMessage("正在保存档案和照片…");
      if (existing) await updateEntry(existing, payload, files, state.removedImagePaths);
      else await addEntry(payload, files);
      resetEditor();
      await loadEntries();
      showToast(existing ? "档案更新完成 ✦" : "新档案已加入收藏 ✦");
    } catch (error) {
      console.error("保存档案失败：", error);
      setEditorMessage(`保存失败：${error.message || "请检查连接和管理员权限后重试。"}`, true);
    }
  }

  async function deleteEntry(entry) {
    if (!state.isAdmin || !window.confirm(`确定删除“${entry.title}”及其照片吗？此操作无法撤销。`)) return;
    try {
      const paths = orderedImages(entry).map((image) => image.storage_path).filter(Boolean);
      const { error } = await state.client.from("archive_entries").delete().eq("id", entry.id);
      if (error) throw error;
      try {
        await cleanupStorage(paths);
      } catch (storageError) {
        console.error("档案已删除，但部分照片未能从存储中清理：", storageError);
        setAdminStatus("档案已删除，但有照片未能清理；请检查 Supabase Storage。", true);
      }
      if (state.selectedEntry?.id === entry.id && byId("archive-dialog").open) closeDetail();
      await loadEntries();
      showToast("档案已删除。");
    } catch (error) {
      console.error("删除档案失败：", error);
      setAdminStatus(`删除失败：${error.message || "请检查管理员权限后重试。"}`, true);
    }
  }

  async function importSeedEntries() {
    if (!state.isAdmin || !state.connected) return;
    const button = byId("import-seed-button");
    button.disabled = true;
    button.textContent = "正在导入…";
    try {
      for (const seed of SEED_ENTRIES) {
        if (state.entries.some((entry) => entry.slug === seed.slug)) continue;
        const { data: existing, error: lookupError } = await state.client
          .from("archive_entries")
          .select("id")
          .eq("slug", seed.slug)
          .maybeSingle();
        if (lookupError) throw lookupError;
        if (existing) {
          await loadEntries();
          continue;
        }
        const fileImages = [];
        for (const image of seed.images) {
          const response = await fetch(image.url);
          if (!response.ok) throw new Error(`无法读取初始照片：${image.url}`);
          const blob = await response.blob();
          const file = new File([blob], image.url.split("/").at(-1), { type: blob.type || "image/jpeg" });
          fileImages.push(file);
        }
        const payload = {
          kind: seed.kind,
          title: seed.title,
          subtitle: seed.subtitle,
          description: seed.description,
          happened_on: seed.happened_on,
          ends_on: seed.ends_on,
          location: seed.location,
          published: true,
        };
        await addEntry(payload, fileImages, seed.slug);
        await loadEntries();
      }
      await loadEntries();
      showToast("首批作品和活动已同步到云端 ✦");
    } catch (error) {
      console.error("导入首批档案失败：", error);
      setAdminStatus(`导入失败：${error.message || "请检查云端权限后重试。"}`, true);
    } finally {
      button.disabled = false;
      button.textContent = "导入首批档案";
    }
  }

  async function updateAdminState() {
    const loginForm = byId("admin-login-form");
    const editor = byId("archive-editor");
    const logout = byId("admin-logout");
    if (!state.session) {
      state.isAdmin = false;
      loginForm.hidden = false;
      logout.hidden = true;
      editor.hidden = true;
      renderAdminRecords();
      if (!isConfigured()) setAdminStatus("完成 Supabase 项目配置和数据库安全策略后，即可开启在线管理。");
      else setAdminStatus("登录后可管理公开展示的作品、活动和照片。");
      dispatchGrowthCloudState();
      return;
    }
    const sessionUserId = state.session.user.id;
    logout.hidden = false;
    loginForm.hidden = true;
    if (!state.connected) {
      dispatchGrowthCloudState(new Error("Supabase 尚未连接。"));
      return;
    }
    try {
      const { data, error } = await state.client.rpc("is_archive_admin");
      if (error) throw error;
      if (state.session?.user?.id !== sessionUserId) return;
      state.isAdmin = data === true;
      editor.hidden = !state.isAdmin;
      renderAdminRecords();
      if (state.isAdmin) setAdminStatus("已验证家长管理员身份，可以管理公开档案。");
      else setAdminStatus("当前账号不在管理员名单中。请用已配置的管理员邮箱登录。", true);
      dispatchGrowthCloudState();
    } catch (error) {
      if (state.session?.user?.id !== sessionUserId) return;
      state.isAdmin = false;
      editor.hidden = true;
      renderAdminRecords();
      console.error("验证管理员身份失败：", error);
      setAdminStatus(`管理员验证失败：${error.message || "请检查数据库策略。"}`, true);
      dispatchGrowthCloudState(error);
    }
  }

  async function initializeBackend() {
    if (!isConfigured()) {
      state.entries = SEED_ENTRIES;
      renderEntries();
      setArchiveStatus("正在展示首批档案。配置 Supabase 后，家长可登录并跨设备管理。");
      setAdminStatus("尚未配置 Supabase；当前显示的是公开展示用的首批档案。");
      dispatchGrowthCloudState();
      return;
    }
    try {
      await loadSupabaseLibrary();
      const config = window.LELE_SUPABASE_CONFIG;
      state.client = window.supabase.createClient(config.url.trim(), config.anonKey.trim());
      state.connected = true;
      await loadEntries();
      const { data, error } = await state.client.auth.getSession();
      if (error) throw error;
      state.session = data.session;
      state.client.auth.onAuthStateChange((_event, session) => {
        state.session = session;
        queueMicrotask(() => void updateAdminState());
      });
      await updateAdminState();
    } catch (error) {
      state.connected = false;
      state.isAdmin = false;
      state.loadFailed = true;
      state.entries = [];
      renderEntries();
      console.error("加载云端档案失败：", error);
      setArchiveStatus(`云端档案加载失败：${error.message || "请检查 Supabase 配置和网络。"}`, true);
      setAdminStatus(`Supabase 连接失败：${error.message || "请检查 Supabase 配置和网络。"}`, true);
      dispatchGrowthCloudState(error);
    }
  }

  byId("admin-toggle").addEventListener("click", () => {
    const page = location.hash === "#activities" ? "activities" : "works";
    if (location.hash !== `#${page}`) location.hash = `#${page}`;
    window.showWorkspacePage?.(page);
    requestAnimationFrame(() => byId("admin-panel").scrollIntoView({ behavior: "smooth", block: "start" }));
  });
  byId("admin-login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!state.connected) {
      setAdminStatus("Supabase 尚未连接；请先按 README 配置项目 URL、公钥、数据库策略和管理员邮箱。", true);
      return;
    }
    const email = byId("admin-email").value.trim().toLowerCase();
    try {
      const redirect = `${location.origin}${location.pathname}${location.search}`;
      const { error } = await state.client.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: redirect, shouldCreateUser: true },
      });
      if (error) throw error;
      setAdminStatus("登录链接已发送，请查看邮箱并在允许的回调地址中打开。");
    } catch (error) {
      console.error("发送管理员登录链接失败：", error);
      setAdminStatus(`发送失败：${error.message || "请检查邮箱和 Supabase Auth 配置。"}`, true);
    }
  });
  byId("admin-logout").addEventListener("click", async () => {
    try {
      const { error } = await state.client.auth.signOut();
      if (error) throw error;
      state.session = null;
      state.isAdmin = false;
      await updateAdminState();
      setAdminStatus("已安全退出。");
    } catch (error) {
      console.error("退出管理员登录失败：", error);
      setAdminStatus(`退出失败：${error.message || "请重试。"}`, true);
    }
  });
  byId("archive-editor").addEventListener("submit", (event) => void saveEditor(event));
  byId("new-entry-button").addEventListener("click", startNewEntry);
  byId("cancel-edit-button").addEventListener("click", resetEditor);
  byId("delete-entry-button").addEventListener("click", () => {
    const id = byId("archive-editor").elements.namedItem("id").value;
    const entry = state.entries.find((item) => item.id === id);
    if (entry) void deleteEntry(entry);
  });
  byId("import-seed-button").addEventListener("click", () => void importSeedEntries());
  byId("detail-close").addEventListener("click", closeDetail);
  byId("archive-dialog").addEventListener("cancel", normalizeDetailHash);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && byId("archive-dialog").open) closeDetail();
  });
  window.addEventListener("hashchange", syncRoute);
  const existingImages = document.createElement("div");
  existingImages.id = "existing-images";
  existingImages.className = "existing-images";
  byId("archive-editor").querySelector(".editor-fields").append(existingImages);
  renderEntries();
  void initializeBackend();
  syncRoute();

  window.LeLeArchive = {
    getEntries: () => state.entries,
    getBackendState: () => ({ connected: state.connected, isAdmin: state.isAdmin, loadFailed: state.loadFailed }),
  };
})();
