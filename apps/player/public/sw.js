const CACHE_NAME = "loadzone-v2";

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
  );
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;

  if (request.method !== "GET") {
    return;
  }

  if (new URL(request.url).pathname.startsWith("/_next/")) {
    const loopback =
      self.location.hostname === "localhost" ||
      self.location.hostname === "127.0.0.1";
    if (loopback) {
      event.respondWith(fetch(request));
      return;
    }
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) {
          return cached;
        }

        const response = await fetch(request);
        if (response.ok) {
          await cache.put(request, response.clone()).catch((error) => {
            console.warn("Could not cache the fetched asset.", error);
          });
        }
        return response;
      })
    );
    return;
  }

  event.respondWith(fetch(request).catch(() => caches.match(request)));
});

self.addEventListener("push", (event) => {
  if (!event.data) {
    return;
  }

  const data = event.data.json();
  const options = {
    body: data.body || "",
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    vibrate: [100, 50, 100],
    data: { url: data.url || "/" },
  };

  event.waitUntil(
    self.registration.showNotification(data.title || "LoadZone", options)
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(
    event.notification.data?.url || "/",
    self.location.origin
  );

  event.waitUntil(
    self.clients.matchAll({ type: "window" }).then(async (clients) => {
      const client = clients.find(
        ({ url }) => new URL(url).pathname === target.pathname
      );
      if (!client) {
        return self.clients.openWindow(target.href);
      }
      const day = target.searchParams.get("date");
      const shownDay = new URL(client.url).searchParams.get("date");
      if (day && shownDay && day !== shownDay) {
        const moved = await client.navigate(target.href);
        return (moved ?? client).focus();
      }
      return client.focus();
    })
  );
});

self.addEventListener("sync", (event) => {
  if (event.tag === "sync-entries") {
    event.waitUntil(syncPendingEntries());
  }
});

async function syncPendingEntries() {
  const db = await openIndexedDB();
  const tx = db.transaction("pending-entries", "readonly");
  const store = tx.objectStore("pending-entries");
  const entries = await getAllFromStore(store);

  const failures = [];
  for (const entry of entries) {
    try {
      const response = await fetch(entry.url, {
        method: "POST",
        body: entry.body,
        headers: entry.headers,
      });

      if (response.ok) {
        const deleteTx = db.transaction("pending-entries", "readwrite");
        deleteTx.objectStore("pending-entries").delete(entry.id);
      }
    } catch (error) {
      failures.push(error);
    }
  }
  if (failures.length) {
    // Reject waitUntil so Background Sync retries the entries left in the queue.
    throw new AggregateError(failures, "Offline submissions could not be sent");
  }
}

function openIndexedDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("loadzone-offline", 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("pending-entries")) {
        db.createObjectStore("pending-entries", {
          keyPath: "id",
          autoIncrement: true,
        });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function getAllFromStore(store) {
  return new Promise((resolve, reject) => {
    const request = store.getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
