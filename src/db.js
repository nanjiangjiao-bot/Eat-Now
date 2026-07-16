import * as SQLite from "expo-sqlite";
import { SEED_RECIPES } from "./seed";
import { MAIN_CATS, inferMainCategory, cleanMainName } from "./categories";
import { TYPES } from "./theme";
import PRESET from "../assets/preset-recipes.json";

let db;
function getDb() {
  if (!db) db = SQLite.openDatabaseSync("eatnow.db");
  return db;
}

function todayStr() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// ---------- 初始化 ----------
export function initDb() {
  getDb().execSync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS recipes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      time_minutes INTEGER,
      difficulty TEXT,
      note TEXT,
      ingredients_json TEXT NOT NULL,
      steps_json TEXT NOT NULL,
      tips_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS recipe_mains (
      recipe_id INTEGER NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
      main TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT '其他'
    );
    CREATE INDEX IF NOT EXISTS idx_mains ON recipe_mains(main);
    CREATE TABLE IF NOT EXISTS daily_log (
      date TEXT NOT NULL,
      slot TEXT NOT NULL DEFAULT 'main',
      recipe_id INTEGER NOT NULL REFERENCES recipes(id),
      eaten INTEGER DEFAULT 0,
      PRIMARY KEY (date, slot)
    );
  `);
  migrate();
  const row = getDb().getFirstSync("SELECT COUNT(*) AS n FROM recipes");
  if (row.n === 0) SEED_RECIPES.forEach(insertRecipe);
  // 打包进 app 的预置菜谱（assets/preset-recipes.json），同名跳过所以每次启动跑也无妨
  if (Array.isArray(PRESET?.recipes)) mergeRecipes(PRESET.recipes);
}

// 旧库升级：recipe_mains 补 category 列，并按关键词回填大类。
function migrate() {
  const rcols = getDb().getAllSync("PRAGMA table_info(recipes)").map((c) => c.name);
  if (!rcols.includes("tips_json")) {
    getDb().execSync("ALTER TABLE recipes ADD COLUMN tips_json TEXT NOT NULL DEFAULT '[]'");
  }
  const cols = getDb().getAllSync("PRAGMA table_info(recipe_mains)").map((c) => c.name);
  if (!cols.includes("category")) {
    getDb().execSync("ALTER TABLE recipe_mains ADD COLUMN category TEXT NOT NULL DEFAULT '其他'");
    getDb()
      .getAllSync("SELECT DISTINCT main FROM recipe_mains")
      .forEach(({ main }) =>
        getDb().runSync("UPDATE recipe_mains SET category = ? WHERE main = ?", [
          inferMainCategory(main),
          main,
        ])
      );
  }

  // daily_log 从单栏升级为多栏（main 正餐 / dessert 甜品 / drink 饮品），旧记录归 main
  const dcols = getDb().getAllSync("PRAGMA table_info(daily_log)").map((c) => c.name);
  if (!dcols.includes("slot")) {
    getDb().execSync(`
      ALTER TABLE daily_log RENAME TO daily_log_old;
      CREATE TABLE daily_log (
        date TEXT NOT NULL,
        slot TEXT NOT NULL DEFAULT 'main',
        recipe_id INTEGER NOT NULL REFERENCES recipes(id),
        eaten INTEGER DEFAULT 0,
        PRIMARY KEY (date, slot)
      );
      INSERT INTO daily_log (date, slot, recipe_id, eaten)
        SELECT date, 'main', recipe_id, eaten FROM daily_log_old;
      DROP TABLE daily_log_old;
    `);
  }

  // v2：清洗历史数据——步骤/备料里的 markdown 加粗符号，食材名标准化
  //（数量词、修饰词、"五花肉薄片"→"五花肉"式归一）。清洗幂等，重跑无害。
  const uv = getDb().getFirstSync("PRAGMA user_version").user_version;
  if (uv < 2) {
    getDb().execSync(
      `UPDATE recipes SET
         steps_json = REPLACE(REPLACE(steps_json, '**', ''), '__', ''),
         ingredients_json = REPLACE(REPLACE(ingredients_json, '**', ''), '__', ''),
         note = REPLACE(note, '**', '')`
    );
    getDb()
      .getAllSync("SELECT DISTINCT main FROM recipe_mains")
      .forEach(({ main }) => {
        const cleaned = cleanMainName(main);
        if (cleaned === main) return;
        if (!cleaned) {
          getDb().runSync("DELETE FROM recipe_mains WHERE main = ?", [main]);
          return;
        }
        const category = inferMainCategory(cleaned);
        getDb().runSync(
          "UPDATE recipe_mains SET main = ?, category = CASE WHEN ? = '其他' THEN category ELSE ? END WHERE main = ?",
          [cleaned, category, category, main]
        );
      });
    // 清洗后可能产生同一菜谱下的重复食材，去重
    getDb().execSync(
      "DELETE FROM recipe_mains WHERE rowid NOT IN (SELECT MIN(rowid) FROM recipe_mains GROUP BY recipe_id, main)"
    );
    getDb().execSync("PRAGMA user_version = 2");
  }
}

// ---------- 写入 ----------
export function insertRecipe(r) {
  const res = getDb().runSync(
    `INSERT INTO recipes (name, type, time_minutes, difficulty, note, ingredients_json, steps_json, tips_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      r.name,
      r.type,
      r.timeMinutes ?? null,
      r.difficulty ?? "—",
      r.note ?? "",
      JSON.stringify(r.ingredients || []),
      JSON.stringify(r.steps || []),
      JSON.stringify(r.tips || []),
    ]
  );
  const id = res.lastInsertRowId;
  insertMains(id, r);
  return id;
}

