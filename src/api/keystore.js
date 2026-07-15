import * as SecureStore from "expo-secure-store";

const KEY = "deepseek_api_key";

export async function getApiKey() {
  try {
    return (await SecureStore.getItemAsync(KEY)) || "";
  } catch {
    return "";
  }
}

export async function setApiKey(value) {
  await SecureStore.setItemAsync(KEY, value.trim());
}

export async function clearApiKey() {
  await SecureStore.deleteItemAsync(KEY);
}
