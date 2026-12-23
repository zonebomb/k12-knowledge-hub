(function () {
  "use strict";

  const SUBJECT_LABELS = {
    math: "数学",
    chinese: "语文",
    english: "英语",
    science: "科学",
    physics: "物理",
    chemistry: "化学",
    biology: "生物",
    history: "历史",
    geography: "地理",
    morality: "道德与法治",
    politics: "思想政治",
    ai_literacy: "人工智能素养",
    coding: "编程"
  };

  const TYPE_LABELS = {
    conceptual: "概念理解",
    procedural: "运算/操作",
    reasoning: "推理证明",
    application: "综合应用",
    modeling: "数学建模"
  };

  const DIFF_LABELS = {
    basic: "基础",
    standard: "标准",
    challenge: "挑战",
    advanced: "进阶"
  };

  const STORAGE_KEY = "cn_taxonomy_viewer_profiles_v2";
  const LEGACY_KEY = "cn_taxonomy_viewer_progress_v1";

  const core = window.TAXONOMY_CORE || { topics: [], dependencies: [], standards: {}, englishDays: [] };
  const extras = window.LEARNING_EXTRAS || { englishByStage: {}, vocabByStage: {}, poemsByStage: {} };
  const topics = core.topics;
  const dependencies = core.dependencies;
  const standardsMap = core.standards;
  const englishDays = core.englishDays || [];
  const englishByStage = extras.englishByStage || {};
  const vocabByStage = extras.vocabByStage || {};
  const poemsByStage = extras.poemsByStage || {};

  const topicMap = new Map();
  const prereqsByTopic = new Map(); // topicId -> [{ id, strength, reason }]
  const depsByTopic = new Map();    // topicId -> [{ id, strength, reason }]

  for (const t of topics) {
    if (!t.subject) t.subject = "math";
    topicMap.set(t.id, t);
  }
  for (const d of dependencies) {
    if (!prereqsByTopic.has(d.topicId)) prereqsByTopic.set(d.topicId, []);
    prereqsByTopic.get(d.topicId).push({
      id: d.prerequisiteId,
      strength: d.strength || "hard",
      reason: d.reason || ""
    });
    if (!depsByTopic.has(d.prerequisiteId)) depsByTopic.set(d.prerequisiteId, []);
    depsByTopic.get(d.prerequisiteId).push({
      id: d.topicId,
      strength: d.strength || "hard",
      reason: d.reason || ""
    });
  }

  const questionCachePromises = new Map();
  const questionsByTopicCache = new Map();

  function loadSubjectQuestions(subject) {
    if (window.TAXONOMY_QUESTIONS && window.TAXONOMY_QUESTIONS[subject]) {
      indexSubjectQuestions(subject, window.TAXONOMY_QUESTIONS[subject]);
      return Promise.resolve(window.TAXONOMY_QUESTIONS[subject]);
    }
    if (questionCachePromises.has(subject)) {
      return questionCachePromises.get(subject);
    }
    const p = new Promise((resolve) => {
      const script = document.createElement("script");
      script.src = `questions/${encodeURIComponent(subject)}.js`;
      script.onload = () => {
        const list = (window.TAXONOMY_QUESTIONS && window.TAXONOMY_QUESTIONS[subject]) || [];
        indexSubjectQuestions(subject, list);
        resolve(list);
      };
      script.onerror = () => resolve([]);
      document.body.appendChild(script);
    });
    questionCachePromises.set(subject, p);
    return p;
  }

  function indexSubjectQuestions(subject, list) {
    for (const q of list) {
      if (!questionsByTopicCache.has(q.topicId)) {
        questionsByTopicCache.set(q.topicId, []);
      }
      const arr = questionsByTopicCache.get(q.topicId);
      if (!arr.some((x) => x.id === q.id)) arr.push(q);
    }
  }

  function createEmptyProfile(id, name, grade) {
    return {
      id,
      name,
      grade: String(grade || "1"),
      mastered: [],
      wrong: {},
      diagHistory: [],
      englishCheckedDays: [],
      customVideos: {},
      recitedWords: [],
      recitedPoems: [],
      customQuestions: []
    };
  }

  function loadStore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.profiles) && parsed.profiles.length) {
          return parsed;
        }
      }
      // Migrate legacy single-user progress if present
      const legacyRaw = localStorage.getItem(LEGACY_KEY);
      if (legacyRaw) {
        const leg = JSON.parse(legacyRaw);
        const def = createEmptyProfile("default", "默认孩子", "5");
        def.mastered = leg.mastered || [];
        def.wrong = leg.wrong || {};
        return { activeProfileId: "default", profiles: [def] };
      }
    } catch (_) {}
    return { activeProfileId: "default", profiles: [createEmptyProfile("default", "默认孩子", "5")] };
  }

  function getActiveProfileObj() {
    return state.store.profiles.find((p) => p.id === state.store.activeProfileId) || state.store.profiles[0];
  }

  function syncRuntimeProgress() {
    const prof = getActiveProfileObj();
    state.progress = {
      mastered: new Set(prof.mastered || []),
      wrong: prof.wrong || {},
      diagHistory: prof.diagHistory || [],
      englishCheckedDays: new Set(prof.englishCheckedDays || []),
      customVideos: prof.customVideos || {},
      recitedWords: new Set(prof.recitedWords || []),
      recitedPoems: new Set(prof.recitedPoems || []),
      customQuestions: prof.customQuestions || []
    };
  }

  function saveProgress() {
    const prof = getActiveProfileObj();
    prof.mastered = Array.from(state.progress.mastered);
    prof.wrong = state.progress.wrong;
    prof.diagHistory = state.progress.diagHistory;
    prof.englishCheckedDays = Array.from(state.progress.englishCheckedDays);
    prof.customVideos = state.progress.customVideos;
    prof.recitedWords = Array.from(state.progress.recitedWords);
    prof.recitedPoems = Array.from(state.progress.recitedPoems);
    prof.customQuestions = state.progress.customQuestions;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.store));
    } catch (_) {}
  }

  const state = {
    selectedTopicId: topics.find((t) => t.id === "cnm_221")?.id || topics[0]?.id || null,
    activeView: "explore",
    store: loadStore(),
    progress: null,
    diag: null,
    englishStage: "primary_high",
    englishDayNum: 1,
    reciteMode: "vocab",
    reciteStage: "primary"
  };
  syncRuntimeProgress();

  function gradeLabel(g, subject) {
    const n = Number(g);
    if (Number.isNaN(n)) return String(g || "未分级");
    if (n >= 1 && n <= 6) return `小学${n}年级`;
    if (n >= 7 && n <= 9) return `初中${n}年级`;
    if (subject === "english") {
      if (n >= 10 && n <= 12) return `高中必修${n - 9}`;
      if (n >= 13 && n <= 16) return `高中选必${n - 12}`;
    } else {
      if (n === 10) return "高中必修一";
      if (n === 11) return "高中必修二/下";
      if (n >= 12) return `高中选必${n - 11}`;
    }
    return `${n}年级`;
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderMathIn(el) {
    if (!el || typeof window.renderMathInElement !== "function") return;
    try {
      window.renderMathInElement(el, {
        delimiters: [
          { left: "$$", right: "$$", display: true },
          { left: "$", right: "$", display: false },
          { left: "\\(", right: "\\)", display: false },
          { left: "\\[", right: "\\]", display: true }
        ],
        throwOnError: false,
        strict: false
      });
    } catch (_) {}
  }

  // DOM refs
  const elStats = document.getElementById("global-stats");
  const elSearch = document.getElementById("global-search");
  const elSearchDrop = document.getElementById("search-dropdown");
  const elSubj = document.getElementById("filter-subject");
  const elGrade = document.getElementById("filter-grade");
  const elType = document.getElementById("filter-type");
  const elChapter = document.getElementById("filter-chapter");
  const elListCount = document.getElementById("topic-list-count");
  const elTopicList = document.getElementById("topic-list");

  function syncStageByProfileGrade() {
    const g = Number(getActiveProfileObj().grade || 5);
    if (g <= 3) state.englishStage = "primary_low";
    else if (g <= 6) state.englishStage = "primary_high";
    else if (g <= 9) state.englishStage = "junior";
    else state.englishStage = "senior";

    if (g <= 6) state.reciteStage = "primary";
    else if (g <= 9) state.reciteStage = "junior";
    else state.reciteStage = "senior";

    const enStageSel = document.getElementById("en-stage-select");
    const recStageSel = document.getElementById("recite-stage-select");
    if (enStageSel) enStageSel.value = state.englishStage;
    if (recStageSel) recStageSel.value = state.reciteStage;
  }

  function init() {
    const bootWarn = document.getElementById("js-boot-warning");
    try {
      if (!topics.length) {
        if (bootWarn) bootWarn.textContent = "⚠ 数据未加载（topics 为空），请检查浏览器是否限制了本地脚本执行。";
        return;
      }
      elStats.textContent = `${topics.length.toLocaleString()} 知识点 · ${dependencies.length.toLocaleString()} 先修边 · 13 学科`;
      populateSubjects();
      populateDiagSemesterControls();
      populateProfileSwitcher();
      syncStageByProfileGrade();
      populateEnglishDays();
      populateReciteStageOptions();
      populateCustomImportControls();
      bindEvents();
      applyFilters();
      if (state.selectedTopicId) {
        selectTopic(state.selectedTopicId, false);
      }
      renderEnglishDay();
      renderReciteView();
      renderNotebook();
      if (bootWarn) bootWarn.style.display = "none";
    } catch (err) {
      if (bootWarn) {
        bootWarn.style.display = "block";
        bootWarn.textContent = "⚠ 初始化出错：" + (err && err.message ? err.message : String(err));
      }
    }
  }

  function populateProfileSwitcher() {
    const sel = document.getElementById("profile-switcher");
    sel.innerHTML = state.store.profiles
      .map((p) => `<option value="${esc(p.id)}">${esc(p.name)} (${esc(gradeLabel(p.grade, "math"))})</option>`)
      .join("");
    sel.value = state.store.activeProfileId;
  }

  function populateDiagSemesterControls() {
    const subSel = document.getElementById("diag-sem-subject");
    const gradeSel = document.getElementById("diag-sem-grade");
    const counts = {};
    for (const t of topics) counts[t.subject] = (counts[t.subject] || 0) + 1;
    const keys = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
    subSel.innerHTML = keys.map((k) => `<option value="${k}">${esc(SUBJECT_LABELS[k] || k)}</option>`).join("");
    subSel.value = "math";

    const updateGrades = () => {
      const s = subSel.value;
      const grades = Array.from(new Set(topics.filter((t) => t.subject === s).map((t) => t.grade))).sort((a, b) => Number(a) - Number(b));
      gradeSel.innerHTML = grades.map((g) => `<option value="${esc(g)}">${esc(gradeLabel(g, s))}</option>`).join("");
    };
    subSel.addEventListener("change", updateGrades);
    updateGrades();
  }

  function populateSubjects() {
    const counts = {};
    for (const t of topics) counts[t.subject] = (counts[t.subject] || 0) + 1;
    const keys = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
    elSubj.innerHTML =
      `<option value="">全部学科 (${topics.length})</option>` +
      keys.map((k) => `<option value="${k}">${esc(SUBJECT_LABELS[k] || k)} (${counts[k]})</option>`).join("");
    elSubj.value = "math";
    populateGradesAndChapters();
  }

  function populateGradesAndChapters() {
    const subj = elSubj.value;
    const subTopics = subj ? topics.filter((t) => t.subject === subj) : topics;
    const grades = Array.from(new Set(subTopics.map((t) => t.grade))).sort((a, b) => Number(a) - Number(b));
    const prevGrade = elGrade.value;
    elGrade.innerHTML =
      `<option value="">全部年级</option>` +
      grades.map((g) => `<option value="${esc(g)}">${esc(gradeLabel(g, subj))}</option>`).join("");
    if (grades.map(String).includes(prevGrade)) elGrade.value = prevGrade;

    populateChapters();
  }

  function populateChapters() {
    const subj = elSubj.value;
    const grade = elGrade.value;
    const filtered = topics.filter((t) => (!subj || t.subject === subj) && (!grade || String(t.grade) === grade));
    const chapters = Array.from(new Set(filtered.map((t) => t.chapter).filter(Boolean)));
    const prevChap = elChapter.value;
    elChapter.innerHTML =
      `<option value="">全部章节 (${chapters.length})</option>` +
      chapters.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
    if (chapters.includes(prevChap)) elChapter.value = prevChap;
  }

  function applyFilters() {
    const subj = elSubj.value;
    const grade = elGrade.value;
    const type = elType.value;
    const chap = elChapter.value;

    const list = topics.filter((t) => {
      if (subj && t.subject !== subj) return false;
      if (grade && String(t.grade) !== grade) return false;
      if (type && t.type !== type) return false;
      if (chap && t.chapter !== chap) return false;
      return true;
    });

    elListCount.textContent = `${list.length} 个知识点`;
    const maxShow = 400;
    const slice = list.slice(0, maxShow);
    elTopicList.innerHTML = slice
      .map((t) => {
        const active = t.id === state.selectedTopicId ? "active" : "";
        const done = state.progress.mastered.has(t.id) ? `<span class="badge badge-green">已掌握</span>` : "";
        return `
          <div class="topic-item ${active}" data-id="${esc(t.id)}">
            <div class="topic-item-top">
              <span class="topic-item-name">${esc(t.name)}</span>
              ${done}
            </div>
            <div class="topic-item-sub">${esc(t.id)} · ${esc(gradeLabel(t.grade, t.subject))} · ${esc(t.chapter || "")}</div>
          </div>
        `;
      })
      .join("");
    if (list.length > maxShow) {
      elTopicList.innerHTML += `<div class="muted" style="padding:10px;text-align:center;">仅显示前 ${maxShow} 条，请使用年级/章节筛选或顶部搜索</div>`;
    }
  }

  function selectTopic(topicId, switchToExplore = true) {
    const t = topicMap.get(topicId);
    if (!t) return;
    state.selectedTopicId = topicId;

    if (switchToExplore) {
      switchView("explore");
    }

    document.querySelectorAll(".topic-item").forEach((el) => {
      el.classList.toggle("active", el.dataset.id === topicId);
    });

    renderExploreDetail(t);
  }

  function renderExploreDetail(t) {
    document.getElementById("explore-empty").classList.add("hidden");
    document.getElementById("explore-detail").classList.remove("hidden");

    const isMastered = state.progress.mastered.has(t.id);
    const badgesEl = document.getElementById("detail-badges");
    badgesEl.innerHTML = `
      <span class="badge badge-blue">${esc(SUBJECT_LABELS[t.subject] || t.subject)}</span>
      <span class="badge">${esc(gradeLabel(t.grade, t.subject))}${t.semester ? " · " + esc(t.semester) + "册" : ""}</span>
      <span class="badge">${esc(TYPE_LABELS[t.type] || t.type || "知识点")}</span>
      <span class="badge">${esc(t.id)}</span>
      ${isMastered ? `<span class="badge badge-green">已掌握</span>` : ""}
    `;

    document.getElementById("detail-name").textContent = t.name;
    document.getElementById("detail-meta").textContent = [t.domain, t.chapter].filter(Boolean).join(" · ");
    document.getElementById("detail-desc").textContent = t.description || "暂无详细描述";

    const btnMaster = document.getElementById("btn-toggle-mastered");
    btnMaster.textContent = isMastered ? "取消已掌握" : "标记已掌握";

    // Prereqs & Dependents
    const prereqs = prereqsByTopic.get(t.id) || [];
    const deps = depsByTopic.get(t.id) || [];
    document.getElementById("prereq-count").textContent = prereqs.length;
    document.getElementById("dep-count").textContent = deps.length;

    document.getElementById("detail-prereqs").innerHTML = prereqs.length
      ? prereqs.map((r) => renderRelCard(r, "前置")).join("")
      : `<div class="muted">无前置先修知识点（基础起点）</div>`;

    document.getElementById("detail-dependents").innerHTML = deps.length
      ? deps.map((r) => renderRelCard(r, "后续")).join("")
      : `<div class="muted">暂无后续拓展知识点</div>`;

    // Mastery criteria
    const criteria = t.mastery_criteria || [];
    document.getElementById("detail-mastery").innerHTML = criteria.length
      ? criteria.map((c) => `<li>${esc(c)}</li>`).join("")
      : `<li class="muted">暂无掌握标准</li>`;

    // Math links
    const linksCard = document.getElementById("detail-links-card");
    const linksEl = document.getElementById("detail-links");
    const mathLinks = t.mathLinks || [];
    if (mathLinks.length) {
      linksCard.style.display = "block";
      linksEl.innerHTML = mathLinks
        .map((id) => {
          const lt = topicMap.get(id);
          return `<div class="rel-card" data-jump="${esc(id)}"><div class="rel-card-head"><span>${esc(lt ? lt.name : id)}</span><span class="badge">${esc(id)}</span></div></div>`;
        })
        .join("");
    } else {
      linksCard.style.display = "none";
    }

    renderGraph(t.id);
    renderBilibiliVideos(t);
    renderMathIn(document.getElementById("explore-detail"));
    loadTopicQuestionsPreview(t);
  }

  function getRecommendedUps(subject, grade) {
    const g = Number(grade);
    if (subject === "math") {
      if (g >= 10) return [{ name: "一数", q: "一数" }, { name: "宋浩老师", q: "宋浩" }, { name: "高中数学精讲", q: "高中数学" }];
      if (g >= 7) return [{ name: "一数", q: "一数" }, { name: "乐乐课堂", q: "乐乐课堂 初中数学" }];
      return [{ name: "乐乐课堂", q: "乐乐课堂 小学数学" }, { name: "小学数学精讲", q: "小学数学" }];
    }
    if (subject === "physics") return [{ name: "黄夫人物理", q: "黄夫人" }, { name: "李永乐老师", q: "李永乐" }];
    if (subject === "chemistry") return [{ name: "一化儿", q: "一化儿" }];
    if (subject === "biology") return [{ name: "汉水丑生", q: "汉水丑生" }, { name: "生物精讲", q: "生物" }];
    if (subject === "english") return [{ name: "英语语法精讲", q: "英语" }];
    return [];
  }

  function renderBilibiliVideos(t) {
    const el = document.getElementById("detail-videos");
    const customEl = document.getElementById("detail-custom-videos");
    if (!el) return;

    const subjName = SUBJECT_LABELS[t.subject] || t.subject;
    const gLabel = gradeLabel(t.grade, t.subject);
    const ups = getRecommendedUps(t.subject, t.grade);

    const links = ups.map((u) => ({
      label: `B站 · ${u.name} 讲「${t.name}」`,
      url: `https://search.bilibili.com/all?keyword=${encodeURIComponent(`${u.q} ${t.name}`)}`,
      primary: true
    }));
    links.push({
      label: `B站综合搜索「${gLabel} ${subjName} ${t.name}」`,
      url: `https://search.bilibili.com/all?keyword=${encodeURIComponent(`${gLabel} ${subjName} ${t.name}`)}`,
      primary: false
    });

    el.innerHTML = links
      .map(
        (lk) =>
          `<a class="video-link-btn ${lk.primary ? "primary-up" : ""}" href="${esc(lk.url)}" target="_blank" rel="noopener noreferrer">▶ ${esc(lk.label)}</a>`
      )
      .join("");

    const saved = (state.progress.customVideos && state.progress.customVideos[t.id]) || [];
    customEl.innerHTML = saved.length
      ? saved
          .map(
            (v, idx) => `
          <div class="en-variant-row">
            <a href="${esc(v.url)}" target="_blank" rel="noopener noreferrer" style="font-weight:600;color:var(--primary);text-decoration:none;">▶ ${esc(v.title)}</a>
            <button class="btn btn-ghost btn-sm" data-del-video="${idx}">删除</button>
          </div>`
          )
          .join("")
      : "";
  }

  function renderRelCard(rel) {
    const target = topicMap.get(rel.id);
    const name = target ? target.name : rel.id;
    const badgeCls = rel.strength === "hard" ? "badge-blue" : "";
    const meta = target ? `${SUBJECT_LABELS[target.subject] || target.subject} · ${gradeLabel(target.grade, target.subject)}` : "";
    return `
      <div class="rel-card" data-jump="${esc(rel.id)}">
        <div class="rel-card-head">
          <span>${esc(name)}</span>
          <span>
            <span class="badge ${badgeCls}">${esc(rel.strength)}</span>
            <span class="badge">${esc(rel.id)}</span>
          </span>
        </div>
        <div class="rel-card-reason">${esc(meta)}${rel.reason ? " — " + esc(rel.reason) : ""}</div>
      </div>
    `;
  }

  // Layered SVG DAG Graph
  function renderGraph(centerId) {
    const upDepth = Number(document.getElementById("graph-up-depth").value || 2);
    const downDepth = Number(document.getElementById("graph-down-depth").value || 1);
    const svg = document.getElementById("graph-svg");

    const levels = new Map(); // id -> layer (-upDepth .. +downDepth)
    levels.set(centerId, 0);

    // BFS up (prerequisites -> negative layers)
    let queue = [{ id: centerId, d: 0 }];
    while (queue.length) {
      const { id, d } = queue.shift();
      if (d <= -upDepth) continue;
      for (const p of prereqsByTopic.get(id) || []) {
        if (!topicMap.has(p.id)) continue;
        if (!levels.has(p.id) || levels.get(p.id) > d - 1) {
          levels.set(p.id, d - 1);
          queue.push({ id: p.id, d: d - 1 });
        }
      }
    }

    // BFS down (dependents -> positive layers)
    queue = [{ id: centerId, d: 0 }];
    while (queue.length) {
      const { id, d } = queue.shift();
      if (d >= downDepth) continue;
      for (const dep of depsByTopic.get(id) || []) {
        if (!topicMap.has(dep.id)) continue;
        if (!levels.has(dep.id)) {
          levels.set(dep.id, d + 1);
          queue.push({ id: dep.id, d: d + 1 });
        }
      }
    }

    // Group by layer
    const byLayer = new Map();
    for (const [id, lv] of levels.entries()) {
      if (!byLayer.has(lv)) byLayer.set(lv, []);
      byLayer.get(lv).push(id);
    }
    const sortedLayers = Array.from(byLayer.keys()).sort((a, b) => a - b);

    const nodeW = 168;
    const nodeH = 48;
    const gapX = 24;
    const gapY = 66;
    const padX = 30;
    const padY = 26;

    const maxCols = Math.max(1, ...sortedLayers.map((lv) => byLayer.get(lv).length));
    const totalW = Math.max(760, padX * 2 + maxCols * nodeW + (maxCols - 1) * gapX);
    const totalH = Math.max(240, padY * 2 + sortedLayers.length * nodeH + (sortedLayers.length - 1) * gapY);

    const pos = new Map();
    sortedLayers.forEach((lv, rowIdx) => {
      const ids = byLayer.get(lv);
      const rowW = ids.length * nodeW + (ids.length - 1) * gapX;
      const startX = (totalW - rowW) / 2;
      const y = padY + rowIdx * (nodeH + gapY);
      ids.forEach((id, colIdx) => {
        pos.set(id, { x: startX + colIdx * (nodeW + gapX), y });
      });
    });

    // Collect edges between visible nodes
    const edges = [];
    for (const id of levels.keys()) {
      for (const p of prereqsByTopic.get(id) || []) {
        if (levels.has(p.id)) {
          edges.push({ from: p.id, to: id, strength: p.strength });
        }
      }
    }

    let html = `
      <defs>
        <marker id="arrow-hard" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#2563eb" />
        </marker>
        <marker id="arrow-soft" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#94a3b8" />
        </marker>
      </defs>
    `;

    for (const e of edges) {
      const a = pos.get(e.from);
      const b = pos.get(e.to);
      if (!a || !b) continue;
      const x1 = a.x + nodeW / 2;
      const y1 = a.y + nodeH;
      const x2 = b.x + nodeW / 2;
      const y2 = b.y;
      const cy = (y1 + y2) / 2;
      const isHard = e.strength === "hard";
      const stroke = isHard ? "#2563eb" : "#94a3b8";
      const dash = isHard ? "" : `stroke-dasharray="5,4"`;
      const marker = isHard ? "url(#arrow-hard)" : "url(#arrow-soft)";
      html += `<path d="M ${x1} ${y1} C ${x1} ${cy}, ${x2} ${cy}, ${x2} ${y2}" fill="none" stroke="${stroke}" stroke-width="${isHard ? 1.8 : 1.4}" ${dash} marker-end="${marker}" opacity="0.85" />`;
    }

    for (const [id, p] of pos.entries()) {
      const t = topicMap.get(id);
      const isCenter = id === centerId;
      const isMastered = state.progress.mastered.has(id);
      const fill = isCenter ? "#2563eb" : isMastered ? "#f0fdf4" : "#ffffff";
      const stroke = isCenter ? "#1d4ed8" : isMastered ? "#16a34a" : "#cbd5e1";
      const textFill = isCenter ? "#ffffff" : "#0f172a";
      const subFill = isCenter ? "#dbeafe" : "#64748b";
      const label = t ? t.name : id;
      const shortName = label.length > 12 ? label.slice(0, 11) + "…" : label;
      const sub = t ? `${gradeLabel(t.grade, t.subject)} · ${id}` : id;

      html += `
        <g class="graph-node" data-jump="${esc(id)}" style="cursor:pointer;">
          <rect x="${p.x}" y="${p.y}" width="${nodeW}" height="${nodeH}" rx="10" fill="${fill}" stroke="${stroke}" stroke-width="${isCenter ? 2.4 : 1.4}" />
          <text x="${p.x + nodeW / 2}" y="${p.y + 20}" text-anchor="middle" font-size="12.5" font-weight="600" fill="${textFill}">${esc(shortName)}</text>
          <text x="${p.x + nodeW / 2}" y="${p.y + 37}" text-anchor="middle" font-size="10.5" fill="${subFill}">${esc(sub)}</text>
        </g>
      `;
    }

    svg.setAttribute("width", totalW);
    svg.setAttribute("height", totalH);
    svg.setAttribute("viewBox", `0 0 ${totalW} ${totalH}`);
    svg.innerHTML = html;
  }

  async function loadTopicQuestionsPreview(topic) {
    const container = document.getElementById("detail-questions");
    const countEl = document.getElementById("detail-q-count");
    container.innerHTML = `<div class="muted">正在加载 ${esc(SUBJECT_LABELS[topic.subject] || topic.subject)} 题库...</div>`;
    await loadSubjectQuestions(topic.subject);
    const list = questionsByTopicCache.get(topic.id) || [];
    countEl.textContent = list.length;
    if (!list.length) {
      container.innerHTML = `<div class="muted">该知识点暂无配套题库。</div>`;
      return;
    }
    container.innerHTML = list.map((q, idx) => renderQuestionCardHTML(q, idx + 1, topic.subject)).join("");
    renderMathIn(container);
    bindQuestionCards(container);
  }

  function renderQuestionCardHTML(q, num, subject) {
    const diffBadge = `<span class="badge">${esc(DIFF_LABELS[q.difficulty] || q.difficulty || "标准")}</span>`;
    let body = "";
    if (q.type === "choice" && Array.isArray(q.choices)) {
      body = `<div class="q-choices">` +
        q.choices
          .map((c) => `<button class="q-choice-btn" data-key="${esc(c.key)}"><strong>${esc(c.key)}.</strong> ${esc(c.text)}</button>`)
          .join("") +
        `</div>`;
    } else {
      body = `
        <div class="q-input-row">
          <input type="text" class="q-text-input" placeholder="请输入答案（主观题可直接点右侧查看解析）" />
          <button class="btn btn-primary btn-sm q-submit-input">提交核对</button>
          <button class="btn btn-ghost btn-sm q-reveal-btn">查看答案与解析</button>
        </div>
      `;
    }
    return `
      <div class="q-card" data-qid="${esc(q.id)}" data-topic-id="${esc(q.topicId)}" data-subject="${esc(subject || "")}">
        <div class="q-head">
          <span>第 ${num} 题 · ${esc(q.id)}</span>
          ${diffBadge}
        </div>
        <div class="q-prompt">${esc(q.prompt)}</div>
        ${body}
        <div class="q-feedback hidden"></div>
      </div>
    `;
  }

  function normalizeAns(val) {
    return String(val ?? "")
      .trim()
      .replace(/\s+/g, "")
      .toLowerCase();
  }

  function checkAnswer(q, userAnswer) {
    if (q.type === "choice") {
      return normalizeAns(userAnswer) === normalizeAns(q.answer);
    }
    const u = normalizeAns(userAnswer);
    const a = normalizeAns(q.answer);
    if (u === a) return true;
    const un = Number(u);
    const an = Number(a);
    if (!Number.isNaN(un) && !Number.isNaN(an) && Math.abs(un - an) < 1e-6) return true;
    return false;
  }

  function bindQuestionCards(container, onAnswered) {
    container.querySelectorAll(".q-card").forEach((card) => {
      const qid = card.dataset.qid;
      const tid = card.dataset.topicId;
      const q = (questionsByTopicCache.get(tid) || []).find((x) => x.id === qid) ||
        (card._diagQuestion || null);
      if (!q) return;

      const fb = card.querySelector(".q-feedback");
      const showResult = (ok, userAns) => {
        fb.classList.remove("hidden", "ok", "err");
        fb.classList.add(ok ? "ok" : "err");
        fb.innerHTML = `
          <div><strong>${ok ? "回答正确！" : "回答有误"}</strong> 正确答案：<span class="ans-math" style="font-weight:600;color:#0f172a;">${esc(q.answer)}</span></div>
          ${q.explanation ? `<div style="margin-top:4px;">解析：${esc(q.explanation)}</div>` : ""}
          ${q.verify ? `<div class="muted" style="margin-top:4px;">校验式：<code>${esc(q.verify)}</code></div>` : ""}
        `;
        renderMathIn(fb);
        if (!ok) {
          recordWrongQuestion(q, tid);
        }
        if (onAnswered) onAnswered(ok, q, userAns);
      };

      card.querySelectorAll(".q-choice-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (card.dataset.answered) return;
          card.dataset.answered = "1";
          const chosen = btn.dataset.key;
          const ok = checkAnswer(q, chosen);
          card.querySelectorAll(".q-choice-btn").forEach((b) => {
            if (normalizeAns(b.dataset.key) === normalizeAns(q.answer)) b.classList.add("correct");
            else if (b === btn && !ok) b.classList.add("wrong");
          });
          showResult(ok, chosen);
        });
      });

      const subBtn = card.querySelector(".q-submit-input");
      const revBtn = card.querySelector(".q-reveal-btn");
      const txtInput = card.querySelector(".q-text-input");
      if (revBtn) {
        revBtn.addEventListener("click", () => {
          if (card.dataset.answered) return;
          card.dataset.answered = "1";
          fb.classList.remove("hidden", "ok", "err");
          fb.innerHTML = `
            <div><strong>参考答案：</strong><span class="ans-math" style="font-weight:600;color:#0f172a;">${esc(q.answer)}</span></div>
            ${q.explanation ? `<div style="margin-top:4px;">解析：${esc(q.explanation)}</div>` : ""}
          `;
          renderMathIn(fb);
          if (onAnswered) onAnswered(true, q, "");
        });
      }
      if (subBtn && txtInput) {
        const submit = () => {
          if (card.dataset.answered) return;
          const val = txtInput.value.trim();
          if (!val) return;
          card.dataset.answered = "1";
          const ok = checkAnswer(q, val);
          showResult(ok, val);
        };
        subBtn.addEventListener("click", submit);
        txtInput.addEventListener("keydown", (e) => {
          if (e.key === "Enter") submit();
        });
      }
    });
  }

  function recordWrongQuestion(q, topicId) {
    const t = topicMap.get(topicId);
    const existing = state.progress.wrong[q.id];
    state.progress.wrong[q.id] = {
      id: q.id,
      topicId,
      subject: t ? t.subject : "math",
      type: q.type || "short",
      choices: q.choices || null,
      prompt: q.prompt,
      answer: q.answer,
      explanation: q.explanation || "",
      count: (existing ? existing.count : 0) + 1
    };
    saveProgress();
    renderNotebook();
  }

  // Adaptive Diagnosis Engine
  async function startDiagnosis(targetId) {
    const t = topicMap.get(targetId);
    if (!t) return;
    switchView("diagnose");
    await loadSubjectQuestions(t.subject);

    state.diag = {
      mode: "single",
      title: `${t.name} (${t.id})`,
      targetId,
      includeSoft: document.getElementById("diag-include-soft").checked,
      queue: [targetId],
      visited: new Set([targetId]),
      history: []
    };
    renderDiagnosisStep();
  }

  async function startSemesterDiagnosis() {
    const subj = document.getElementById("diag-sem-subject").value;
    const grade = document.getElementById("diag-sem-grade").value;
    const term = document.getElementById("diag-sem-term").value;
    let pool = topics.filter((t) => {
      if (t.subject !== subj) return false;
      if (String(t.grade) !== String(grade)) return false;
      if (term && t.semester !== term) return false;
      return true;
    });
    if (!pool.length) {
      alert("该学科年级/学期下暂无知识点。");
      return;
    }
    await loadSubjectQuestions(subj);
    // Pick evenly distributed up to 10 topics
    const step = Math.max(1, Math.floor(pool.length / 10));
    const sampled = [];
    for (let i = 0; i < pool.length && sampled.length < 10; i += step) {
      sampled.push(pool[i].id);
    }
    state.diag = {
      mode: "semester",
      title: `${SUBJECT_LABELS[subj] || subj} · ${gradeLabel(grade, subj)}${term ? " · " + term + "册" : ""} 整册筛查`,
      targetId: sampled[0],
      includeSoft: document.getElementById("diag-include-soft").checked,
      queue: sampled,
      visited: new Set(sampled),
      history: []
    };
    renderDiagnosisStep();
  }

  async function pickDiagQuestion(topic) {
    await loadSubjectQuestions(topic.subject);
    const pool = questionsByTopicCache.get(topic.id) || [];
    if (pool.length) {
      return pool.find((q) => q.difficulty === "basic") || pool[0];
    }
    if (topic.diagnostic_question && topic.diagnostic_question.question) {
      return {
        id: topic.id + "_diag",
        topicId: topic.id,
        type: "short",
        difficulty: "basic",
        prompt: topic.diagnostic_question.question,
        answer: topic.diagnostic_question.answer || "",
        explanation: topic.diagnostic_question.explanation || ""
      };
    }
    return null;
  }

  async function renderDiagnosisStep() {
    const d = state.diag;
    const banner = document.getElementById("diag-target-banner");
    const trail = document.getElementById("diag-trail");
    const stage = document.getElementById("diag-stage");
    const targetTopic = topicMap.get(d.targetId);

    banner.innerHTML = `诊断模式：<strong>${esc(d.title || targetTopic.name)}</strong>`;

    const currentId = d.queue[0];
    trail.innerHTML =
      d.history
        .map((h) => {
          const ht = topicMap.get(h.topicId);
          return `<span class="trail-chip ${h.status}">${esc(ht ? ht.name : h.topicId)} (${h.status === "pass" ? "✓" : "✗"})</span>`;
        })
        .join("") +
      (currentId ? `<span class="trail-chip current">当前：${esc(topicMap.get(currentId)?.name || currentId)}</span>` : "");

    if (!currentId) {
      const fails = d.history.filter((h) => h.status === "fail").map((h) => h.topicId);
      // Save to profile history once
      if (!d.saved) {
        d.saved = true;
        state.progress.diagHistory.unshift({
          time: new Date().toLocaleString(),
          title: d.title || targetTopic.name,
          total: d.history.length,
          weakCount: fails.length,
          weakIds: fails
        });
        state.progress.diagHistory = state.progress.diagHistory.slice(0, 30);
        saveProgress();
        renderNotebook();
      }
      stage.innerHTML = `
        <div class="q-card" style="background:#fff;">
          <h3>诊断完成（已保存至「${esc(getActiveProfileObj().name)}」档案）</h3>
          ${
            fails.length === 0
              ? `<p><strong>${esc(d.title || targetTopic.name)}</strong> 诊断全部通过，前置基础扎实！</p>`
              : `<p>共回溯定位到 <strong>${fails.length}</strong> 个薄弱知识点（建议按从先修到后续的顺序复习）：</p>
                 <div class="rel-list" style="margin-top:10px;">
                   ${fails
                     .slice()
                     .reverse()
                     .map((fid) => {
                       const ft = topicMap.get(fid);
                       return `<div class="rel-card" data-jump="${esc(fid)}"><div class="rel-card-head"><span>${esc(ft ? ft.name : fid)}</span><span class="badge badge-red">薄弱点 · ${esc(fid)}</span></div><div class="rel-card-reason">${esc(ft ? ft.description : "")}</div></div>`;
                     })
                     .join("")}
                 </div>`
          }
        </div>
      `;
      return;
    }

    const curTopic = topicMap.get(currentId);
    const q = await pickDiagQuestion(curTopic);
    if (!q) {
      d.queue.shift();
      d.history.push({ topicId: currentId, status: "pass" });
      renderDiagnosisStep();
      return;
    }

    stage.innerHTML = renderQuestionCardHTML(q, d.history.length + 1, curTopic.subject) +
      `<div style="margin-top:12px;display:flex;justify-content:flex-end;">
         <button class="btn btn-primary hidden" id="diag-next-btn">继续下一步 →</button>
       </div>`;

    const card = stage.querySelector(".q-card");
    card._diagQuestion = q;
    renderMathIn(stage);
    bindQuestionCards(stage, (ok) => {
      d.queue.shift();
      d.history.push({ topicId: currentId, status: ok ? "pass" : "fail" });
      if (!ok) {
        const prereqs = (prereqsByTopic.get(currentId) || []).filter(
          (p) => (d.includeSoft || p.strength === "hard") && topicMap.has(p.id) && !d.visited.has(p.id)
        );
        for (const p of prereqs) {
          d.visited.add(p.id);
          d.queue.unshift(p.id);
        }
      }
      const nextBtn = document.getElementById("diag-next-btn");
      nextBtn.classList.remove("hidden");
      nextBtn.addEventListener("click", () => renderDiagnosisStep());
    });
  }

  // Practice Mode
  async function startPractice() {
    const scope = document.getElementById("prac-scope").value;
    const diff = document.getElementById("prac-diff").value;
    const stage = document.getElementById("practice-stage");

    let pool = [];
    const customList = state.progress.customQuestions || [];
    if (scope === "custom") {
      pool = customList.slice();
    } else if (scope === "gaokao") {
      const gk = window.GAOKAO_QUESTIONS || {};
      const subj = elSubj.value || "math";
      pool = (gk[subj] || []).slice();
      if (!pool.length) {
        stage.innerHTML = `<div class="empty-state"><p>当前左侧筛选学科「${esc(SUBJECT_LABELS[subj] || subj)}」暂无高考真题，请在左侧切换为高中 9 科（语数英物化生政史地）之一。</p></div>`;
        return;
      }
    } else if (scope === "topic" && state.selectedTopicId) {
      const t = topicMap.get(state.selectedTopicId);
      await loadSubjectQuestions(t.subject);
      pool = (questionsByTopicCache.get(t.id) || []).concat(customList.filter((c) => c.topicId === t.id));
    } else {
      const subj = elSubj.value || "math";
      const list = await loadSubjectQuestions(subj);
      pool = list.concat(customList.filter((c) => c.subject === subj));
    }

    if (diff && scope !== "gaokao") pool = pool.filter((q) => q.difficulty === diff);
    if (!pool.length) {
      stage.innerHTML = `<div class="empty-state"><p>当前条件下暂无题目，请更换难度或范围。</p></div>`;
      return;
    }

    // Shuffle and pick up to 10
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const picked = pool.slice(0, 10);

    stage.innerHTML = `<div class="questions-preview">` +
      picked.map((q, idx) => renderQuestionCardHTML(q, idx + 1, q.subject || topicMap.get(q.topicId)?.subject || "")).join("") +
      `</div>`;
    stage.querySelectorAll(".q-card").forEach((card, i) => {
      card._diagQuestion = picked[i];
    });
    renderMathIn(stage);
    bindQuestionCards(stage);
  }

  // English Daily Sentence (Age-grouped)
  function getCurrentEnglishList() {
    if (state.englishStage === "all180") return englishDays;
    return englishByStage[state.englishStage] || englishDays;
  }

  function populateEnglishDays() {
    const sel = document.getElementById("en-day-select");
    const list = getCurrentEnglishList();
    if (!list.length) {
      sel.innerHTML = `<option value="1">暂无数据</option>`;
      return;
    }
    sel.innerHTML = list
      .map((d) => `<option value="${d.day}">第 ${d.day} 句：${esc(d.sentence)}</option>`)
      .join("");
    if (!list.some((d) => d.day === state.englishDayNum)) {
      state.englishDayNum = list[0].day;
    }
  }

  function speakText(text, lang = "en-US", rate = 0.95) {
    if (!("speechSynthesis" in window)) {
      alert("当前浏览器不支持语音合成朗读。");
      return;
    }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    u.rate = rate;
    window.speechSynthesis.speak(u);
  }

  function renderEnglishDay() {
    const stage = document.getElementById("en-stage");
    const progEl = document.getElementById("en-progress-text");
    const sel = document.getElementById("en-day-select");
    const checkBtn = document.getElementById("en-checkin-btn");
    const list = getCurrentEnglishList();

    const checkedCount = state.progress.englishCheckedDays.size;
    progEl.textContent = `当前档案「${getActiveProfileObj().name}」累计打卡 ${checkedCount} 句（当前分类共 ${list.length} 句）`;

    const item = list.find((d) => d.day === state.englishDayNum) || list[0];
    if (!item) {
      stage.innerHTML = `<div class="empty-state">暂无英语每日一句数据</div>`;
      return;
    }
    sel.value = String(item.day);
    const checkKey = `${state.englishStage}_${item.day}`;
    const isChecked = state.progress.englishCheckedDays.has(checkKey) || state.progress.englishCheckedDays.has(item.day);
    checkBtn.textContent = isChecked ? "✓ 本句已打卡（点击取消）" : "完成今日打卡";
    checkBtn.className = isChecked ? "btn btn-secondary btn-sm" : "btn btn-primary btn-sm";

    stage.innerHTML = `
      <div class="en-hero">
        <span class="badge badge-blue">Day ${item.day}</span>
        ${isChecked ? `<span class="badge badge-green">已打卡</span>` : ""}
        <div class="en-sentence">${esc(item.sentence)}</div>
        <div class="en-translation">${esc(item.translation)}</div>
        <div class="practice-controls">
          <button class="btn btn-primary btn-sm" id="en-speak-normal">🔊 朗读原句</button>
          <button class="btn btn-secondary btn-sm" id="en-speak-slow">🐢 慢速朗读</button>
        </div>
      </div>
      <h3>重点词块拆解</h3>
      <div class="en-words">
        ${(item.words || []).map((w) => `<div class="en-word-pill"><strong>${esc(w.en)}</strong>：${esc(w.zh)}</div>`).join("")}
      </div>
      ${item.tip ? `<div class="en-tip"><strong>语法 / 用法小贴士：</strong>${esc(item.tip)}</div>` : ""}
      ${
        item.variants && item.variants.length
          ? `<h3>举一反三 · 同级替换练习</h3>
             <div>
               ${item.variants
                 .map(
                   (v, idx) => `
                 <div class="en-variant-row">
                   <div><strong>${esc(v.en)}</strong> <span class="muted" style="margin-left:8px;">${esc(v.zh)}</span></div>
                   <button class="btn btn-ghost btn-sm" data-speak-idx="${idx}">🔊 朗读</button>
                 </div>`
                 )
                 .join("")}
             </div>`
          : ""
      }
    `;

    document.getElementById("en-speak-normal")?.addEventListener("click", () => speakText(item.sentence, "en-US", 0.95));
    document.getElementById("en-speak-slow")?.addEventListener("click", () => speakText(item.sentence, "en-US", 0.65));
    stage.querySelectorAll("[data-speak-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const v = item.variants[Number(btn.dataset.speakIdx)];
        if (v) speakText(v.en, "en-US", 0.95);
      });
    });
  }

  function populateReciteStageOptions() {
    const sel = document.getElementById("recite-stage-select");
    const catSel = document.getElementById("recite-poem-cat");
    if (!sel) return;
    if (state.reciteMode === "vocab") {
      const opts = [
        ["primary", "小学必背词汇"],
        ["junior", "初中必背词汇"],
        ["senior", "高中必背词汇"],
        ["cet4", "四级词汇 (CET-4)"],
        ["cet6", "六级词汇 (CET-6)"],
        ["ielts", "雅思词汇 (IELTS)"]
      ];
      sel.innerHTML = opts.map(([v, l]) => `<option value="${v}">${l}</option>`).join("");
      if (!opts.some(([v]) => v === state.reciteStage)) state.reciteStage = "primary";
      sel.value = state.reciteStage;
      if (catSel) catSel.classList.add("hidden");
    } else {
      const opts = [
        ["primary", "小学古诗词"],
        ["junior", "初中古诗文"],
        ["senior", "高中古诗文"]
      ];
      sel.innerHTML = opts.map(([v, l]) => `<option value="${v}">${l}</option>`).join("");
      if (!opts.some(([v]) => v === state.reciteStage)) state.reciteStage = "primary";
      sel.value = state.reciteStage;
      if (catSel) catSel.classList.remove("hidden");
    }
  }

  // Recite View (Vocabulary & Classic Poems)
  function renderReciteView() {
    const stage = document.getElementById("recite-stage");
    const progEl = document.getElementById("recite-progress-text");
    const hideMode = document.getElementById("recite-hide-mode")?.checked;
    const catFilter = document.getElementById("recite-poem-cat")?.value || "";
    const btnVocab = document.getElementById("recite-tab-vocab");
    const btnPoem = document.getElementById("recite-tab-poem");
    if (!stage) return;

    btnVocab.className = state.reciteMode === "vocab" ? "btn btn-primary btn-sm" : "btn btn-ghost btn-sm";
    btnPoem.className = state.reciteMode === "poem" ? "btn btn-primary btn-sm" : "btn btn-ghost btn-sm";
    progEl.textContent = `当前档案「${getActiveProfileObj().name}」已背诵单词 ${state.progress.recitedWords.size} 个 · 已背诵古诗文 ${state.progress.recitedPoems.size} 篇`;

    if (state.reciteMode === "vocab") {
      const list = vocabByStage[state.reciteStage] || [];
      stage.innerHTML =
        `<div class="recite-grid">` +
        list
          .map((w, idx) => {
            const done = state.progress.recitedWords.has(w.word);
            const maskCls = hideMode ? "masked-text" : "";
            return `
              <div class="recite-card ${done ? "done" : ""}">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <div>
                    <span class="recite-word-title">${esc(w.word)}</span>
                    <span class="recite-phonetic">${esc(w.phonetic)}</span>
                  </div>
                  <span class="badge">${esc(w.pos)}</span>
                </div>
                <div>释义：<span class="${maskCls}" data-reveal="1">${esc(w.meaning)}</span></div>
                <div class="muted" style="font-size:13px;">例句：${esc(w.example)}</div>
                <div class="muted">译文：<span class="${maskCls}" data-reveal="1">${esc(w.exampleZh)}</span></div>
                <div class="practice-controls" style="margin-top:auto;">
                  <button class="btn btn-ghost btn-sm" data-speak-word="${idx}">🔊 读单词</button>
                  <button class="btn btn-ghost btn-sm" data-speak-ex="${idx}">🔊 读例句</button>
                  <button class="btn ${done ? "btn-secondary" : "btn-primary"} btn-sm" data-toggle-word="${esc(w.word)}">${done ? "✓ 已背诵" : "打卡背诵"}</button>
                </div>
              </div>
            `;
          })
          .join("") +
        `</div>`;

      stage.querySelectorAll("[data-speak-word]").forEach((b) => {
        b.addEventListener("click", () => speakText(list[Number(b.dataset.speakWord)].word, "en-US", 0.9));
      });
      stage.querySelectorAll("[data-speak-ex]").forEach((b) => {
        b.addEventListener("click", () => speakText(list[Number(b.dataset.speakEx)].example, "en-US", 0.92));
      });
      stage.querySelectorAll("[data-toggle-word]").forEach((b) => {
        b.addEventListener("click", () => {
          const word = b.dataset.toggleWord;
          if (state.progress.recitedWords.has(word)) state.progress.recitedWords.delete(word);
          else state.progress.recitedWords.add(word);
          saveProgress();
          renderReciteView();
        });
      });
    } else {
      let list = poemsByStage[state.reciteStage] || [];
      if (catFilter) list = list.filter((p) => p.category === catFilter);
      stage.innerHTML =
        `<div class="recite-grid">` +
        list
          .map((p, idx) => {
            const done = state.progress.recitedPoems.has(p.id);
            const linesHtml = (p.lines || [])
              .map((ln) => `<div><span class="${hideMode ? "masked-text" : ""}" data-reveal="1">${esc(ln)}</span></div>`)
              .join("");
            return `
              <div class="recite-card ${done ? "done" : ""}">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
                  <strong style="font-size:17px;">${esc(p.title)}</strong>
                  <div>
                    ${p.category ? `<span class="badge badge-blue">${esc(p.category)}</span>` : ""}
                    <span class="badge">[${esc(p.dynasty)}] ${esc(p.author)}</span>
                  </div>
                </div>
                <div class="recite-poem-lines">${linesHtml}</div>
                <div class="muted" style="font-size:13px;"><strong>译文：</strong>${esc(p.translation)}</div>
                <div class="muted" style="font-size:12.5px;"><strong>赏析：</strong>${esc(p.note)}</div>
                <div class="practice-controls" style="margin-top:auto;">
                  <button class="btn btn-ghost btn-sm" data-speak-poem="${idx}">🔊 朗读全诗</button>
                  <button class="btn ${done ? "btn-secondary" : "btn-primary"} btn-sm" data-toggle-poem="${esc(p.id)}">${done ? "✓ 已背诵" : "打卡背诵"}</button>
                </div>
              </div>
            `;
          })
          .join("") +
        `</div>`;

      stage.querySelectorAll("[data-speak-poem]").forEach((b) => {
        b.addEventListener("click", () => {
          const p = list[Number(b.dataset.speakPoem)];
          speakText(`${p.title}，${p.dynasty}，${p.author}。` + p.lines.join(" "), "zh-CN", 0.88);
        });
      });
      stage.querySelectorAll("[data-toggle-poem]").forEach((b) => {
        b.addEventListener("click", () => {
          const pid = b.dataset.togglePoem;
          if (state.progress.recitedPoems.has(pid)) state.progress.recitedPoems.delete(pid);
          else state.progress.recitedPoems.add(pid);
          saveProgress();
          renderReciteView();
        });
      });
    }

    stage.querySelectorAll("[data-reveal]").forEach((el) => {
      el.addEventListener("click", () => el.classList.toggle("revealed"));
    });
  }

  // Notebook & Progress
  function renderNotebook() {
    const prof = getActiveProfileObj();
    const allWrong = Object.values(state.progress.wrong);
    const masteredIds = Array.from(state.progress.mastered);

    // Populate wrong subject filter
    const wfSel = document.getElementById("wrong-filter-subject");
    if (wfSel) {
      const prev = wfSel.value;
      const subjs = Array.from(new Set(allWrong.map((w) => w.subject || "math")));
      wfSel.innerHTML =
        `<option value="">全部学科 (${allWrong.length})</option>` +
        subjs.map((s) => `<option value="${esc(s)}">${esc(SUBJECT_LABELS[s] || s)}</option>`).join("");
      if (subjs.includes(prev)) wfSel.value = prev;
    }

    const filterSubj = wfSel ? wfSel.value : "";
    const wrongEntries = filterSubj ? allWrong.filter((w) => w.subject === filterSubj) : allWrong;

    document.getElementById("wrong-count").textContent = wrongEntries.length;
    document.getElementById("mastered-count").textContent = masteredIds.length;

    document.getElementById("notebook-stats").innerHTML = `
      <div class="stat-box"><div class="stat-val">${esc(prof.name)}</div><div class="stat-lbl">当前档案 (${esc(gradeLabel(prof.grade, "math"))})</div></div>
      <div class="stat-box"><div class="stat-val">${masteredIds.length}</div><div class="stat-lbl">已掌握知识点</div></div>
      <div class="stat-box"><div class="stat-val">${allWrong.length}</div><div class="stat-lbl">待巩固错题</div></div>
      <div class="stat-box"><div class="stat-val">${state.progress.englishCheckedDays.size}</div><div class="stat-lbl">英语打卡天数</div></div>
    `;

    document.getElementById("wrong-list").innerHTML = wrongEntries.length
      ? wrongEntries
          .map(
            (w) => `
          <div class="q-card" style="background:#fff;">
            <div class="q-head">
              <span>${esc(SUBJECT_LABELS[w.subject] || w.subject)} · ${esc(topicMap.get(w.topicId)?.name || w.topicId)} · 错 ${w.count} 次</span>
              <button class="btn btn-ghost btn-sm" data-remove-wrong="${esc(w.id)}">移出错题本</button>
            </div>
            <div class="q-prompt">${esc(w.prompt)}</div>
            ${w.imageData ? `<img src="${esc(w.imageData)}" class="wrong-thumb" alt="错题原图" />` : ""}
            <div class="muted">正确答案：<span class="ans-math" style="font-weight:600;color:#0f172a;">${esc(w.answer)}</span>${w.explanation ? " · " + esc(w.explanation) : ""}</div>
          </div>`
          )
          .join("")
      : `<div class="muted">暂无错题记录。</div>`;
    renderMathIn(document.getElementById("wrong-list"));

    const dhEl = document.getElementById("diag-history-list");
    if (dhEl) {
      const dh = state.progress.diagHistory || [];
      dhEl.innerHTML = dh.length
        ? `<div class="muted" style="font-weight:600;margin-bottom:4px;">最近诊断记录</div>` +
          dh
            .slice(0, 5)
            .map(
              (h) => `
            <div class="std-item">
              <div class="std-id">${esc(h.title)} · ${esc(h.time)}</div>
              <div>共测 ${h.total} 点，定位薄弱点 <strong>${h.weakCount}</strong> 个</div>
            </div>`
            )
            .join("")
        : "";
    }

    document.getElementById("mastered-list").innerHTML = masteredIds.length
      ? masteredIds
          .map((id) => {
            const t = topicMap.get(id);
            return `<div class="rel-card" data-jump="${esc(id)}"><div class="rel-card-head"><span>${esc(t ? t.name : id)}</span><span class="badge badge-green">${esc(id)}</span></div></div>`;
          })
          .join("")
      : `<div class="muted">尚未标记已掌握的知识点。</div>`;
  }

  function startWrongRetry() {
    const stage = document.getElementById("wrong-retry-stage");
    const wfSel = document.getElementById("wrong-filter-subject");
    const filterSubj = wfSel ? wfSel.value : "";
    const allWrong = Object.values(state.progress.wrong);
    const pool = filterSubj ? allWrong.filter((w) => w.subject === filterSubj) : allWrong;

    if (!pool.length) {
      stage.classList.add("hidden");
      alert("当前筛选下没有错题需要重练。");
      return;
    }
    stage.classList.remove("hidden");
    stage.innerHTML =
      `<div class="card-header"><strong>错题重练（答对可点击移出错题本）</strong><button class="btn btn-ghost btn-sm" id="close-wrong-retry">收起重练</button></div>` +
      `<div class="questions-preview">` +
      pool.slice(0, 10).map((w, idx) => renderQuestionCardHTML(w, idx + 1, w.subject)).join("") +
      `</div>`;

    stage.querySelectorAll(".q-card").forEach((card, i) => {
      card._diagQuestion = pool[i];
    });
    renderMathIn(stage);
    bindQuestionCards(stage, (ok, q) => {
      if (ok) {
        delete state.progress.wrong[q.id];
        saveProgress();
        renderNotebook();
      }
    });
    document.getElementById("close-wrong-retry")?.addEventListener("click", () => {
      stage.classList.add("hidden");
    });
  }

  function switchView(name) {
    state.activeView = name;
    document.querySelectorAll(".nav-tab").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.view === name);
    });
    document.querySelectorAll(".view").forEach((v) => {
      v.classList.toggle("active", v.id === `view-${name}`);
    });
  }

  function bindEvents() {
    document.querySelectorAll(".nav-tab").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.view));
    });

    elSubj.addEventListener("change", () => {
      populateGradesAndChapters();
      applyFilters();
    });
    elGrade.addEventListener("change", () => {
      populateChapters();
      applyFilters();
    });
    elType.addEventListener("change", applyFilters);
    elChapter.addEventListener("change", applyFilters);

    elTopicList.addEventListener("click", (e) => {
      const item = e.target.closest(".topic-item");
      if (item) {
        selectTopic(item.dataset.id, true);
        if (window.innerWidth <= 920) {
          document.querySelector(".sidebar")?.classList.add("collapsed-mobile");
        }
      }
    });

    document.getElementById("btn-toggle-sidebar")?.addEventListener("click", () => {
      document.querySelector(".sidebar")?.classList.toggle("collapsed-mobile");
    });

    document.getElementById("btn-add-custom-video")?.addEventListener("click", () => {
      if (!state.selectedTopicId) return;
      const raw = prompt("请粘贴 B 站视频链接或 BV 号（如 BV1xx411c7mD）：");
      if (!raw || !raw.trim()) return;
      let url = raw.trim();
      if (/^BV[0-9A-Za-z]+$/i.test(url)) {
        url = `https://www.bilibili.com/video/${url}`;
      }
      const title = prompt("给这个视频起个备注名称（如：一数必修一精讲）：", "我的收藏讲课视频") || "B站讲课视频";
      if (!state.progress.customVideos) state.progress.customVideos = {};
      if (!state.progress.customVideos[state.selectedTopicId]) state.progress.customVideos[state.selectedTopicId] = [];
      state.progress.customVideos[state.selectedTopicId].push({ title: title.trim(), url });
      saveProgress();
      renderBilibiliVideos(topicMap.get(state.selectedTopicId));
    });

    document.getElementById("detail-custom-videos")?.addEventListener("click", (e) => {
      const delBtn = e.target.closest("[data-del-video]");
      if (!delBtn || !state.selectedTopicId) return;
      const idx = Number(delBtn.dataset.delVideo);
      const arr = state.progress.customVideos?.[state.selectedTopicId];
      if (arr) {
        arr.splice(idx, 1);
        saveProgress();
        renderBilibiliVideos(topicMap.get(state.selectedTopicId));
      }
    });

    // Global click delegation for jumpable cards & graph nodes
    document.body.addEventListener("click", (e) => {
      const jumpEl = e.target.closest("[data-jump]");
      if (jumpEl) {
        selectTopic(jumpEl.dataset.jump, true);
      }
      const rmBtn = e.target.closest("[data-remove-wrong]");
      if (rmBtn) {
        delete state.progress.wrong[rmBtn.dataset.removeWrong];
        saveProgress();
        renderNotebook();
      }
    });

    // Search
    elSearch.addEventListener("input", () => {
      const q = elSearch.value.trim().toLowerCase();
      if (!q) {
        elSearchDrop.classList.add("hidden");
        return;
      }
      const hits = [];
      for (const t of topics) {
        if (
          t.name.toLowerCase().includes(q) ||
          t.id.toLowerCase().includes(q) ||
          (t.chapter && t.chapter.toLowerCase().includes(q)) ||
          (t.description && t.description.toLowerCase().includes(q))
        ) {
          hits.push(t);
          if (hits.length >= 20) break;
        }
      }
      if (!hits.length) {
        elSearchDrop.innerHTML = `<div class="search-item"><span class="muted">未找到匹配的知识点</span></div>`;
      } else {
        elSearchDrop.innerHTML = hits
          .map(
            (t) => `
          <div class="search-item" data-search-id="${esc(t.id)}">
            <div>
              <div class="search-item-title">${esc(t.name)}</div>
              <div class="search-item-meta">${esc(SUBJECT_LABELS[t.subject] || t.subject)} · ${esc(gradeLabel(t.grade, t.subject))} · ${esc(t.chapter || "")}</div>
            </div>
            <span class="badge">${esc(t.id)}</span>
          </div>`
          )
          .join("");
      }
      elSearchDrop.classList.remove("hidden");
    });

    elSearchDrop.addEventListener("click", (e) => {
      const item = e.target.closest("[data-search-id]");
      if (item) {
        elSearchDrop.classList.add("hidden");
        selectTopic(item.dataset.searchId, true);
      }
    });

    document.addEventListener("click", (e) => {
      if (!e.target.closest(".search-wrap")) elSearchDrop.classList.add("hidden");
    });

    // Graph depth
    document.getElementById("graph-up-depth").addEventListener("change", () => {
      if (state.selectedTopicId) renderGraph(state.selectedTopicId);
    });
    document.getElementById("graph-down-depth").addEventListener("change", () => {
      if (state.selectedTopicId) renderGraph(state.selectedTopicId);
    });

    // Topic action buttons
    document.getElementById("btn-start-diagnose").addEventListener("click", () => {
      if (state.selectedTopicId) startDiagnosis(state.selectedTopicId);
    });
    document.getElementById("btn-start-practice").addEventListener("click", () => {
      document.getElementById("prac-scope").value = "topic";
      switchView("practice");
      startPractice();
    });
    document.getElementById("btn-toggle-mastered").addEventListener("click", () => {
      if (!state.selectedTopicId) return;
      if (state.progress.mastered.has(state.selectedTopicId)) {
        state.progress.mastered.delete(state.selectedTopicId);
      } else {
        state.progress.mastered.add(state.selectedTopicId);
      }
      saveProgress();
      applyFilters();
      renderExploreDetail(topicMap.get(state.selectedTopicId));
      renderNotebook();
    });
    document.getElementById("btn-load-topic-q").addEventListener("click", () => {
      if (state.selectedTopicId) loadTopicQuestionsPreview(topicMap.get(state.selectedTopicId));
    });

    document.getElementById("diag-restart-btn").addEventListener("click", () => {
      if (state.selectedTopicId) startDiagnosis(state.selectedTopicId);
    });
    document.getElementById("diag-sem-start-btn").addEventListener("click", startSemesterDiagnosis);
    document.getElementById("prac-start-btn").addEventListener("click", startPractice);

    // Profile Switcher & Management
    document.getElementById("profile-switcher").addEventListener("change", (e) => {
      state.store.activeProfileId = e.target.value;
      syncRuntimeProgress();
      syncStageByProfileGrade();
      populateEnglishDays();
      saveProgress();
      applyFilters();
      if (state.selectedTopicId) renderExploreDetail(topicMap.get(state.selectedTopicId));
      renderEnglishDay();
      renderReciteView();
      renderComposeView();
      renderNotebook();
    });

    document.getElementById("btn-add-profile").addEventListener("click", () => {
      const nameInput = document.getElementById("new-profile-name");
      const gradeSel = document.getElementById("new-profile-grade");
      const name = nameInput.value.trim();
      if (!name) {
        alert("请输入孩子昵称");
        return;
      }
      const id = "p_" + Date.now();
      state.store.profiles.push(createEmptyProfile(id, name, gradeSel.value));
      state.store.activeProfileId = id;
      nameInput.value = "";
      syncRuntimeProgress();
      saveProgress();
      populateProfileSwitcher();
      applyFilters();
      renderEnglishDay();
      renderNotebook();
    });

    document.getElementById("btn-delete-profile").addEventListener("click", () => {
      if (state.store.profiles.length <= 1) {
        alert("至少保留一个孩子档案。");
        return;
      }
      const cur = getActiveProfileObj();
      state.store.profiles = state.store.profiles.filter((p) => p.id !== cur.id);
      state.store.activeProfileId = state.store.profiles[0].id;
      syncRuntimeProgress();
      saveProgress();
      populateProfileSwitcher();
      applyFilters();
      renderEnglishDay();
      renderNotebook();
    });

    document.getElementById("btn-export-progress").addEventListener("click", () => {
      const prof = getActiveProfileObj();
      const blob = new Blob([JSON.stringify(prof, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `taxonomy-profile-${prof.name}.json`;
      a.click();
    });

    document.getElementById("input-import-progress").addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const data = JSON.parse(reader.result);
          const id = "p_" + Date.now();
          const imported = createEmptyProfile(id, data.name || "导入档案", data.grade || "5");
          imported.mastered = data.mastered || [];
          imported.wrong = data.wrong || {};
          imported.diagHistory = data.diagHistory || [];
          imported.englishCheckedDays = data.englishCheckedDays || [];
          state.store.profiles.push(imported);
          state.store.activeProfileId = id;
          syncRuntimeProgress();
          saveProgress();
          populateProfileSwitcher();
          renderEnglishDay();
          renderNotebook();
          alert("档案导入成功！");
        } catch (_) {
          alert("导入失败：JSON 格式无效。");
        }
      };
      reader.readAsText(file);
    });

    // Wrong-note filter & retry
    document.getElementById("wrong-filter-subject").addEventListener("change", renderNotebook);
    document.getElementById("btn-retry-wrong").addEventListener("click", startWrongRetry);

    // English Daily events
    document.getElementById("en-stage-select").addEventListener("change", (e) => {
      state.englishStage = e.target.value;
      populateEnglishDays();
      renderEnglishDay();
    });
    document.getElementById("en-day-select").addEventListener("change", (e) => {
      state.englishDayNum = Number(e.target.value);
      renderEnglishDay();
    });
    document.getElementById("en-prev-btn").addEventListener("click", () => {
      const list = getCurrentEnglishList();
      const idx = list.findIndex((d) => d.day === state.englishDayNum);
      if (idx > 0) {
        state.englishDayNum = list[idx - 1].day;
        renderEnglishDay();
      }
    });
    document.getElementById("en-next-btn").addEventListener("click", () => {
      const list = getCurrentEnglishList();
      const idx = list.findIndex((d) => d.day === state.englishDayNum);
      if (idx >= 0 && idx < list.length - 1) {
        state.englishDayNum = list[idx + 1].day;
        renderEnglishDay();
      }
    });
    document.getElementById("en-checkin-btn").addEventListener("click", () => {
      const checkKey = `${state.englishStage}_${state.englishDayNum}`;
      if (state.progress.englishCheckedDays.has(checkKey)) {
        state.progress.englishCheckedDays.delete(checkKey);
      } else {
        state.progress.englishCheckedDays.add(checkKey);
      }
      saveProgress();
      renderEnglishDay();
      renderNotebook();
    });

    // Recite events
    document.getElementById("recite-tab-vocab").addEventListener("click", () => {
      state.reciteMode = "vocab";
      populateReciteStageOptions();
      renderReciteView();
    });
    document.getElementById("recite-tab-poem").addEventListener("click", () => {
      state.reciteMode = "poem";
      populateReciteStageOptions();
      renderReciteView();
    });
    document.getElementById("recite-stage-select").addEventListener("change", (e) => {
      state.reciteStage = e.target.value;
      renderReciteView();
    });
    document.getElementById("recite-poem-cat")?.addEventListener("change", renderReciteView);
    document.getElementById("recite-hide-mode").addEventListener("change", renderReciteView);

    // Practice custom question import
    document.getElementById("btn-toggle-prac-import")?.addEventListener("click", () => {
      document.getElementById("prac-import-box")?.classList.toggle("hidden");
    });
    document.getElementById("btn-run-prac-import")?.addEventListener("click", runPracticeImport);
    document.getElementById("btn-clear-custom-q")?.addEventListener("click", () => {
      state.progress.customQuestions = [];
      saveProgress();
      updateCustomQCount();
    });

    initPhotoOcr();
  }

  function populateCustomImportControls() {
    const sel = document.getElementById("imp-q-subject");
    if (sel) {
      sel.innerHTML = Object.entries(SUBJECT_LABELS)
        .map(([k, v]) => `<option value="${k}">${esc(v)}</option>`)
        .join("");
      sel.value = "math";
    }
    updateCustomQCount();
  }

  function updateCustomQCount() {
    const el = document.getElementById("custom-q-count");
    if (el) el.textContent = String((state.progress.customQuestions || []).length);
  }

  function runPracticeImport() {
    const raw = document.getElementById("prac-import-text")?.value.trim();
    if (!raw) return;
    const subj = document.getElementById("imp-q-subject")?.value || "math";
    const diff = document.getElementById("imp-q-diff")?.value || "standard";
    const tid = document.getElementById("imp-q-topic")?.value.trim() || state.selectedTopicId || "custom";

    if (!state.progress.customQuestions) state.progress.customQuestions = [];
    let added = 0;

    if (raw.startsWith("[")) {
      try {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) {
          arr.forEach((item, i) => {
            if (item && item.prompt) {
              state.progress.customQuestions.push({
                id: item.id || `custom_${Date.now()}_${i}`,
                topicId: item.topicId || tid,
                subject: item.subject || subj,
                difficulty: item.difficulty || diff,
                type: item.choices ? "choice" : "short",
                prompt: item.prompt,
                choices: item.choices || null,
                answer: item.answer || "",
                explanation: item.explanation || ""
              });
              added++;
            }
          });
        }
      } catch (e) {
        alert("JSON 解析失败：" + e.message);
        return;
      }
    } else {
      raw.split(/\r?\n/).forEach((ln, i) => {
        const txt = ln.trim();
        if (!txt) return;
        const parts = txt.split("|").map((s) => s.trim());
        state.progress.customQuestions.push({
          id: `custom_${Date.now()}_${i}`,
          topicId: tid,
          subject: subj,
          difficulty: diff,
          type: "short",
          prompt: parts[0],
          choices: null,
          answer: parts[1] || "待核对",
          explanation: parts[2] || ""
        });
        added++;
      });
    }

    if (added > 0) {
      saveProgress();
      updateCustomQCount();
      document.getElementById("prac-import-text").value = "";
      document.getElementById("prac-scope").value = "custom";
      alert(`已成功录入 ${added} 道题目到题库！点击「抽取 10 题开始」即可练习。`);
    }
  }

  function initPhotoOcr() {
    const API_CFG_KEY = "cn_taxonomy_api_cfg_v1";
    const panel = document.getElementById("photo-ocr-panel");
    const cfgBox = document.getElementById("api-cfg-box");
    const baseInput = document.getElementById("api-base-url");
    const keyInput = document.getElementById("api-key-input");
    const modelInput = document.getElementById("api-model-input");
    const cfgStatus = document.getElementById("api-cfg-status");
    const aiStatus = document.getElementById("ocr-ai-status");
    const previewImg = document.getElementById("ocr-preview-img");
    let currentImageData = "";

    function loadApiCfg() {
      try {
        const raw = localStorage.getItem(API_CFG_KEY);
        if (raw) return JSON.parse(raw);
      } catch (_) {}
      return { baseUrl: "https://api.deepseek.com", apiKey: "", model: "deepseek-chat" };
    }

    function applyCfgToInputs() {
      const cfg = loadApiCfg();
      baseInput.value = cfg.baseUrl || "https://api.deepseek.com";
      keyInput.value = cfg.apiKey || "";
      modelInput.value = cfg.model || "deepseek-chat";
    }
    applyCfgToInputs();

    document.getElementById("btn-open-photo-ocr")?.addEventListener("click", () => {
      panel.classList.remove("hidden");
      const cfg = loadApiCfg();
      if (!cfg.apiKey) {
        cfgBox.classList.remove("hidden");
        cfgStatus.textContent = "请先填写 DeepSeek API 接入端口与 API Key（保存后即可使用）。";
      } else {
        cfgBox.classList.add("hidden");
      }
    });

    document.getElementById("btn-close-photo-ocr")?.addEventListener("click", () => {
      panel.classList.add("hidden");
    });

    document.getElementById("btn-toggle-api-cfg")?.addEventListener("click", () => {
      cfgBox.classList.toggle("hidden");
    });

    document.getElementById("btn-save-api-cfg")?.addEventListener("click", () => {
      const cfg = {
        baseUrl: baseInput.value.trim() || "https://api.deepseek.com",
        apiKey: keyInput.value.trim(),
        model: modelInput.value.trim() || "deepseek-chat"
      };
      localStorage.setItem(API_CFG_KEY, JSON.stringify(cfg));
      cfgStatus.textContent = cfg.apiKey ? "✓ 接入配置已保存到本地浏览器。" : "已保存地址（尚未填写 API Key）。";
    });

    function handleImageFile(file) {
      if (!file || !file.type.startsWith("image/")) return;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const maxDim = 1024;
          let w = img.width;
          let h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w >= h) { h = Math.round((h * maxDim) / w); w = maxDim; }
            else { w = Math.round((w * maxDim) / h); h = maxDim; }
          }
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          canvas.getContext("2d").drawImage(img, 0, 0, w, h);
          currentImageData = canvas.toDataURL("image/jpeg", 0.8);
          previewImg.src = currentImageData;
          previewImg.classList.remove("hidden");
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    }

    document.getElementById("ocr-file-input")?.addEventListener("change", (e) => {
      if (e.target.files[0]) handleImageFile(e.target.files[0]);
    });

    document.getElementById("ocr-paste-zone")?.addEventListener("paste", (e) => {
      const items = e.clipboardData?.items || [];
      for (const it of items) {
        if (it.type.startsWith("image/")) {
          handleImageFile(it.getAsFile());
          break;
        }
      }
    });

    function matchBestTopicId(text) {
      const q = (text || "").toLowerCase();
      if (!q) return state.selectedTopicId || "";
      let bestId = "";
      let bestScore = 0;
      for (const t of topics) {
        const name = t.name.toLowerCase();
        if (name.length >= 2 && q.includes(name)) {
          if (name.length > bestScore) {
            bestScore = name.length;
            bestId = t.id;
          }
        }
      }
      return bestId || state.selectedTopicId || "";
    }

    document.getElementById("btn-run-ocr-ai")?.addEventListener("click", async () => {
      const cfg = loadApiCfg();
      if (!cfg.apiKey) {
        cfgBox.classList.remove("hidden");
        aiStatus.textContent = "请先在上方填写并保存 API Key。";
        return;
      }
      const typedPrompt = document.getElementById("ocr-prompt-input").value.trim();
      if (!currentImageData && !typedPrompt) {
        aiStatus.textContent = "请先拍照/上传图片，或在下方输入题目文字。";
        return;
      }

      let endpoint = cfg.baseUrl.replace(/\/+$/, "");
      if (!endpoint.endsWith("/chat/completions")) {
        endpoint += endpoint.endsWith("/v1") ? "/chat/completions" : "/v1/chat/completions";
      }

      const sysInstruction =
        "你是中小学学科辅导老师。请识别或解析题目，严格只返回一段 JSON（不要 markdown 代码块），格式为：" +
        '{"prompt":"完整题干","answer":"参考答案","explanation":"简洁清晰的解题思路","keywords":["核心知识点名称"]}';

      const userContent = currentImageData
        ? [
            { type: "text", text: typedPrompt ? `补充文字：${typedPrompt}` : "请识别图片中的题目并给出答案和解题思路。" },
            { type: "image_url", image_url: { url: currentImageData } }
          ]
        : typedPrompt;

      aiStatus.textContent = "正在请求接入 API 识别中...";
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${cfg.apiKey}`
          },
          body: JSON.stringify({
            model: cfg.model || "deepseek-chat",
            messages: [
              { role: "system", content: sysInstruction },
              { role: "user", content: userContent }
            ],
            temperature: 0.2
          })
        });
        const data = await res.json();
        if (!res.ok) {
          const msg = data?.error?.message || JSON.stringify(data);
          aiStatus.textContent = `接口返回错误：${msg}`;
          return;
        }
        const rawText = data?.choices?.[0]?.message?.content || "";
        const jsonMatch = rawText.match(/\{[\s\S]*\}/);
        const parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : { prompt: rawText };
        if (parsed.prompt) document.getElementById("ocr-prompt-input").value = parsed.prompt;
        if (parsed.answer) document.getElementById("ocr-answer-input").value = parsed.answer;
        if (parsed.explanation) document.getElementById("ocr-exp-input").value = parsed.explanation;
        const kwText = Array.isArray(parsed.keywords) ? parsed.keywords.join(" ") : "";
        document.getElementById("ocr-topic-input").value = matchBestTopicId(kwText + " " + (parsed.prompt || ""));
        aiStatus.textContent = "✓ 识别完成，请核对后点击存入错题本。";
      } catch (err) {
        aiStatus.textContent = `请求失败：${err.message || err}`;
      }
    });

    document.getElementById("btn-save-ocr-wrong")?.addEventListener("click", () => {
      const promptTxt = document.getElementById("ocr-prompt-input").value.trim();
      const ansTxt = document.getElementById("ocr-answer-input").value.trim();
      const expTxt = document.getElementById("ocr-exp-input").value.trim();
      const tid = document.getElementById("ocr-topic-input").value.trim() || state.selectedTopicId || "custom";

      if (!promptTxt && !currentImageData) {
        alert("请先上传错题图片或填写题干内容。");
        return;
      }
      const t = topicMap.get(tid);
      const qid = "ocr_" + Date.now();
      state.progress.wrong[qid] = {
        id: qid,
        topicId: tid,
        subject: t ? t.subject : elSubj.value || "math",
        type: "short",
        prompt: promptTxt || "（拍照错题）",
        answer: ansTxt || "待核对",
        explanation: expTxt,
        imageData: currentImageData || "",
        count: 1
      };
      saveProgress();
      renderNotebook();

      currentImageData = "";
      previewImg.src = "";
      previewImg.classList.add("hidden");
      document.getElementById("ocr-prompt-input").value = "";
      document.getElementById("ocr-answer-input").value = "";
      document.getElementById("ocr-exp-input").value = "";
      aiStatus.textContent = "✓ 已存入当前孩子错题本！";
    });
  }

  init();
})();
