import { TYPES } from "../theme";
import { MAIN_CATS, inferMainCategory, cleanMainName } from "../categories";

const ENDPOINT = "https://api.deepseek.com/chat/completions";
// 注意：deepseek-chat 旧名 2026-07-24 后停用，统一用 v4-flash
const MODEL = "deepseek-v4-flash";

const SCHEMA_SPEC = `字段要求：
{
  "name": 菜名（字符串，去掉"的做法""教程"等后缀）,
  "type": 从这些里选一个最贴切的：${TYPES.join("、")},
  "mains": 主要食材数组，只放主料，不要放葱姜蒜盐糖油等调料，1-3 个。每项为 { "name": 食材名, "category": 大类 }，大类从这些里选：肉、菜、主食、水果、其他（蛋/海鲜归"肉"，豆腐/菌菇归"菜"）,
  "timeMinutes": 预估总耗时（整数分钟），判断不出填 null,
  "difficulty": "简单" | "中等" | "困难",
  "note": 一句 8 字以内的特色描述，可留空字符串,
  "ingredients": [{ "item": 食材名, "amount": 数字或 null, "unit": 单位字符串, "isMain": 是否主料 }],
  "steps": [步骤字符串数组，每步一句，去掉序号]
}

规则：
- 数量写不清或"适量/少许"时，amount 填 null，unit 填"适量"或"少许"。
- isMain 与 mains 保持一致。`;

const PARSE_PROMPT = `你是菜谱解析器。把用户给的文本解析成一个 JSON 对象，只输出 JSON，不要任何解释、不要 markdown 代码块。

${SCHEMA_SPEC}
- 忽略文本里的广告、点赞收藏数、评论、无关寒暄。`;

const GENERATE_PROMPT = `你是家常菜谱作者。用户会给你一个菜名，请按最常见、家庭厨房可操作的做法，生成一个完整菜谱 JSON 对象，只输出 JSON，不要任何解释、不要 markdown 代码块。

${SCHEMA_SPEC}
- 用量按 2 人份估算，步骤 4-8 步，写清火候和时间。`;

async function callDeepSeek(systemPrompt, userContent, apiKey, temperature) {
  if (!apiKey) throw new Error("尚未设置 DeepSeek API Key，请到「设置」填写。");

  let res;
  try {
    res = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: MODEL,
        response_format: { type: "json_object" },
        temperature,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userContent },
        ],
      }),
    });
  } catch (e) {
    throw new Error("网络请求失败，检查网络或稍后再试。");
  }

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    if (res.status === 401) throw new Error("API Key 无效，请检查设置里的 key。");
    throw new Error(`DeepSeek 返回错误 ${res.status}：${body.slice(0, 120)}`);
  }

  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content ?? "";
  let parsed;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new Error("解析结果不是合法 JSON，请重试或改用手动编辑。");
  }
  return normalize(parsed);
}

// text: OCR 或粘贴得到的原始文本；apiKey: 用户在设置里填的 key
export function parseRecipeText(text, apiKey) {
  if (!text || !text.trim()) throw new Error("没有可解析的文本。");
  return callDeepSeek(PARSE_PROMPT, text.slice(0, 6000), apiKey, 0.2);
}

// 输入菜名，让模型按常见做法生成完整菜谱（内容来自模型知识，入库前可编辑确认）
export function generateRecipeByName(name, apiKey) {
  if (!name || !name.trim()) throw new Error("先输入菜名。");
  return callDeepSeek(GENERATE_PROMPT, name.trim().slice(0, 40), apiKey, 0.6);
}

// 模型返回合法 JSON 不等于内容合法，做一层兜底校验
// 顺手剥掉模型爱输出的 markdown 记号（**加粗**、`code` 等），app 里是纯文本展示
const stripMd = (s) => s.toString().replace(/\*\*|__|`|^#+\s*/g, "");

export function normalize(p) {
  const out = {
    name: stripMd(p.name || "未命名菜谱").slice(0, 20),
    type: TYPES.includes(p.type) ? p.type : "炒菜",
    timeMinutes: Number.isFinite(p.timeMinutes) ? p.timeMinutes : null,
    difficulty: ["简单", "中等", "困难"].includes(p.difficulty) ? p.difficulty : "简单",
    note: stripMd(p.note || "").slice(0, 12),
    ingredients: [],
    mains: [],
  };

  if (Array.isArray(p.ingredients)) {
    out.ingredients = p.ingredients
      .filter((x) => x && x.item)
      .map((x) => ({
        item: stripMd(x.item).slice(0, 20),
        amount: Number.isFinite(x.amount) ? x.amount : null,
        unit: stripMd(x.unit || "适量").slice(0, 8),
        isMain: !!x.isMain,
      }));
  }

  // mains 兼容字符串或 { name, category }；大类不合法/缺失时按关键词推断
  const seen = new Map();
  (Array.isArray(p.mains) ? p.mains : []).forEach((m) => {
    const name = cleanMainName(typeof m === "string" ? m : m?.name || "");
    if (!name || seen.has(name)) return;
    const category =
      typeof m === "object" && MAIN_CATS.includes(m.category)
        ? m.category
        : inferMainCategory(name);
    seen.set(name, category);
  });
  // 如果模型没给 mains，就从 isMain 的食材里兜底
  if (seen.size === 0) {
    out.ingredients
      .filter((i) => i.isMain)
      .forEach((i) => {
        const name = cleanMainName(i.item);
        if (name) seen.set(name, inferMainCategory(name));
      });
  }
  out.mainDetails = [...seen].slice(0, 3).map(([name, category]) => ({ name, category }));
  out.mains = out.mainDetails.map((m) => m.name);

  out.steps = Array.isArray(p.steps)
    ? p.steps.map((s) => stripMd(s).trim()).filter(Boolean)
    : [];

  return out;
}
