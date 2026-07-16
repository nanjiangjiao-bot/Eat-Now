import React, { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Alert,
  StyleSheet,
} from "react-native";
import { C, serif, TYPES } from "../theme";
import { MAIN_CATS } from "../categories";
import { Chip } from "../components/UI";
import { getRecipe, updateRecipe } from "../db";

const DIFFICULTIES = ["简单", "中等", "困难"];

export default function EditScreen({ route, navigation }) {
  const [d, setD] = useState(() => {
    const r = getRecipe(route.params.id);
    return { ...r, timeText: r.timeMinutes == null ? "" : String(r.timeMinutes) };
  });

  const set = (patch) => setD((cur) => ({ ...cur, ...patch }));

  // ---- 主食材 ----
  const setMainAt = (i, patch) =>
    set({ mainDetails: d.mainDetails.map((m, j) => (j === i ? { ...m, ...patch } : m)) });
  const addMain = () => set({ mainDetails: [...d.mainDetails, { name: "", category: "菜" }] });
  const removeMainAt = (i) => set({ mainDetails: d.mainDetails.filter((_, j) => j !== i) });

  // ---- 备料 ----
  const setIngAt = (i, patch) =>
    set({ ingredients: d.ingredients.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const addIng = () =>
    set({ ingredients: [...d.ingredients, { item: "", amount: null, unit: "适量", isMain: false }] });
  const removeIngAt = (i) => set({ ingredients: d.ingredients.filter((_, j) => j !== i) });

  // ---- 步骤 ----
  const setStepAt = (i, v) => set({ steps: d.steps.map((x, j) => (j === i ? v : x)) });
  const addStep = () => set({ steps: [...d.steps, ""] });
  const removeStepAt = (i) => set({ steps: d.steps.filter((_, j) => j !== i) });

  const save = () => {
    if (!d.name.trim()) {
      Alert.alert("缺菜名", "给这道菜起个名字");
      return;
    }
    const t = parseInt(d.timeText, 10);
    updateRecipe(d.id, {
      ...d,
      name: d.name.trim(),
      timeMinutes: Number.isFinite(t) && t > 0 ? t : null,
      mainDetails: d.mainDetails.filter((m) => m.name.trim()),
      ingredients: d.ingredients.filter((x) => x.item.trim()),
      steps: d.steps.map((x) => x.trim()).filter(Boolean),
    });
    navigation.goBack();
  };

  return (
    <ScrollView contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
      <Text style={s.field}>菜名</Text>
      <TextInput style={s.input} value={d.name} onChangeText={(v) => set({ name: v })} />

      <Text style={s.field}>类型</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.chipRow}>
        {TYPES.map((t) => (
          <Chip key={t} active={d.type === t} onPress={() => set({ type: t })}>
            {t}
          </Chip>
        ))}
      </ScrollView>

      <View style={s.twoCol}>
        <View style={{ flex: 1 }}>
          <Text style={s.field}>耗时（分钟）</Text>
          <TextInput
            style={s.input}
            value={d.timeText}
            onChangeText={(v) => set({ timeText: v.replace(/[^0-9]/g, "") })}
            keyboardType="number-pad"
            placeholder="不确定可留空"
            placeholderTextColor={C.faint}
          />
        </View>
      </View>

      <Text style={s.field}>难度</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.chipRow}>
        {DIFFICULTIES.map((t) => (
          <Chip key={t} active={d.difficulty === t} onPress={() => set({ difficulty: t })}>
            {t}
          </Chip>
        ))}
      </ScrollView>

      <Text style={s.field}>一句话备注</Text>
      <TextInput style={s.input} value={d.note} onChangeText={(v) => set({ note: v })} />

      <Text style={s.field}>主食材（点大类切换）</Text>
      {d.mainDetails.map((m, i) => (
        <View key={i} style={s.mainRow}>
          <TextInput
            style={[s.input, { flex: 1 }]}
            value={m.name}
            onChangeText={(v) => setMainAt(i, { name: v })}
            placeholder="食材名"
            placeholderTextColor={C.faint}
          />
          <TouchableOpacity
            style={s.catBtn}
            onPress={() =>
              setMainAt(i, {
                category: MAIN_CATS[(MAIN_CATS.indexOf(m.category) + 1) % MAIN_CATS.length],
              })
            }
          >
            <Text style={s.catBtnText}>{m.category}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.removeBtn} onPress={() => removeMainAt(i)}>
            <Text style={s.removeText}>✕</Text>
          </TouchableOpacity>
        </View>
      ))}
      <TouchableOpacity onPress={addMain}>
        <Text style={s.addText}>＋ 加主食材</Text>
      </TouchableOpacity>

      <Text style={s.field}>备料</Text>
      {d.ingredients.map((x, i) => (
        <View key={i} style={s.mainRow}>
          <TextInput
            style={[s.input, { flex: 2 }, x.isMain && s.mainInk]}
            value={x.item}
            onChangeText={(v) => setIngAt(i, { item: v })}
            placeholder="食材"
            placeholderTextColor={C.faint}
          />
          <TextInput
            style={[s.input, { flex: 1 }]}
            value={x.amount == null ? "" : String(x.amount)}
            onChangeText={(v) => {
              const n = parseFloat(v);
              setIngAt(i, { amount: Number.isFinite(n) ? n : null });
            }}
            keyboardType="decimal-pad"
            placeholder="量"
            placeholderTextColor={C.faint}
          />
          <TextInput
            style={[s.input, { flex: 1 }]}
            value={x.unit}
            onChangeText={(v) => setIngAt(i, { unit: v })}
            placeholder="单位"
            placeholderTextColor={C.faint}
          />
          <TouchableOpacity style={s.removeBtn} onPress={() => removeIngAt(i)}>
            <Text style={s.removeText}>✕</Text>
          </TouchableOpacity>
        </View>
      ))}
      <TouchableOpacity onPress={addIng}>
        <Text style={s.addText}>＋ 加一行备料</Text>
      </TouchableOpacity>

      <Text style={s.field}>做法步骤</Text>
      {d.steps.map((st, i) => (
        <View key={i} style={s.stepRow}>
          <Text style={s.stepNum}>{i + 1}.</Text>
          <TextInput
            style={[s.input, { flex: 1 }]}
            value={st}
            onChangeText={(v) => setStepAt(i, v)}
            multiline
          />
          <TouchableOpacity style={s.removeBtn} onPress={() => removeStepAt(i)}>
            <Text style={s.removeText}>✕</Text>
          </TouchableOpacity>
        </View>
      ))}
      <TouchableOpacity onPress={addStep}>
        <Text style={s.addText}>＋ 加一步</Text>
      </TouchableOpacity>

      <TouchableOpacity style={s.primary} onPress={save}>
        <Text style={s.primaryText}>保存修改</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: 20, paddingBottom: 60 },
  field: { fontSize: 11, letterSpacing: 3, color: C.faint, marginTop: 18, marginBottom: 8 },
  input: {
    borderWidth: 1.5,
    borderColor: C.line,
    borderRadius: 12,
    backgroundColor: C.card,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    color: C.ink,
  },
  chipRow: { flexGrow: 0 },
  twoCol: { flexDirection: "row", gap: 12 },
  mainRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8 },
  mainInk: { fontWeight: "700" },
  catBtn: {
    backgroundColor: C.chipBg,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  catBtnText: { color: C.body, fontSize: 14 },
  removeBtn: { padding: 6 },
  removeText: { color: C.faint, fontSize: 16 },
  addText: { color: C.red, fontSize: 14, paddingVertical: 8 },
  stepRow: { flexDirection: "row", alignItems: "flex-start", gap: 8, marginBottom: 8 },
  stepNum: { fontFamily: serif, fontWeight: "900", fontSize: 16, color: "#D8CFBB", marginTop: 12 },
  primary: {
    backgroundColor: C.red,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: "center",
    marginTop: 28,
  },
  primaryText: { color: C.redCream, fontSize: 16, fontWeight: "600", letterSpacing: 2 },
});
