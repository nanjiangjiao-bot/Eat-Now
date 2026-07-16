import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  StyleSheet,
} from "react-native";
import * as FileSystem from "expo-file-system";
import * as Sharing from "expo-sharing";
import * as DocumentPicker from "expo-document-picker";
import { C, serif } from "../theme";
import { getApiKey, setApiKey } from "../api/keystore";
import { exportAllAsJson, importFromJson } from "../db";

export default function SettingsScreen() {
  const [key, setKey] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    getApiKey().then(setKey);
  }, []);

  const save = async () => {
    await setApiKey(key);
    setSaved(true);
    setTimeout(() => setSaved(false), 1800);
  };

  const backup = async () => {
    try {
      const json = exportAllAsJson();
      const uri = FileSystem.cacheDirectory + `eatnow-backup-${Date.now()}.json`;
      await FileSystem.writeAsStringAsync(uri, json);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri);
      } else {
        Alert.alert("已导出", "文件在：" + uri);
      }
    } catch (e) {
      Alert.alert("导出失败", e.message);
    }
  };

  const restore = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: "application/json",
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.length) return;
      const json = await FileSystem.readAsStringAsync(res.assets[0].uri);
      const { added, skipped } = importFromJson(json);
      Alert.alert(
        "导入完成",
        `新增 ${added} 道` + (skipped ? `，跳过 ${skipped} 条（同名或格式不对）` : "")
      );
    } catch (e) {
      Alert.alert("导入失败", e.message);
    }
  };

  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <Text style={s.title}>设置</Text>

      <Text style={s.field}>DeepSeek API Key</Text>
      <TextInput
        style={s.input}
        value={key}
        onChangeText={setKey}
        placeholder="sk-..."
        placeholderTextColor={C.faint}
        autoCapitalize="none"
        secureTextEntry
      />
      <Text style={s.hint}>
        用于解析导入的菜谱。存在手机安全区，不上传任何服务器。
        在 platform.deepseek.com 申请。
      </Text>
      <TouchableOpacity style={[s.btn, saved && { backgroundColor: C.green }]} onPress={save}>
        <Text style={s.btnText}>{saved ? "已保存 ✓" : "保存"}</Text>
      </TouchableOpacity>

      <View style={s.divider} />

      <Text style={s.field}>数据备份</Text>
      <Text style={s.hint}>
        把所有菜谱导出成一个 JSON 文件。换手机或清数据前记得导一份。
      </Text>
      <TouchableOpacity style={s.btnGhost} onPress={backup}>
        <Text style={s.btnGhostText}>导出菜谱 JSON</Text>
      </TouchableOpacity>

      <Text style={[s.hint, { marginTop: 20 }]}>
        从 JSON 文件恢复/合并菜谱。支持本 app 导出的备份文件，同名菜谱自动跳过。
      </Text>
      <TouchableOpacity style={s.btnGhost} onPress={restore}>
        <Text style={s.btnGhostText}>导入菜谱 JSON</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: 20, paddingBottom: 48 },
  title: { fontFamily: serif, fontWeight: "900", fontSize: 28, color: C.ink, marginTop: 8, marginBottom: 20 },
  field: { fontSize: 11, letterSpacing: 3, color: C.faint, marginBottom: 8 },
  input: {
    borderWidth: 1.5, borderColor: C.line, borderRadius: 12, backgroundColor: C.card,
    paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: C.ink,
  },
  hint: { fontSize: 12, color: C.faint, lineHeight: 20, marginTop: 8 },
  btn: { backgroundColor: C.red, borderRadius: 14, paddingVertical: 14, alignItems: "center", marginTop: 14 },
  btnText: { color: C.redCream, fontSize: 16, fontWeight: "600", letterSpacing: 2 },
  divider: { height: 1, backgroundColor: C.line, marginVertical: 28 },
  btnGhost: { borderWidth: 1.5, borderColor: "#E3C6C0", borderRadius: 14, paddingVertical: 14, alignItems: "center", marginTop: 8 },
  btnGhostText: { color: C.red, fontSize: 15, letterSpacing: 1 },
});
