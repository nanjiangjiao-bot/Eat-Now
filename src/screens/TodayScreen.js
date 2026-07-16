import React, { useState, useCallback, useRef } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Animated,
  Easing,
  PanResponder,
  StyleSheet,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { C, serif } from "../theme";
import { Tag, Seal } from "../components/UI";
import { getTodayPick, rerollToday, markEaten, getSlotPick, rerollSlot } from "../db";

const AVOID = "忌 点外卖　·　忌 空着肚子刷手机　·　忌 说“随便”";
const TEETH = 12; // 撕历顶部打孔数

function cnDate() {
  const d = new Date();
  const w = ["日", "一", "二", "三", "四", "五", "六"][d.getDay()];
  return { day: d.getDate(), week: "星期" + w };
}

// 甜品/饮品栏位小卡：当天固定一道，↻ 单独换
function SlotCard({ title, sub, pick, empty, onPress, onReroll }) {
  return (
    <View style={s.slotCard}>
      <View style={s.slotHead}>
        <Text style={s.slotTitle}>{title}</Text>
        <Text style={s.slotSub}>{sub}</Text>
      </View>
      {pick ? (
        <>
          <TouchableOpacity activeOpacity={0.7} onPress={onPress}>
            <Text style={s.slotName} numberOfLines={1}>
              {pick.name}
            </Text>
            <Text style={s.slotMeta}>
              {pick.type}
              {pick.timeMinutes != null ? ` · ${pick.timeMinutes} 分钟` : ""}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.slotReroll} onPress={onReroll} hitSlop={8}>
            <Text style={s.slotRerollText}>换一道 ↻</Text>
          </TouchableOpacity>
        </>
      ) : (
        <Text style={s.slotEmpty}>{empty}</Text>
      )}
    </View>
  );
}

export default function TodayScreen({ navigation }) {
  const [pick, setPick] = useState(null);
  const [eaten, setEaten] = useState(false);
  const [dessert, setDessert] = useState(null);
  const [drink, setDrink] = useState(null);
  const { day, week } = cnDate();

  // 撕历翻页：绕卡片顶边（装订处）翻折。旧页底边向上掀起 → 换内容 → 新页落回。
  const flipAnim = useRef(new Animated.Value(0)).current; // 0 平铺，1 掀起
  const flipping = useRef(false);
  const [cardH, setCardH] = useState(0);

  useFocusEffect(
    useCallback(() => {
      setPick(getTodayPick());
      setDessert(getSlotPick("dessert"));
      setDrink(getSlotPick("drink"));
    }, [])
  );

  const swap = () => {
    const next = rerollToday();
    setPick(next);
    setEaten(false);
  };

  const flip = () => {
    if (flipping.current) return;
    flipping.current = true;
    Animated.timing(flipAnim, {
      toValue: 1,
      duration: 260,
      easing: Easing.in(Easing.quad),
      useNativeDriver: true,
    }).start(() => {
      swap();
      Animated.timing(flipAnim, {
        toValue: 0,
        duration: 320,
        easing: Easing.bounce,
        useNativeDriver: true,
      }).start(() => {
        flipping.current = false;
      });
    });
  };

  // 横滑手势只作为触发器，翻页动画本身不跟手
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) =>
        Math.abs(g.dx) > 16 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderRelease: (_, g) => {
        if (Math.abs(g.dx) > 60) flip();
      },
    })
  ).current;

  // 平移到顶边为轴再旋转：translateY(-h/2) → rotateX → translateY(h/2)
  const flipTransform = [
    { perspective: 900 },
    { translateY: -cardH / 2 },
    {
      rotateX: flipAnim.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "-72deg"] }),
    },
    { translateY: cardH / 2 },
  ];
  const flipOpacity = flipAnim.interpolate({
    inputRange: [0, 0.7, 1],
    outputRange: [1, 1, 0.35],
  });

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

      <Animated.View
        style={[s.card, { transform: flipTransform, opacity: flipOpacity }]}
        onLayout={(e) => setCardH(e.nativeEvent.layout.height)}
        {...pan.panHandlers}
      >
        {/* 撕历顶部打孔锯齿 */}
        <View style={s.teethRow}>
          {Array.from({ length: TEETH }).map((_, i) => (
            <View key={i} style={s.tooth} />
          ))}
        </View>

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
            <TouchableOpacity style={[s.ghost, { flex: 1 }]} onPress={flip}>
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
      </Animated.View>

      <Text style={s.swipeHint}>在卡片上左右一划，也能翻一页</Text>

      <View style={s.treatRow}>
        <SlotCard
          title="今日甜品"
          sub="甜点"
          pick={dessert}
          empty="库里还没有甜点"
          onPress={() => dessert && navigation.navigate("Detail", { id: dessert.id })}
          onReroll={() => setDessert(rerollSlot("dessert"))}
        />
        <SlotCard
          title="今日饮品"
          sub="饮品 · 汤粥"
          pick={drink}
          empty="库里还没有饮品"
          onPress={() => drink && navigation.navigate("Detail", { id: drink.id })}
          onReroll={() => setDrink(rerollSlot("drink"))}
        />
      </View>

      <Text style={s.avoid}>{AVOID}</Text>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: 20, paddingTop: 56, paddingBottom: 40 },
  brand: {
    textAlign: "center",
    color: C.muted,
    fontSize: 13,
    letterSpacing: 2,
    marginBottom: 16,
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
  // 背景色圆点半嵌进红头，做出撕历打孔边
  teethRow: {
    backgroundColor: C.red,
    flexDirection: "row",
    justifyContent: "space-evenly",
    height: 8,
    alignItems: "flex-start",
  },
  tooth: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: C.bg,
    marginTop: -6,
  },
  redHead: {
    backgroundColor: C.red,
    paddingHorizontal: 20,
    paddingTop: 10,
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
  swipeHint: {
    textAlign: "center",
    color: C.faint,
    fontSize: 11,
    letterSpacing: 1,
    marginTop: 12,
  },
  treatRow: { flexDirection: "row", gap: 12, marginTop: 22 },
  slotCard: {
    flex: 1,
    backgroundColor: "#F5F2EA",
    borderRadius: 18,
    padding: 14,
  },
  slotHead: { flexDirection: "row", alignItems: "baseline", gap: 6, marginBottom: 10 },
  slotTitle: { fontFamily: serif, fontWeight: "900", fontSize: 15, color: C.ink },
  slotSub: { fontSize: 10, color: C.faint, letterSpacing: 1 },
  slotName: { fontFamily: serif, fontWeight: "700", fontSize: 17, color: C.red, marginBottom: 4 },
  slotMeta: { fontSize: 11, color: C.muted },
  slotReroll: { marginTop: 10, alignSelf: "flex-start" },
  slotRerollText: { fontSize: 12, color: C.muted, letterSpacing: 1 },
  slotEmpty: { fontSize: 12, color: C.faint, lineHeight: 18 },
  avoid: {
    marginTop: 20,
    textAlign: "center",
    color: C.faint,
    fontSize: 12,
    letterSpacing: 1,
    lineHeight: 24,
  },
  empty: { flex: 1, justifyContent: "center", alignItems: "center", padding: 40 },
  emptyText: { color: C.faint, fontSize: 15 },
});
