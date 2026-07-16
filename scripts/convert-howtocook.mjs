// HowToCook markdown → eatnow preset-recipes.json 转换脚本
// 用法：先 git clone --depth 1 https://github.com/Anduin2017/HowToCook <某目录>
//      再 node scripts/convert-howtocook.mjs <某目录>
// 产物写入 assets/preset-recipes.json（整体覆盖）。
import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";

const PROJECT = join(dirname(fileURLToPath(import.meta.url)), "..");
if (!process.argv[2]) {
  console.error("用法：node scripts/convert-howtocook.mjs <HowToCook 仓库路径>");
  process.exit(1);
}
const REPO = join(process.argv[2], "dishes");
const { inferMainCategory, cleanMainName } = await import(
  pathToFileURL(join(PROJECT, "src/categories.js"))
);

// 目录 → 默认菜式类型（菜名关键词可覆盖）
const DIR_TYPE = {
  aquatic: "炒菜",
  breakfast: "主食",
  condiment: "酱料",
  dessert: "甜点",
  drink: "饮品",
  meat_dish: "炒菜",
  soup: "汤粥",
  staple: "主食",
  "semi-finished": "主食",
  vegetable_dish: "炒菜",
};

function typeFromName(name, fallback) {
  if (["甜点", "饮品", "酱料"].includes(fallback)) return fallback;
  if (/汤|粥|羹/.test(name)) return "汤粥";
  if (/凉拌|凉菜|口水|拍黄瓜|沙拉/.test(name)) return "凉拌";
  if (/蒸(?!蛋糕)/.test(name)) return "蒸菜";
  if (/炖|焖|卤|红烧|煲|啤酒鸭|东坡/.test(name)) return "炖菜";
  return fallback;
}

const SEASONING =
  /油$|油\b|^油|食用油|橄榄油|香油|盐|白糖|冰糖|红糖|糖$|酱油|生抽|老抽|豆瓣|酱$|醋|料酒|黄酒|白酒|啤酒$|淀粉|面粉水|味精|鸡精|鸡粉|胡椒|花椒|八角|桂皮|香叶|干辣椒|辣椒粉|辣椒面|小米辣|小米椒|线椒|杭椒|青花椒|麻椒|香菜|小葱|大葱|葱花|葱段|^葱|^姜|姜片|姜末|生姜|^蒜|蒜末|蒜片|大蒜|芝麻|孜然|五香粉|十三香|咖喱粉|泡打粉|酵母|苏打|清水|开水|温水|凉水|热水|^水$|冰块|柠檬汁|蜂蜜|炼乳|芥末|腐乳|虾皮|紫苏|迷迭香|罗勒|香茅|月桂/;

function fmtSection(md, title) {
  const m = md.match(new RegExp(`##\\s*${title}[^\\n]*\\n([\\s\\S]*?)(?=\\n##\\s|$)`));
  return m ? m[1] : "";
}

// 中文量词集合（用量单位只认这些 + 拉丁字母单位）
const CN_UNITS = "克千斤两毫升升个只根条颗粒把片块朵瓣棵盒袋瓶罐勺匙杯碗滴段节头尾张枚串包";
const CN_NUMS = "一二两三四五六七八九十半几";

function parseIngredient(line) {
  // 预处理：去括号/方括号注释、"= / * 份数 / 每人份 / 用量为"这类公式和说明写法
  const t = line
    .replace(/[（(][^）)]*[）)]/g, "")
    .replace(/\[[^\]]*\]|【[^】]*】/g, "")
    .replace(/[=＝：:]/g, " ")
    .replace(/[*×]\s*份数|份数\s*[*×]?|\/\s*(人|份|per|pe)\.?|\/人/gi, " ")
    .replace(/的?用量为?|大约|大概|左右|^约\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!t) return null;

  // 名字 = 第一个不是纯量词/说明词的中文段（自动跳过 emoji、"100°C"这类前缀）
  const measureRun = new RegExp(`^[${CN_NUMS}${CN_UNITS}适量少许到至或每约]+$`);
  const item = (t.match(/[一-鿿]+/g) || []).find((r) => !measureRun.test(r));
  if (!item) return null;
  // 混进原料列表的说明句（"一般一个人可以食用""如果觉得酱料较为清淡"），整行丢弃
  if (/如果|一般|根据|建议|可以食用|时间|体积|大小|足够|基于|当所有|淹过|没过|口味|决策/.test(item))
    return null;

  // 数量 + 单位：数字后紧跟的单位记号；支持"15g 到 30g"取下限
  const num = t.match(
    new RegExp(`([\\d]+(?:\\.\\d+)?)(?:\\s*(?:到|至|[-~～–])\\s*[\\d.]+)?\\s*([a-zA-Z]+|[${CN_UNITS}]+)?`)
  );
  if (num) {
    let unit = (num[2] || "").slice(0, 6);
    // 单位没紧跟在数字后（如"280 牛奶 ml"），全句里补找一个常见单位
    if (!unit) unit = (t.match(/\b(kg|g|ml|l)\b/i) || [])[1] || "";
    return { item: item.slice(0, 20), amount: parseFloat(num[1]), unit };
  }
  // 没有数字：找"半只""一条"这类中文数量，找不到就是"适量"
  const cn = t.match(new RegExp(`[${CN_NUMS}]+\\s*[${CN_UNITS}]`));
  return { item: item.slice(0, 20), amount: null, unit: cn ? cn[0].replace(/\s/g, "") : "适量" };
}

