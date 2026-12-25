// Settings for the Android app build (Capacitor). The web version doesn't need these.
(function () {
  const PB = window.PB = window.PB || {};
  PB.CONFIG = {
    // Online server the Android app connects to. Without it nobody can join a room from the app; another address
    // can still be typed in the "เซิร์ฟเวอร์" box (ขั้นสูง) on the online screen.
    server: 'power-booster-gp.onrender.com',
    // where the Android app sends bug reports and errors (js/report.js); the web version uses its own server
    reports: 'https://power-booster-gp.onrender.com',
  };
  // true inside the installed Android app
  PB.isApp = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
})();