// mains 兼容两种形态：字符串 或 { name, category }；缺大类时按关键词推断。
// 有 mainDetails（如 JSON 导入/导出回灌）时优先用它，保留大类信息。
function insertMains(id, r) {
  const mains = Array.isArray(r.mainDetails) && r.mainDetails.length ? r.mainDetails : r.mains || [];
  mains.forEach((m) => {
    const name = cleanMainName(typeof m === "string" ? m : m.name);
    if (!name) return;
    const category =
      typeof m === "object" && MAIN_CATS.includes(m.category)
        ? m.category
        : inferMainCategory(name);
    getDb().runSync(
      "INSERT INTO recipe_mains (recipe_id, main, category) VALUES (?, ?, ?)",
      [id, name, category]
    );
  });
}

export function updateRecipe(id, r) {
  getDb().runSync(
    `UPDATE recipes SET name = ?, type = ?, time_minutes = ?, difficulty = ?, note = ?,
       ingredients_json = ?, steps_json = ? WHERE id = ?`,
    [
      r.name,
      r.type,
      r.timeMinutes ?? null,
      r.difficulty ?? "—",
      r.note ?? "",
      JSON.stringify(r.ingredients || []),
      JSON.stringify(r.steps || []),
      id,
    ]
  );
  getDb().runSync("DELETE FROM recipe_mains WHERE recipe_id = ?", [id]);
  insertMains(id, r);
}

export function updateTips(id, tips) {
  getDb().runSync("UPDATE recipes SET tips_json = ? WHERE id = ?", [
    JSON.stringify(tips || []),
    id,
  ]);
}

export function deleteRecipe(id) {
  getDb().runSync("DELETE FROM recipe_mains WHERE recipe_id = ?", [id]);
  getDb().runSync("DELETE FROM daily_log WHERE recipe_id = ?", [id]);
  getDb().runSync("DELETE FROM recipes WHERE id = ?", [id]);
}

// ---------- 读取 ----------
function hydrate(row) {
  if (!row) return null;
  // mains 列格式："名字~大类|名字~大类"（见下方 MAINS_SUBQUERY）
  const mainDetails = row.mains
    ? row.mains.split("|").map((s) => {
        const [name, category = "其他"] = s.split("~");
        return { name, category };
      })
    : [];
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    timeMinutes: row.time_minutes,
    difficulty: row.difficulty,
    note: row.note,
    ingredients: JSON.parse(row.ingredients_json),
    steps: JSON.parse(row.steps_json),
    tips: JSON.parse(row.tips_json || "[]"),
    mains: mainDetails.map((m) => m.name),
    mainDetails,
  };
}

const MAINS_SUBQUERY = `(SELECT GROUP_CONCAT(main || '~' || category, '|')
  FROM recipe_mains m WHERE m.recipe_id = r.id) AS mains`;