function parseRecipe(md, dir, fileBase) {
  const title = md.match(/^#\s*(.+?)\s*$/m)?.[1] || fileBase;
  const name = title.replace(/的做法.*$/, "").trim();
  if (!name) return null;

  const stars = (md.match(/预估烹饪难度[：:]\s*(★+)/)?.[1] || "").length;
  const difficulty = stars >= 4 ? "困难" : stars === 3 ? "中等" : "简单";

  let timeMinutes = null;
  const tm = md.match(/(?:耗时|总共|全程|大约|约需)约?\s*([\d.]+)\s*(小时|分钟)/);
  if (tm) timeMinutes = Math.round(parseFloat(tm[1]) * (tm[2] === "小时" ? 60 : 1)) || null;

  // 计算小节有精确用量优先；否则退回「必备原料和工具」只有名字的列表
  const calcLines = [...fmtSection(md, "计算").matchAll(/^[-*+]\s*(.+)$/gm)].map((m) => m[1]);
  const rawLines = calcLines.length
    ? calcLines
    : [...fmtSection(md, "必备原料和工具").matchAll(/^[-*+]\s*(.+)$/gm)].map((m) => m[1]);

  const seen = new Set();
  const ingredients = [];
  for (const l of rawLines) {
    const ing = parseIngredient(l);
    // 超长名字（"比拳头大一点的洋葱一个"）尝试用词表收敛成标准名
    if (ing && ing.item.length > 8) {
      const c = cleanMainName(ing.item);
      if (c && c.length < ing.item.length) ing.item = c;
    }
    if (!ing || seen.has(ing.item)) continue;
    seen.add(ing.item);
    ingredients.push({ ...ing, isMain: false });
  }

  // 主食材：非调料且能归进大类的前 3 个（末字兜底推断已内置在 inferMainCategory）
  const mainDetails = [];
  const mainSeen = new Set();
  for (const ing of ingredients) {
    if (mainDetails.length >= 3) break;
    if (SEASONING.test(ing.item)) continue;
    const name = cleanMainName(ing.item);
    if (!name || mainSeen.has(name)) continue;
    const category = inferMainCategory(name);
    if (category === "其他") continue;
    ing.isMain = true;
    mainSeen.add(name);
    mainDetails.push({ name, category });
  }

  const steps = [...fmtSection(md, "操作").matchAll(/^(?:\d+[.、)]|[-*+])\s*(.+)$/gm)]
    .map((m) => m[1].replace(/\*\*|__|`/g, "").trim())
    .filter((s) => s && !/Issue|Pull request/i.test(s));

  // 允许备料为空（速冻水饺这类半成品的"计算"小节全是说明句），有步骤就保留
  if (!steps.length) return null;

  return {
    name: name.slice(0, 20),
    type: typeFromName(name, DIR_TYPE[dir] || "炒菜"),
    mainDetails,
    mains: mainDetails.map((m) => m.name),
    timeMinutes,
    difficulty,
    note: "",
    ingredients,
    steps,
  };
}

const recipes = [];
const skipped = [];
for (const dir of Object.keys(DIR_TYPE)) {
  const base = join(REPO, dir);
  for (const entry of readdirSync(base)) {
    const p = join(base, entry);
    const files = statSync(p).isDirectory()
      ? readdirSync(p).filter((f) => f.endsWith(".md")).map((f) => join(p, f))
      : entry.endsWith(".md")
        ? [p]
        : [];
    for (const f of files) {
      const r = parseRecipe(readFileSync(f, "utf8"), dir, entry.replace(/\.md$/, ""));
      if (r) recipes.push(r);
      else skipped.push(f);
    }
  }
}

const out = {
  _readme:
    "构建时预置的菜谱，来自 HowToCook（github.com/Anduin2017/HowToCook，Unlicense 公有领域）。启动时自动入库，同名跳过。可整体替换为自己的备份 JSON。",
  recipes,
};
writeFileSync(join(PROJECT, "assets/preset-recipes.json"), JSON.stringify(out, null, 1), "utf8");

console.log(`converted: ${recipes.length}, skipped: ${skipped.length}`);
skipped.slice(0, 15).forEach((f) => console.log("  skip:", f));
const byType = {};
recipes.forEach((r) => (byType[r.type] = (byType[r.type] || 0) + 1));
console.log(byType);
console.log("no mains:", recipes.filter((r) => !r.mains.length).length);
console.log("no time:", recipes.filter((r) => r.timeMinutes == null).length);
