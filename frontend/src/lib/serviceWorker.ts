const APP_CACHE_PREFIXES = ["beijing-theatre-planner-app-shell", "beijing-performance-calendar"];

function isDevelopmentBrowser() {
  if (typeof window === "undefined") {
    return false;
  }

  return import.meta.env.DEV || window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
}

async function clearDevelopmentServiceWorkerState() {
  const registrations = await navigator.serviceWorker.getRegistrations();
  await Promise.all(registrations.map((registration) => registration.unregister()));

  if (!("caches" in window)) {
    return;
  }

  const cacheKeys = await caches.keys();
  const appCacheKeys = cacheKeys.filter((cacheKey) =>
    APP_CACHE_PREFIXES.some((prefix) => cacheKey.startsWith(prefix)),
  );

  await Promise.all(appCacheKeys.map((cacheKey) => caches.delete(cacheKey)));
}

export function setupServiceWorker() {
  if (!("serviceWorker" in navigator)) {
    return;
  }

  if (isDevelopmentBrowser()) {
    void clearDevelopmentServiceWorkerState();
    return;
  }

  window.addEventListener(
    "load",
    () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    },
    { once: true },
  );
}