export function getAllRecipes({
  type = null,
  main = null,
  mainCat = null,
  minTime = null,
  maxTime = null,
} = {}) {
  const where = [];
  const params = [];
  if (type) {
    where.push("r.type = ?");
    params.push(type);
  }
  // 时长筛选：time_minutes 为 null 的菜谱不参与（时长未知）
  if (minTime != null) {
    where.push("r.time_minutes > ?");
    params.push(minTime);
  }
  if (maxTime != null) {
    where.push("r.time_minutes <= ?");
    params.push(maxTime);
  }
  if (main) {
    where.push(
      "EXISTS (SELECT 1 FROM recipe_mains x WHERE x.recipe_id = r.id AND x.main = ?)"
    );
    params.push(main);
  }
  if (mainCat) {
    where.push(
      "EXISTS (SELECT 1 FROM recipe_mains x WHERE x.recipe_id = r.id AND x.category = ?)"
    );
    params.push(mainCat);
  }
  const sql = `
    SELECT r.*, ${MAINS_SUBQUERY}
    FROM recipes r
    ${where.length ? "WHERE " + where.join(" AND ") : ""}
    ORDER BY r.created_at DESC, r.id DESC`;
  return getDb().getAllSync(sql, params).map(hydrate);
}

export function getRecipe(id) {
  const row = getDb().getFirstSync(
    `SELECT r.*, ${MAINS_SUBQUERY}
     FROM recipes r WHERE r.id = ?`,
    [id]
  );
  return hydrate(row);
}

// category 传 null 列全部；传大类名只列该大类下的食材
export function listMains(category = null) {
  const rows = category
    ? getDb().getAllSync(
        "SELECT DISTINCT main FROM recipe_mains WHERE category = ? ORDER BY main",
        [category]
      )
    : getDb().getAllSync("SELECT DISTINCT main FROM recipe_mains ORDER BY main");
  return rows.map((r) => r.main);
}

// 库里实际出现过的大类（保持 MAIN_CATS 的固定顺序）
export function listMainCats() {
  const present = new Set(
    getDb().getAllSync("SELECT DISTINCT category FROM recipe_mains").map((r) => r.category)
  );
  return MAIN_CATS.filter((c) => present.has(c));
}

// ---------- 每日推荐 ----------
// 三个栏位，每栏每天固定一道（当天重复打开不变）：
//   main    正餐撕历卡（不含甜点/饮品/酱料；汤粥算正餐也参与）
//   dessert 甜品栏（甜点）
//   drink   饮品栏（饮品 + 汤粥）
// 正餐抽取时排除近 7 天推过的；甜品/饮品池子小，只避开当前这道。
const SLOT_WHERE = {
  main: "type NOT IN ('甜点','饮品','酱料')",
  dessert: "type = '甜点'",
  drink: "type IN ('饮品','汤粥')",
};

// 「今天吃这个」按菜谱类型决定进哪一栏
export function slotForType(type) {
  if (type === "甜点") return "dessert";
  if (type === "饮品" || type === "汤粥") return "drink";
  return "main";
}

function pickRandom(slot, excludeIds) {
  const ph = excludeIds.map(() => "?").join(",");
  let row = getDb().getFirstSync(
    `SELECT id FROM recipes WHERE ${SLOT_WHERE[slot]} ${excludeIds.length ? `AND id NOT IN (${ph})` : ""} ORDER BY RANDOM() LIMIT 1`,
    excludeIds
  );
  // 池子太小排不开时，放宽为本栏全池随机
  if (!row)
    row = getDb().getFirstSync(
      `SELECT id FROM recipes WHERE ${SLOT_WHERE[slot]} ORDER BY RANDOM() LIMIT 1`
    );
  // 正餐栏在库里只有甜品饮品时兜底全库
  if (!row && slot === "main")
    row = getDb().getFirstSync("SELECT id FROM recipes ORDER BY RANDOM() LIMIT 1");
  return row ? row.id : null;
}

function recentIds(days = 7) {
  return getDb()
    .getAllSync(
      "SELECT recipe_id FROM daily_log WHERE slot = 'main' AND date >= date('now', ?)",
      [`-${days} day`]
    )
    .map((r) => r.recipe_id);
}

