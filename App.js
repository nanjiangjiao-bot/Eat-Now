import React, { useEffect, useState } from "react";
import { View, Text, TouchableOpacity } from "react-native";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { StatusBar } from "expo-status-bar";
import { C, serif } from "./src/theme";
import { initDb } from "./src/db";
import TodayScreen from "./src/screens/TodayScreen";
import LibraryScreen from "./src/screens/LibraryScreen";
import ImportScreen from "./src/screens/ImportScreen";
import DetailScreen from "./src/screens/DetailScreen";
import SettingsScreen from "./src/screens/SettingsScreen";

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

const theme = {
  dark: false,
  colors: {
    primary: C.red,
    background: C.bg,
    card: C.bg,
    text: C.ink,
    border: C.line,
    notification: C.red,
  },
};

function TabIcon({ label, focused }) {
  const map = { 今日: "◉", 菜谱: "▤", 导入: "＋" };
  return (
    <Text style={{ fontSize: 18, color: focused ? C.red : C.faint }}>{map[label]}</Text>
  );
}

function Tabs({ navigation }) {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerStyle: { backgroundColor: C.bg, shadowColor: "transparent" },
        headerTitleStyle: { fontFamily: serif, color: C.ink },
        tabBarActiveTintColor: C.red,
        tabBarInactiveTintColor: C.faint,
        tabBarStyle: { backgroundColor: C.bg, borderTopColor: C.line, height: 60, paddingBottom: 8 },
        tabBarLabelStyle: { fontSize: 11, letterSpacing: 2 },
        tabBarIcon: ({ focused }) => <TabIcon label={route.name} focused={focused} />,
        headerRight: () => (
          <TouchableOpacity onPress={() => navigation.navigate("Settings")} style={{ paddingHorizontal: 16 }}>
            <Text style={{ fontSize: 18, color: C.muted }}>⚙</Text>
          </TouchableOpacity>
        ),
      })}
    >
      <Tab.Screen name="今日" component={TodayScreen} options={{ headerShown: false }} />
      <Tab.Screen name="菜谱" component={LibraryScreen} />
      <Tab.Screen name="导入" component={ImportScreen} />
    </Tab.Navigator>
  );
}

export default function App() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    initDb();
    setReady(true);
  }, []);

  if (!ready) {
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, justifyContent: "center", alignItems: "center" }}>
        <Text style={{ fontFamily: serif, fontSize: 24, color: C.red }}>EatNow</Text>
      </View>
    );
  }

  return (
    <NavigationContainer theme={theme}>
      <StatusBar style="dark" />
      <Stack.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: C.bg },
          headerTitleStyle: { fontFamily: serif, color: C.ink },
          headerTintColor: C.red,
          contentStyle: { backgroundColor: C.bg },
        }}
      >
        <Stack.Screen name="Main" component={Tabs} options={{ headerShown: false }} />
        <Stack.Screen name="Detail" component={DetailScreen} options={{ title: "" }} />
        <Stack.Screen name="Settings" component={SettingsScreen} options={{ title: "设置" }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
