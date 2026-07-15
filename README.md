# EatNow

每天打开随机推一道菜的私人菜谱 app。纯本地存储，零后端。

> **关于拍照识别：** 这一版暂时移除了图片 OCR —— 它依赖的第三方原生库
> (react-native-ml-kit) 与当前 Expo SDK 的 Kotlin 版本不兼容，会导致编译失败。
> 导入改为「粘贴文本 → DeepSeek 解析」，功能完整可用。等 DeepSeek 视觉 API
> 开放后，会直接支持拍照传图，那时连本地 OCR 都不需要了。


## 跑起来

需要 Node 18+ 和一台真机（装 Expo 官方 app）或模拟器。

```bash
cd eatnow
npm install
```

**图片 OCR 用了原生模块（ML Kit），不能用 Expo Go，要用 development build：**

```bash
# iOS（需 macOS + Xcode）
npx expo run:ios

# Android（需 Android Studio / SDK）
npx expo run:android
```

首次 `run:ios/android` 会自动装原生依赖并编译，之后日常开发 `npx expo start` 即可。

> 如果你暂时只想看界面、不装原生环境：把 `src/screens/ImportScreen.js` 里拍照/相册两个按钮先注释掉，用「粘贴文本 + 解析」这条路，就能在 Expo Go 里跑（`npx expo start` 扫码）。OCR 那步等有开发环境了再开。

## 用之前

1. 打开 app → 右上角 ⚙ → 填入 DeepSeek API Key（platform.deepseek.com 申请），保存。
2. Key 存在手机安全区（expo-secure-store），不上传任何服务器。

## 三个 Tab

- **今日**：撕历卡推一道菜。近 7 天推过的不重复；「换一道」重抽；「吃过」记一笔。当天重复打开推荐不变。
- **菜谱**：全库，按类型 + 主食材双维度筛选。
- **导入**：拍照/选图 → 本地 OCR 出文字 → DeepSeek 结构化 → 确认编辑 → 入库。也能直接粘贴文本。

## 数据

SQLite 三张表，全在手机本地：

- `recipes`：菜谱主体，食材和步骤存 JSON 列
- `recipe_mains`：菜↔主食材，支撑按食材筛选
- `daily_log`：每日推荐记录，支撑不重复 + 吃过统计

设置页可导出全部菜谱为 JSON —— 换手机 / 清数据前记得导一份。

## 已知边界与后续

- **DeepSeek 视觉 API 尚未开放**，所以图片走「本地 OCR → 文本解析」两步。等官方视觉 API 上线，把 `src/api/ocr.js` 那步换成直接把图片 base64 塞进 `deepseek.js` 的 message 即可，其余不用动。
- 模型名用的是 `deepseek-v4-flash`（旧的 `deepseek-chat` 2026-07-24 停用）。
- OCR 对排版清晰的菜谱截图效果好；手写、光线差的实拍照片会打折。
- 份量换算（按人数缩放）数据结构已备好（ingredients 里的 amount/unit），UI 还没做，是下一步顺手能加的。

---

## 装到安卓手机（Windows 电脑，云编译，不用 Android Studio）

准备：电脑装 Node.js（nodejs.org 的 LTS 版）；注册 Expo 账号（expo.dev）；有一个 DeepSeek API Key（platform.deepseek.com）。

```bash
# 1. 进入项目目录（换成你的实际路径）
cd /d D:\eatnow

# 2. 装依赖
npm install

# 3. 装云编译工具（全局，只需一次）并登录
npm install -g eas-cli
eas login

# 4. 云端打包 apk（eas.json 已配好 preview profile）
eas build -p android --profile preview
```

第 4 步会上传到 Expo 服务器编译，约 10–20 分钟后命令行给出一个下载链接
（expo.dev 的项目页也能看到）。用安卓手机浏览器打开链接下载 apk，安装时
若提示"未知来源"，在设置里允许即可（自编译 app 都这样，正常）。

装好后：打开 app → 右上角 ⚙ → 填 DeepSeek API Key → 保存 → 开始用。

> eas.json 已经预置好，产出的是能直接安装的 apk（不是只能上架商店的 aab）。
> 无需在本机装 Android Studio，编译全在云端完成。
