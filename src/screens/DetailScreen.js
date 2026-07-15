import React, { useState, useMemo } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from "react-native";
import { C, serif } from "../theme";
import { Tag } from "../components/UI";
import { getRecipe } from "../db";

function fmtAmount(ing) {
  if (ing.amount == null) return ing.unit || "适量";
  // 去掉浮点尾巴：0.5 → 0.5，2.0 → 2
  const n = Number.isInteger(ing.amount) ? ing.amount : parseFloat(ing.amount.toFixed(2));
  return `${n} ${ing.unit || ""}`.trim();
}

export default function DetailScreen({ route }) {
  const recipe = useMemo(() => getRecipe(route.params.id), [route.params.id]);
  const [checked, setChecked] = useState({});

  if (!recipe) return null;

  const toggle = (i) => setChecked((c) => ({ ...c, [i]: !c[i] }));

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
    </ScrollView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: 20, paddingBottom: 48 },
  name: { fontFamily: serif, fontWeight: "900", fontSize: 32, color: C.ink, marginTop: 4, marginBottom: 10 },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 26 },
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
});
