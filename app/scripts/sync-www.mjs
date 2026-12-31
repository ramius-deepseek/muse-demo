// 게임 웹 소스(~/workspace/muse-demo/project-2)를 앱 www/로 복사하고
// 앱 전용 분기(가로 화면 허용, 세로 안내 숨김, 서비스 워커 비활성)를 적용한다.
// 게임이 업데이트되면 `npm run sync-www` 한 번으로 앱에 반영된다.
import { cpSync, rmSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
// muse-demo 저장소 안(app/)에서는 ../project-2, 로컬 space-app에서는 ../muse-demo/project-2
const candidates = [join(root, "..", "project-2"), join(root, "..", "muse-demo", "project-2")];
const src = candidates.find((c) => existsSync(join(c, "index.html"))) || candidates[0];
const www = join(root, "www");

if (!existsSync(join(src, "index.html"))) {
  console.error("게임 소스를 찾을 수 없습니다:", src);
  process.exit(1);
}

rmSync(www, { recursive: true, force: true });
for (const f of ["index.html", "styles.css", "script.js", "manifest.webmanifest", "vendor", "icons"]) {
  cpSync(join(src, f), join(www, f), { recursive: true });
}
// sw.js는 앱에 넣지 않는다 (앱 업데이트는 스토어 배포로 이뤄짐)

// --- index.html: native.js 로드 추가 ---
let html = readFileSync(join(www, "index.html"), "utf8");
html = html.replace(
  '<link rel="stylesheet" href="styles.css">',
  '<link rel="stylesheet" href="styles.css">\n<link rel="stylesheet" href="native.css">'
);
const scriptTag = html.match(/<script[^>]*src="script\.js"[^>]*><\/script>/);
if (scriptTag) {
  html = html.replace(scriptTag[0], `<script src="native.js"></script>\n${scriptTag[0]}`);
} else {
  html = html.replace("</body>", '<script src="native.js"></script>\n</body>');
}
writeFileSync(join(www, "index.html"), html);

// --- script.js: 앱에서는 가로 폰 자동 일시정지/안내를 끄고, 서비스 워커 등록을 건너뛴다 ---
let js = readFileSync(join(www, "script.js"), "utf8");
js = js.replace(
  "function isPhoneLandscape(viewW, viewH) { return viewW > viewH && viewH <= 540; }",
  "function isPhoneLandscape(viewW, viewH) { if (window.__SPACE_NATIVE_APP__) return false; return viewW > viewH && viewH <= 540; }"
);
js = js.replace(
  'if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {',
  'if (!window.__SPACE_NATIVE_APP__ && "serviceWorker" in navigator && location.protocol.startsWith("http")) {'
);
writeFileSync(join(www, "script.js"), js);

// --- manifest: 앱 기준 가로 방향으로 표기 (참고용) ---
const manifest = JSON.parse(readFileSync(join(www, "manifest.webmanifest"), "utf8"));
manifest.orientation = "landscape";
writeFileSync(join(www, "manifest.webmanifest"), JSON.stringify(manifest, null, 2));

// --- native.js / native.css ---
writeFileSync(join(www, "native.js"), `// Capacitor 앱 전용 초기화. 웹에서는 아무것도 하지 않는다.
(function () {
  var cap = window.Capacitor;
  var isNative = !!(cap && typeof cap.isNativePlatform === "function" && cap.isNativePlatform());
  window.__SPACE_NATIVE_APP__ = isNative;
  if (!isNative) return;
  document.documentElement.classList.add("native-app");
  // 안드로이드 뒤로가기: 바로 종료하지 않고 일시정지(Esc)로 연결
  try {
    var App = cap.Plugins && cap.Plugins.App;
    if (App && App.addListener) {
      App.addListener("backButton", function () {
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      });
    }
  } catch (e) { /* 무시 */ }
})();
`);

writeFileSync(join(www, "native.css"), `/* 앱 전용: 가로 화면 전체화면 플레이. 세로 안내 오버레이/힌트는 숨긴다. */
html.native-app #rotateOverlay { display: none !important; }
html.native-app .portraitHint, html.native-app .portraitInfo { display: none !important; }
html.native-app body {
  padding: max(4px, env(safe-area-inset-top)) max(8px, env(safe-area-inset-right))
           max(4px, env(safe-area-inset-bottom)) max(8px, env(safe-area-inset-left));
}
html.native-app footer { display: none; }
html.native-app header { margin-bottom: 4px; flex-wrap: nowrap; }
html.native-app h1 { font-size: 17px; white-space: nowrap; }
html.native-app h1 span { display: none; }
html.native-app .hud { flex-wrap: nowrap; gap: 10px; font-size: 14px; }
html.native-app canvas { border-radius: 8px; }
@media (orientation: landscape) and (max-height: 540px) {
  html.native-app .howBody { max-height: 62dvh; }
  html.native-app .panel { padding: 14px 22px; }
  html.native-app .gameTitle { font-size: 30px !important; }
  html.native-app .menuButtons button { padding: 9px 18px; }
}
`);

console.log("www 동기화 완료:", www);
