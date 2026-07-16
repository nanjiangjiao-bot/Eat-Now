import React, { useState, useCallback } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { C, serif, TYPES } from "../theme";
import { Chip } from "../components/UI";
import { getAllRecipes, listMains, listMainCats } from "../db";

// 时长档位 → 查询范围（分钟）
const TIME_BUCKETS = {
  全部: {},
  "15分钟内": { maxTime: 15 },
  "15–30分钟": { minTime: 15, maxTime: 30 },
  "30–60分钟": { minTime: 30, maxTime: 60 },
  "1小时以上": { minTime: 60 },
};

export default function LibraryScreen({ navigation }) {
  const [type, setType] = useState("全部");
  const [timeBucket, setTimeBucket] = useState("全部");
  const [mainCat, setMainCat] = useState("全部");
  const [main, setMain] = useState("全部");
  const [recipes, setRecipes] = useState([]);
  const [cats, setCats] = useState([]);
  const [mains, setMains] = useState([]);
  const [total, setTotal] = useState(0);

  const load = useCallback(() => {
    setCats(["全部", ...listMainCats()]);
    setMains(["全部", ...listMains(mainCat === "全部" ? null : mainCat)]);
    setTotal(getAllRecipes().length);
    setRecipes(
      getAllRecipes({
        type: type === "全部" ? null : type,
        mainCat: mainCat === "全部" ? null : mainCat,
        main: main === "全部" ? null : main,
        ...TIME_BUCKETS[timeBucket],
      })
    );
  }, [type, mainCat, main, timeBucket]);

  useFocusEffect(load);

  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <Text style={s.title}>菜谱库</Text>
      <Text style={s.sub}>
        共 {total} 道{recipes.length !== total ? ` · 筛出 ${recipes.length} 道` : ""}
      </Text>

      <Text style={s.label}>按类型</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.chipRow}>
        {["全部", ...TYPES].map((t) => (
          <Chip key={t} active={type === t} onPress={() => setType(t)}>
            {t}
          </Chip>
        ))}
      </ScrollView>

      <Text style={s.label}>按耗时</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.chipRow}>
        {Object.keys(TIME_BUCKETS).map((t) => (
          <Chip key={t} active={timeBucket === t} onPress={() => setTimeBucket(t)}>
            {t}
          </Chip>
        ))}
      </ScrollView>

      <Text style={s.label}>按食材大类</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.chipRow}>
        {cats.map((c) => (
          <Chip
            key={c}
            active={mainCat === c}
            onPress={() => {
              setMainCat(c);
              setMain("全部"); // 换大类后旧的具体食材可能不在新列表里
            }}
          >
            {c}
          </Chip>
        ))}
      </ScrollView>

      <Text style={s.label}>按食材</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.chipRow}>
        {mains.map((m) => (
          <Chip key={m} active={main === m} onPress={() => setMain(m)}>
            {m}
          </Chip>
        ))}
      </ScrollView>

      {recipes.length === 0 ? (
        <View style={s.emptyBox}>
          <Text style={s.emptyText}>这个组合下还没有菜谱</Text>
          <TouchableOpacity
            onPress={() => {
              setType("全部");
              setTimeBucket("全部");
              setMainCat("全部");
              setMain("全部");
            }}
          >
            <Text style={s.clear}>清除筛选</Text>
          </TouchableOpacity>
        </View>
      ) : (
        recipes.map((r) => (
          <TouchableOpacity
            key={r.id}
            style={s.item}
            activeOpacity={0.7}
            onPress={() => navigation.navigate("Detail", { id: r.id })}
          >
            <View style={{ flex: 1 }}>
              <Text style={s.itemName}>{r.name}</Text>
              <Text style={s.itemMeta}>
                {r.type}
                {r.mains && r.mains.length ? " · " + r.mains.join(" ") : ""}
                {r.timeMinutes != null ? ` · ${r.timeMinutes} 分钟` : ""}
              </Text>
            </View>
            <Text style={s.chev}>›</Text>
          </TouchableOpacity>
        ))
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: 20, paddingBottom: 40 },
  title: { fontFamily: serif, fontWeight: "900", fontSize: 28, color: C.ink, marginTop: 8 },
  sub: { color: C.muted, fontSize: 13, marginBottom: 16 },
  label: { fontSize: 11, letterSpacing: 3, color: C.faint, marginBottom: 8 },
  chipRow: { marginBottom: 14, flexGrow: 0 },
  item: {
    backgroundColor: C.card,
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 18,
    marginBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    shadowColor: "#3C2D14",
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  itemName: { fontFamily: serif, fontWeight: "700", fontSize: 18, color: C.ink, marginBottom: 4 },
  itemMeta: { fontSize: 12, color: C.muted },
  chev: { color: "#C9C2B2", fontSize: 22 },
  emptyBox: { alignItems: "center", paddingVertical: 48 },
  emptyText: { color: C.faint, fontSize: 14, marginBottom: 8 },
  clear: { color: C.red, fontSize: 14 },
});
