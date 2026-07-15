import React, { useState, useCallback } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { C, serif } from "../theme";
import { Tag, Seal } from "../components/UI";
import { getTodayPick, rerollToday, markEaten } from "../db";

const AVOID = "忌 点外卖　·　忌 空着肚子刷手机　·　忌 说“随便”";

function cnDate() {
  const d = new Date();
  const w = ["日", "一", "二", "三", "四", "五", "六"][d.getDay()];
  return { day: d.getDate(), week: "星期" + w };
}

export default function TodayScreen({ navigation }) {
  const [pick, setPick] = useState(null);
  const [eaten, setEaten] = useState(false);
  const { day, week } = cnDate();

  useFocusEffect(
    useCallback(() => {
      setPick(getTodayPick());
    }, [])
  );

  const onReroll = () => {
    const next = rerollToday();
    setPick(next);
    setEaten(false);
  };

  const onEaten = () => {
    markEaten();
    setEaten(true);
  };

  if (!pick) {
    return (
      <View style={s.empty}>
        <Text style={s.emptyText}>菜谱库是空的，先去「导入」加几道菜</Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <Text style={s.brand}>EatNow · 今天吃什么</Text>

      <View style={s.card}>
        <View style={s.redHead}>
          <Text style={s.redDay}>{day} 日</Text>
          <Text style={s.redWeek}>{week}</Text>
        </View>

        <View style={s.body}>
          <Text style={s.eyebrow}>今 日 宜 吃</Text>
          <Text style={s.name}>{pick.name}</Text>
          {!!pick.note && <Text style={s.note}>{pick.note}</Text>}

          <View style={s.tags}>
            <Tag red>{pick.type}</Tag>
            {(pick.mains || []).map((m) => (
              <Tag key={m}>{m}</Tag>
            ))}
            {pick.timeMinutes != null && <Tag>{pick.timeMinutes} 分钟</Tag>}
            <Tag>{pick.difficulty}</Tag>
          </View>

          <View style={s.sealRow}>
            <Seal>{eaten ? "已食" : "开饭"}</Seal>
          </View>

          <TouchableOpacity
            style={s.primary}
            onPress={() => navigation.navigate("Detail", { id: pick.id })}
          >
            <Text style={s.primaryText}>开始做菜</Text>
          </TouchableOpacity>

          <View style={s.row}>
            <TouchableOpacity style={[s.ghost, { flex: 1 }]} onPress={onReroll}>
              <Text style={s.ghostText}>换一道 ↻</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[s.ghost, { flex: 1, marginLeft: 10 }, eaten && s.ghostDone]}
              onPress={onEaten}
              disabled={eaten}
            >
              <Text style={[s.ghostText, eaten && { color: C.green }]}>
                {eaten ? "今天做过 ✓" : "记一笔·吃过"}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      <Text style={s.avoid}>{AVOID}</Text>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: 20, paddingBottom: 40 },
  brand: {
    textAlign: "center",
    color: C.muted,
    fontSize: 13,
    letterSpacing: 2,
    marginVertical: 12,
  },
  card: {
    backgroundColor: C.card,
    borderRadius: 20,
    overflow: "hidden",
    shadowColor: "#3C2D14",
    shadowOpacity: 0.12,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 12 },
    elevation: 4,
  },
  redHead: {
    backgroundColor: C.red,
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
  },
  redDay: { fontFamily: serif, fontWeight: "900", fontSize: 20, color: C.redCream, letterSpacing: 2 },
  redWeek: { fontSize: 12, color: C.redCream, opacity: 0.85 },
  body: { padding: 24, alignItems: "center" },
  eyebrow: { fontSize: 13, letterSpacing: 6, color: C.muted, marginBottom: 10 },
  name: {
    fontFamily: serif,
    fontWeight: "900",
    fontSize: 42,
    color: C.ink,
    textAlign: "center",
    marginBottom: 10,
  },
  note: { color: C.muted, fontSize: 13, marginBottom: 16 },
  tags: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8, marginBottom: 20 },
  sealRow: { marginBottom: 22 },
  primary: {
    width: "100%",
    backgroundColor: C.ink,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: "center",
    marginBottom: 10,
  },
  primaryText: { color: C.bg, fontSize: 16, fontWeight: "600", letterSpacing: 2 },
  row: { flexDirection: "row", width: "100%" },
  ghost: {
    borderWidth: 1.5,
    borderColor: "#E3C6C0",
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: "center",
  },
  ghostDone: { borderColor: "#C4D3C4" },
  ghostText: { color: C.red, fontSize: 15, letterSpacing: 1 },
  avoid: {
    marginTop: 18,
    textAlign: "center",
    color: C.faint,
    fontSize: 12,
    letterSpacing: 1,
    lineHeight: 24,
  },
  empty: { flex: 1, justifyContent: "center", alignItems: "center", padding: 40 },
  emptyText: { color: C.faint, fontSize: 15 },
});
