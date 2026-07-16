import React, { useState, useCallback, useLayoutEffect } from "react";
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Alert,
  StyleSheet,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { C, serif } from "../theme";
import { Tag } from "../components/UI";
import { getRecipe, updateTips, deleteRecipe, setTodayPick, slotForType } from "../db";

const SLOT_LABEL = { main: "今日推荐", dessert: "今日甜品栏", drink: "今日饮品栏" };

function fmtAmount(ing) {
  if (ing.amount == null) return ing.unit || "适量";
  // 去掉浮点尾巴：0.5 → 0.5，2.0 → 2
  const n = Number.isInteger(ing.amount) ? ing.amount : parseFloat(ing.amount.toFixed(2));
  return `${n} ${ing.unit || ""}`.trim();
}

export default function DetailScreen({ route, navigation }) {
  const [recipe, setRecipe] = useState(null);
  const [checked, setChecked] = useState({});
  const [tips, setTips] = useState([]);
  const [tipDraft, setTipDraft] = useState("");

  // 编辑页返回后重新读库，保证看到的是改完的内容
  useFocusEffect(
    useCallback(() => {
      const r = getRecipe(route.params.id);
      setRecipe(r);
      setTips(r?.tips || []);
    }, [route.params.id])
  );

  const confirmDelete = useCallback(() => {
    Alert.alert("删除这道菜？", "菜谱和它的推荐记录都会删除，不可恢复。", [
      { text: "取消", style: "cancel" },
      {
        text: "删除",
        style: "destructive",
        onPress: () => {
          deleteRecipe(route.params.id);
          navigation.goBack();
        },
      },
    ]);
  }, [route.params.id, navigation]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <View style={{ flexDirection: "row", gap: 18 }}>
          <TouchableOpacity onPress={() => navigation.navigate("Edit", { id: route.params.id })}>
            <Text style={{ color: C.red, fontSize: 15 }}>编辑</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={confirmDelete}>
            <Text style={{ color: C.muted, fontSize: 15 }}>删除</Text>
          </TouchableOpacity>
        </View>
      ),
    });
  }, [navigation, route.params.id, confirmDelete]);

  if (!recipe) return null;

  const toggle = (i) => setChecked((c) => ({ ...c, [i]: !c[i] }));

  const addTip = () => {
    const t = tipDraft.trim();
    if (!t) return;
    const next = [...tips, t];
    setTips(next);
    setTipDraft("");
    updateTips(recipe.id, next);
  };

  const removeTip = (i) => {
    Alert.alert("删除这条贴士？", tips[i], [
      { text: "取消", style: "cancel" },
      {
        text: "删除",
        style: "destructive",
        onPress: () => {
          const next = tips.filter((_, j) => j !== i);
          setTips(next);
          updateTips(recipe.id, next);
        },
      },
    ]);
  };

  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <Text style={s.name}>{recipe.name}</Text>
      <View style={s.tags}>
        <Tag red>{recipe.type}</Tag>
        {(recipe.mains || []).map((m) => (
          <Tag key={m}>{m}</Tag>
        ))}
        {recipe.timeMinutes != null && <Tag>{recipe.timeMinutes} 分钟</Tag>}
        <Tag>{recipe.difficulty}</Tag>
      </View>

      <TouchableOpacity
        style={s.todayBtn}
        onPress={() => {
          const slot = setTodayPick(recipe.id);
          Alert.alert("安排上了", `「${recipe.name}」已排到${SLOT_LABEL[slot]}`, [
            { text: "去今日看看", onPress: () => navigation.navigate("Main", { screen: "今日" }) },
            { text: "留在这里", style: "cancel" },
          ]);
        }}
      >
        <Text style={s.todayBtnText}>
          今天吃这个{slotForType(recipe.type) !== "main" ? ` · 排进${SLOT_LABEL[slotForType(recipe.type)]}` : ""}
        </Text>
      </TouchableOpacity>

      <Text style={s.section}>备料</Text>
      <View style={s.ingBox}>
        {recipe.ingredients.map((ing, i) => {
          const on = checked[i];
          const last = i === recipe.ingredients.length - 1;
          return (
            <TouchableOpacity
              key={i}
              onPress={() => toggle(i)}
              style={[s.ingRow, !last && s.ingBorder]}
              activeOpacity={0.6}
            >
              <View style={[s.box, on && s.boxOn]}>
                {on && <Text style={s.check}>✓</Text>}
              </View>
              <Text style={[s.ingName, on && s.ingDone]}>{ing.item}</Text>
              <Text style={[s.ingAmt, on && s.ingDone]}>{fmtAmount(ing)}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={s.section}>做法</Text>
      {recipe.steps.map((step, i) => (
        <View key={i} style={s.stepRow}>
          <Text style={s.stepNum}>{String(i + 1).padStart(2, "0")}</Text>
          <Text style={s.stepText}>{step}</Text>
        </View>
      ))}

      <Text style={s.section}>我的小贴士</Text>
      {tips.length === 0 && (
        <Text style={s.tipEmpty}>做过之后的心得记在这里，长按可删除。</Text>
      )}
      {tips.map((t, i) => (
        <TouchableOpacity key={i} style={s.tipRow} onLongPress={() => removeTip(i)} activeOpacity={0.7}>
          <Text style={s.tipMark}>✎</Text>
          <Text style={s.tipText}>{t}</Text>
        </TouchableOpacity>
      ))}
      <View style={s.tipInputRow}>
        <TextInput
          style={s.tipInput}
          value={tipDraft}
          onChangeText={setTipDraft}
          placeholder="加一条小贴士…"
          placeholderTextColor={C.faint}
          onSubmitEditing={addTip}
          returnKeyType="done"
        />
        <TouchableOpacity style={s.tipAdd} onPress={addTip}>
          <Text style={s.tipAddText}>添加</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: 20, paddingBottom: 48 },
  name: { fontFamily: serif, fontWeight: "900", fontSize: 32, color: C.ink, marginTop: 4, marginBottom: 10 },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 },
  todayBtn: {
    borderWidth: 1.5,
    borderColor: C.red,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: "center",
    marginBottom: 26,
  },
  todayBtnText: { color: C.red, fontSize: 14, fontWeight: "600", letterSpacing: 1 },
  section: { fontSize: 13, letterSpacing: 3, color: C.red, fontWeight: "700", marginBottom: 12 },
  ingBox: { backgroundColor: "#F5F2EA", borderRadius: 16, paddingHorizontal: 16, marginBottom: 28 },
  ingRow: { flexDirection: "row", alignItems: "center", paddingVertical: 12 },
  ingBorder: { borderBottomWidth: 1, borderColor: "#DDD6C7", borderStyle: "dashed" },
  box: {
    width: 18, height: 18, borderRadius: 6, borderWidth: 1.5, borderColor: "#C9C2B2",
    marginRight: 12, alignItems: "center", justifyContent: "center",
  },
  boxOn: { backgroundColor: C.red, borderColor: C.red },
  check: { color: "#fff", fontSize: 12 },
  ingName: { flex: 1, fontSize: 15, color: C.body },
  ingAmt: { fontSize: 14, color: C.muted },
  ingDone: { color: C.faint, textDecorationLine: "line-through" },
  stepRow: { flexDirection: "row", marginBottom: 18 },
  stepNum: { fontFamily: serif, fontWeight: "900", fontSize: 22, color: "#D8CFBB", width: 34 },
  stepText: { flex: 1, fontSize: 15, lineHeight: 26, color: C.body },
  tipEmpty: { fontSize: 13, color: C.faint, marginBottom: 12 },
  tipRow: {
    flexDirection: "row",
    backgroundColor: C.redCream,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 8,
  },
  tipMark: { color: C.red, marginRight: 8, fontSize: 14 },
  tipText: { flex: 1, fontSize: 14, lineHeight: 22, color: C.body },
  tipInputRow: { flexDirection: "row", gap: 8, marginTop: 6 },
  tipInput: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: C.line,
    borderRadius: 12,
    backgroundColor: C.card,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    color: C.ink,
  },
  tipAdd: {
    backgroundColor: C.red,
    borderRadius: 12,
    paddingHorizontal: 18,
    justifyContent: "center",
  },
  tipAddText: { color: C.redCream, fontSize: 14, fontWeight: "600" },
});