export function getSlotPick(slot) {
  const date = todayStr();
  const existing = getDb().getFirstSync(
    "SELECT recipe_id FROM daily_log WHERE date = ? AND slot = ?",
    [date, slot]
  );
  if (existing) return getRecipe(existing.recipe_id);
  const id = pickRandom(slot, slot === "main" ? recentIds() : []);
  if (id == null) return null;
  getDb().runSync("INSERT INTO daily_log (date, slot, recipe_id) VALUES (?, ?, ?)", [
    date,
    slot,
    id,
  ]);
  return getRecipe(id);
}

export function rerollSlot(slot) {
  const date = todayStr();
  const cur = getDb().getFirstSync(
    "SELECT recipe_id FROM daily_log WHERE date = ? AND slot = ?",
    [date, slot]
  );
  const exclude = [
    ...new Set(
      [...(slot === "main" ? recentIds() : []), cur?.recipe_id].filter((x) => x != null)
    ),
  ];
  const id = pickRandom(slot, exclude);
  if (id == null) return null;
  getDb().runSync(
    "INSERT INTO daily_log (date, slot, recipe_id) VALUES (?, ?, ?) ON CONFLICT(date, slot) DO UPDATE SET recipe_id = excluded.recipe_id, eaten = 0",
    [date, slot, id]
  );
  return getRecipe(id);
}

export const getTodayPick = () => getSlotPick("main");
export const rerollToday = () => rerollSlot("main");

// 详情页「今天吃这个」：把指定菜谱钉到它所属的栏位，返回栏位名
export function setTodayPick(recipeId) {
  const r = getRecipe(recipeId);
  if (!r) return null;
  const slot = slotForType(r.type);
  getDb().runSync(
    "INSERT INTO daily_log (date, slot, recipe_id, eaten) VALUES (?, ?, ?, 0) ON CONFLICT(date, slot) DO UPDATE SET recipe_id = excluded.recipe_id, eaten = 0",
    [todayStr(), slot, recipeId]
  );
  return slot;
}

export function markEaten() {
  getDb().runSync("UPDATE daily_log SET eaten = 1 WHERE date = ? AND slot = 'main'", [
    todayStr(),
  ]);
}

// ---------- 备份 ----------
// 支持两种输入：本 app 导出的 { recipes: [...] }，或直接一个菜谱数组。
// 同名菜谱跳过，返回 { added, skipped }。
export function importFromJson(jsonString) {
  let data;
  try {
    data = JSON.parse(jsonString);
  } catch {
    throw new Error("不是合法的 JSON 文件。");
  }
  const list = Array.isArray(data) ? data : data?.recipes;
  if (!Array.isArray(list)) throw new Error("JSON 里找不到菜谱数组（recipes）。");
  return mergeRecipes(list);
}

function mergeRecipes(list) {
  const existing = new Set(
    getDb().getAllSync("SELECT name FROM recipes").map((r) => r.name)
  );
  let added = 0;
  let skipped = 0;
  // 预置菜谱有几百条，逐条自动提交太慢，包成一个事务
  getDb().execSync("BEGIN");
  try {
    doMerge();
    getDb().execSync("COMMIT");
  } catch (e) {
    getDb().execSync("ROLLBACK");
    throw e;
  }
  return { added, skipped };

  function doMerge() {
    for (const r of list) {
    if (!r || typeof r.name !== "string" || !r.name.trim()) {
      skipped++;
      continue;
    }
    if (existing.has(r.name)) {
      skipped++;
      continue;
    }
    insertRecipe({
      name: r.name.trim().slice(0, 20),
      type: TYPES.includes(r.type) ? r.type : "炒菜",
      timeMinutes: Number.isFinite(r.timeMinutes) ? r.timeMinutes : null,
      difficulty: r.difficulty,
      note: r.note,
      ingredients: Array.isArray(r.ingredients) ? r.ingredients : [],
      steps: Array.isArray(r.steps) ? r.steps : [],
      tips: Array.isArray(r.tips) ? r.tips : [],
      mains: Array.isArray(r.mains) ? r.mains : [],
      mainDetails: Array.isArray(r.mainDetails) ? r.mainDetails : [],
    });
      existing.add(r.name);
      added++;
    }
  }
}

export function exportAllAsJson() {
  return JSON.stringify(
    { exportedAt: new Date().toISOString(), recipes: getAllRecipes() },
    null,
    2
  );
}
