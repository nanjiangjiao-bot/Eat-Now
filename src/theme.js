import { Platform } from "react-native";

export const C = {
  bg: "#FBFAF6",
  card: "#FFFEFB",
  ink: "#211E18",
  body: "#3A362E",
  muted: "#8A8577",
  faint: "#B0A99A",
  line: "#E4DECF",
  red: "#BE3B2F",
  redSoft: "#F7E8E5",
  redCream: "#FDF6EC",
  chipBg: "#F1EDE4",
  green: "#3E5C3F",
};

export const serif = Platform.select({ ios: "Songti SC", android: "serif" });

export const TYPES = ["炒菜", "凉拌", "蒸菜", "炖菜", "主食", "汤粥", "甜点", "饮品", "酱料"];
