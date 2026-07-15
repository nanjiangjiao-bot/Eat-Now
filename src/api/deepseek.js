import { TYPES } from "../theme";

const ENDPOINT = "https://api.deepseek.com/chat/completions";
// 注意：deepseek-chat 旧名 2026-07-24 后停用，统一用 v4-flash
const MODEL = "deepseek-v4-flash";

const SYSTEM_PROMPT = `你是菜谱解析器。把用户给的文本解析成一个 JSON 对象，只输出 JSON，不要任何解释、不要 markdown 代码块。

字段要求：
{
  "name": 菜名（字符串，去掉"的做法""教程"等后缀）,
  "type": 从这些里选一个最贴切的：${TYPES.join("、")},
  "mains": 主要食材数组，只放主料（肉、菜、蛋、主食等），不要放葱姜蒜盐糖油等调料，1-3 个,
  "timeMinutes": 预估总耗时（整数分钟），判断不出填 null,
  "difficulty": "简单" | "中等" | "困难",
  "note": 一句 8 字以内的特色描述，可留空字符串,
  "ingredients": [{ "item": 食材名, "amount": 数字或 null, "unit": 单位字符串, "isMain": 是否主料 }],
  "steps": [步骤字符串数组，每步一句，去掉序号]
}

规则：
- 数量写不清或"适量/少许"时，amount 填 null，unit 填"适量"或"少许"。
- 忽略文本里的广告、点赞收藏数、评论、无关寒暄。
- isMain 与 mains 保持一致。`;

// text: OCR 或粘贴得到的原始文本；apiKey: 用户在设置里填的 key
export async function parseRecipeText(text, apiKey) {
  if (!apiKey) throw new Error("尚未设置 DeepSeek API Key，请到「设置」填写。");
  if (!text || !text.trim()) throw new Error("没有可解析的文本。");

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
        temperature: 0.2,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: text.slice(0, 6000) },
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

// 模型返回合法 JSON 不等于内容合法，做一层兜底校验
export function normalize(p) {
  const out = {
    name: (p.name || "未命名菜谱").toString().slice(0, 20),
    type: TYPES.includes(p.type) ? p.type : "炒菜",
    timeMinutes: Number.isFinite(p.timeMinutes) ? p.timeMinutes : null,
    difficulty: ["简单", "中等", "困难"].includes(p.difficulty) ? p.difficulty : "简单",
    note: (p.note || "").toString().slice(0, 12),
    ingredients: [],
    mains: [],
  };

  if (Array.isArray(p.ingredients)) {
    out.ingredients = p.ingredients
      .filter((x) => x && x.item)
      .map((x) => ({
        item: x.item.toString().slice(0, 20),
        amount: Number.isFinite(x.amount) ? x.amount : null,
        unit: (x.unit || "适量").toString().slice(0, 8),
        isMain: !!x.isMain,
      }));
  }

  const mainSet = new Set(
    (Array.isArray(p.mains) ? p.mains : []).map((m) => m.toString())
  );
  // 如果模型没给 mains，就从 isMain 的食材里兜底
  if (mainSet.size === 0) {
    out.ingredients.filter((i) => i.isMain).forEach((i) => mainSet.add(i.item));
  }
  out.mains = [...mainSet].slice(0, 3);

  out.steps = Array.isArray(p.steps)
    ? p.steps.map((s) => s.toString().trim()).filter(Boolean)
    : [];

  return out;
}
