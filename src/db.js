import * as SQLite from "expo-sqlite";
import { SEED_RECIPES } from "./seed";

const db = SQLite.openDatabaseSync("eatnow.db");

function todayStr() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// ---------- 初始化 ----------
export function initDb() {
  db.execSync(`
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
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS recipe_mains (
      recipe_id INTEGER NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
      main TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_mains ON recipe_mains(main);
    CREATE TABLE IF NOT EXISTS daily_log (
      date TEXT PRIMARY KEY,
      recipe_id INTEGER NOT NULL REFERENCES recipes(id),
      eaten INTEGER DEFAULT 0
    );
  `);
  const row = db.getFirstSync("SELECT COUNT(*) AS n FROM recipes");
  if (row.n === 0) SEED_RECIPES.forEach(insertRecipe);
}

// ---------- 写入 ----------
export function insertRecipe(r) {
  const res = db.runSync(
    `INSERT INTO recipes (name, type, time_minutes, difficulty, note, ingredients_json, steps_json)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      r.name,
      r.type,
      r.timeMinutes ?? null,
      r.difficulty ?? "—",
      r.note ?? "",
      JSON.stringify(r.ingredients || []),
      JSON.stringify(r.steps || []),
    ]
  );
  const id = res.lastInsertRowId;
  (r.mains || []).forEach((m) =>
    db.runSync("INSERT INTO recipe_mains (recipe_id, main) VALUES (?, ?)", [id, m])
  );
  return id;
}

export function deleteRecipe(id) {
  db.runSync("DELETE FROM recipe_mains WHERE recipe_id = ?", [id]);
  db.runSync("DELETE FROM daily_log WHERE recipe_id = ?", [id]);
  db.runSync("DELETE FROM recipes WHERE id = ?", [id]);
}

// ---------- 读取 ----------
function hydrate(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    timeMinutes: row.time_minutes,
    difficulty: row.difficulty,
    note: row.note,
    ingredients: JSON.parse(row.ingredients_json),
    steps: JSON.parse(row.steps_json),
    mains: row.mains ? row.mains.split(",") : [],
  };
}

export function getAllRecipes({ type = null, main = null } = {}) {
  const where = [];
  const params = [];
  if (type) {
    where.push("r.type = ?");
    params.push(type);
  }
  if (main) {
    where.push(
      "EXISTS (SELECT 1 FROM recipe_mains x WHERE x.recipe_id = r.id AND x.main = ?)"
    );
    params.push(main);
  }
  const sql = `
    SELECT r.*, (SELECT GROUP_CONCAT(main) FROM recipe_mains m WHERE m.recipe_id = r.id) AS mains
    FROM recipes r
    ${where.length ? "WHERE " + where.join(" AND ") : ""}
    ORDER BY r.created_at DESC, r.id DESC`;
  return db.getAllSync(sql, params).map(hydrate);
}

export function getRecipe(id) {
  const row = db.getFirstSync(
    `SELECT r.*, (SELECT GROUP_CONCAT(main) FROM recipe_mains m WHERE m.recipe_id = r.id) AS mains
     FROM recipes r WHERE r.id = ?`,
    [id]
  );
  return hydrate(row);
}

export function listMains() {
  return db
    .getAllSync("SELECT DISTINCT main FROM recipe_mains ORDER BY main")
    .map((r) => r.main);
}

// ---------- 每日推荐 ----------
// 规则：每天固定一道（当天重复打开不变）；抽取时排除近 7 天推荐过的。
function pickRandom(excludeIds) {
  const ph = excludeIds.map(() => "?").join(",");
  let row = db.getFirstSync(
    `SELECT id FROM recipes ${excludeIds.length ? `WHERE id NOT IN (${ph})` : ""} ORDER BY RANDOM() LIMIT 1`,
    excludeIds
  );
  // 菜谱太少排不开时，放宽为全库随机
  if (!row) row = db.getFirstSync("SELECT id FROM recipes ORDER BY RANDOM() LIMIT 1");
  return row ? row.id : null;
}

function recentIds(days = 7) {
  return db
    .getAllSync("SELECT recipe_id FROM daily_log WHERE date >= date('now', ?)", [
      `-${days} day`,
    ])
    .map((r) => r.recipe_id);
}

export function getTodayPick() {
  const date = todayStr();
  const existing = db.getFirstSync("SELECT recipe_id FROM daily_log WHERE date = ?", [date]);
  if (existing) return getRecipe(existing.recipe_id);
  const id = pickRandom(recentIds());
  if (id == null) return null;
  db.runSync("INSERT INTO daily_log (date, recipe_id) VALUES (?, ?)", [date, id]);
  return getRecipe(id);
}

export function rerollToday() {
  const date = todayStr();
  const cur = db.getFirstSync("SELECT recipe_id FROM daily_log WHERE date = ?", [date]);
  const exclude = [...new Set([...recentIds(), cur?.recipe_id].filter((x) => x != null))];
  const id = pickRandom(exclude);
  if (id == null) return null;
  db.runSync(
    "INSERT INTO daily_log (date, recipe_id) VALUES (?, ?) ON CONFLICT(date) DO UPDATE SET recipe_id = excluded.recipe_id, eaten = 0",
    [date, id]
  );
  return getRecipe(id);
}

export function markEaten() {
  db.runSync("UPDATE daily_log SET eaten = 1 WHERE date = ?", [todayStr()]);
}

// ---------- 备份 ----------
export function exportAllAsJson() {
  return JSON.stringify(
    { exportedAt: new Date().toISOString(), recipes: getAllRecipes() },
    null,
    2
  );
}
