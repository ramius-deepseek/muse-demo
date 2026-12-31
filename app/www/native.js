// Capacitor 앱 전용 초기화. 웹에서는 아무것도 하지 않는다.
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
