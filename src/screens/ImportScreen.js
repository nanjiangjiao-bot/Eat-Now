import React, { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  StyleSheet,
} from "react-native";
import { C, serif, TYPES } from "../theme";
import { Chip } from "../components/UI";
import { parseRecipeText, generateRecipeByName } from "../api/deepseek";
import { getApiKey } from "../api/keystore";
import { insertRecipe } from "../db";

// 阶段：input（粘贴文本） → confirm（编辑草稿） → done
// 注：图片 OCR 暂时移除（旧原生库与当前 Expo SDK 不兼容）。
// DeepSeek 视觉 API 开放后，会直接支持传图，届时无需本地 OCR。
export default function ImportScreen({ navigation }) {
  const [rawText, setRawText] = useState("");
  const [dishName, setDishName] = useState("");
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState(null); // 解析后的可编辑草稿

  // ---- 从当前文本解析 ----
  const fromText = async () => {
    if (!rawText.trim()) {
      Alert.alert("没有内容", "先粘贴菜谱文字");
      return;
    }
    await runTask((key) => parseRecipeText(rawText, key));
  };

  // ---- 输入菜名让 DeepSeek 生成 ----
  const fromName = async () => {
    if (!dishName.trim()) {
      Alert.alert("没有菜名", "先输入想做的菜名");
      return;
    }
    await runTask((key) => generateRecipeByName(dishName, key));
  };

  const runTask = async (task) => {
    const key = await getApiKey();
    if (!key) {
      Alert.alert("未设置 API Key", "请先到「设置」填写 DeepSeek API Key", [
        { text: "去设置", onPress: () => navigation.navigate("Settings") },
        { text: "取消", style: "cancel" },
      ]);
      return;
    }
    try {
      setBusy(true);
      setDraft(await task(key));
    } catch (e) {
      Alert.alert("出错了", e.message);
    } finally {
      setBusy(false);
    }
  };

  // ---- 保存草稿 ----
  const save = () => {
    if (!draft.name.trim()) {
      Alert.alert("缺菜名", "给这道菜起个名字");
      return;
    }
    insertRecipe(draft);
    setDraft(null);
    setRawText("");
    setDishName("");
    Alert.alert("已入库", `「${draft.name}」加入菜谱库`, [
      { text: "去看看", onPress: () => navigation.navigate("菜谱") },
      { text: "再导一道", style: "cancel" },
    ]);
  };

  // ================= 确认/编辑草稿 =================
  if (draft) {
    return (
      <ScrollView contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <Text style={s.title}>确认菜谱</Text>
        <Text style={s.sub}>DeepSeek 解析结果，改好再入库</Text>

        <Text style={s.field}>菜名</Text>
        <TextInput
          style={s.input}
          value={draft.name}
          onChangeText={(v) => setDraft({ ...draft, name: v })}
        />

        <Text style={s.field}>类型</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.chipRow}>
          {TYPES.map((t) => (
            <Chip key={t} active={draft.type === t} onPress={() => setDraft({ ...draft, type: t })}>
              {t}
            </Chip>
          ))}
        </ScrollView>

        <Text style={s.field}>主食材</Text>
        <Text style={s.readonly}>
          {(draft.mainDetails || []).map((m) => `${m.name}（${m.category}）`).join("、") ||
            draft.mains.join("、") ||
            "（无）"}
        </Text>

        <Text style={s.field}>备料（{draft.ingredients.length}）</Text>
        {draft.ingredients.map((ing, i) => (
          <Text key={i} style={s.line}>
            · {ing.item}　{ing.amount == null ? ing.unit : `${ing.amount} ${ing.unit}`}
            {ing.isMain ? "　[主料]" : ""}
          </Text>
        ))}

        <Text style={s.field}>做法（{draft.steps.length} 步）</Text>
        {draft.steps.map((st, i) => (
          <Text key={i} style={s.line}>
            {i + 1}. {st}
          </Text>
        ))}

        <TouchableOpacity style={s.primary} onPress={save}>
          <Text style={s.primaryText}>加入菜谱库</Text>
        </TouchableOpacity>
        <TouchableOpacity style={s.ghost} onPress={() => setDraft(null)}>
          <Text style={s.ghostText}>重新解析</Text>
        </TouchableOpacity>
      </ScrollView>
    );
  }

  // ================= 输入阶段 =================
  return (
    <ScrollView contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
      <Text style={s.title}>导入菜谱</Text>
      <Text style={s.sub}>输入菜名让 DeepSeek 生成，或粘贴菜谱文字整理入库</Text>

      <Text style={s.field}>想做什么菜？</Text>
      <View style={s.nameRow}>
        <TextInput
          style={[s.input, { flex: 1 }]}
          value={dishName}
          onChangeText={setDishName}
          placeholder="如：麻婆豆腐"
          placeholderTextColor={C.faint}
          editable={!busy}
          onSubmitEditing={fromName}
          returnKeyType="search"
        />
        <TouchableOpacity style={[s.nameBtn, busy && { opacity: 0.5 }]} onPress={fromName} disabled={busy}>
          <Text style={s.nameBtnText}>生成菜谱</Text>
        </TouchableOpacity>
      </View>
      <Text style={s.genHint}>做法由 DeepSeek 按常见家常做法生成，入库前记得确认修改。</Text>

      <Text style={s.field}>或者，粘贴现成的菜谱文字</Text>
      <TextInput
        style={s.textarea}
        value={rawText}
        onChangeText={setRawText}
        multiline
        placeholder={"把菜谱文字粘贴到这里…\n（从下厨房、小红书、公众号复制正文即可）"}
        placeholderTextColor={C.faint}
        editable={!busy}
      />

      {busy ? (
        <View style={s.busyBox}>
          <ActivityIndicator color={C.red} />
          <Text style={s.busyText}>DeepSeek 正在处理…</Text>
        </View>
      ) : (
        <TouchableOpacity style={s.primary} onPress={fromText}>
          <Text style={s.primaryText}>解析文本</Text>
        </TouchableOpacity>
      )}

      <Text style={s.footnote}>
        拍照识别功能开发中：等 DeepSeek 视觉 API 开放后，会支持直接拍菜谱照片自动解析。
        现在先用「复制正文 → 粘贴 → 解析」这条路。
      </Text>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: 20, paddingBottom: 48 },
  title: { fontFamily: serif, fontWeight: "900", fontSize: 28, color: C.ink, marginTop: 8 },
  sub: { color: C.muted, fontSize: 13, marginBottom: 20 },
  textarea: {
    height: 200,
    borderWidth: 1.5,
    borderColor: C.line,
    borderRadius: 16,
    backgroundColor: C.card,
    padding: 16,
    fontSize: 14,
    lineHeight: 22,
    color: C.body,
    textAlignVertical: "top",
  },
  primary: {
    backgroundColor: C.red,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: "center",
    marginTop: 14,
  },
  primaryText: { color: C.redCream, fontSize: 16, fontWeight: "600", letterSpacing: 2 },
  ghost: { paddingVertical: 14, alignItems: "center", marginTop: 6 },
  ghostText: { color: C.muted, fontSize: 14 },
  busyBox: { flexDirection: "row", alignItems: "center", justifyContent: "center", paddingVertical: 20, gap: 10 },
  busyText: { color: C.muted, fontSize: 14 },
  footnote: { marginTop: 20, fontSize: 12, color: C.faint, lineHeight: 20 },
  field: { fontSize: 11, letterSpacing: 3, color: C.faint, marginTop: 18, marginBottom: 8 },
  input: {
    borderWidth: 1.5, borderColor: C.line, borderRadius: 12, backgroundColor: C.card,
    paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: C.ink,
  },
  chipRow: { flexGrow: 0 },
  readonly: { fontSize: 15, color: C.body },
  nameRow: { flexDirection: "row", gap: 8 },
  nameBtn: {
    backgroundColor: C.red,
    borderRadius: 12,
    paddingHorizontal: 16,
    justifyContent: "center",
  },
  nameBtnText: { color: C.redCream, fontSize: 14, fontWeight: "600" },
  genHint: { fontSize: 12, color: C.faint, marginTop: 8 },
  line: { fontSize: 14, color: C.body, lineHeight: 24 },
});
