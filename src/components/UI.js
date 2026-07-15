import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { C, serif } from "../theme";

export function Tag({ children, red }) {
  return (
    <View style={[s.tag, red && { backgroundColor: C.redSoft }]}>
      <Text style={[s.tagText, red && { color: C.red }]}>{children}</Text>
    </View>
  );
}

export function Chip({ active, onPress, children }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      style={[s.chip, active && { backgroundColor: C.red, borderColor: C.red }]}
    >
      <Text style={[s.chipText, active && { color: C.redCream }]}>{children}</Text>
    </TouchableOpacity>
  );
}

export function Seal({ children }) {
  return (
    <View style={s.seal}>
      <Text style={s.sealText}>{children}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  tag: {
    backgroundColor: C.chipBg,
    borderRadius: 999,
    paddingVertical: 3,
    paddingHorizontal: 10,
  },
  tagText: { fontSize: 11, color: C.muted, letterSpacing: 1 },
  chip: {
    borderWidth: 1.5,
    borderColor: C.line,
    backgroundColor: C.card,
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 14,
    marginRight: 8,
  },
  chipText: { fontSize: 13, color: "#5A554B", letterSpacing: 1 },
  seal: {
    borderWidth: 2.5,
    borderColor: C.red,
    borderRadius: 6,
    paddingVertical: 2,
    paddingHorizontal: 8,
    transform: [{ rotate: "-6deg" }],
  },
  sealText: {
    color: C.red,
    fontSize: 12,
    letterSpacing: 4,
    fontWeight: "700",
    fontFamily: serif,
  },
});
