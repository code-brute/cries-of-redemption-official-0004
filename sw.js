'use strict';

const CACHE_NAME = 'cor-pwa-shell-v1';

const SHELL_ASSETS = [
  './',
  './index.html',
  './style.css',
  './player.js',
  './data-source.js',
  './fan-auth.js',
  './supabase-config.js',
  './site.webmanifest',
  './assets/images/logo.jpg',
  './assets/images/album-cover.jpg',
  './android-chrome-192x192.png',
  './android-chrome-512x512.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(SHELL_ASSETS);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.map(function (key) {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
          return Promise.resolve(false);
        })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

function shouldBypassRequest(url) {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return true;
  }
  if (url.hostname.indexOf('supabase.co') !== -1) {
    return true;
  }
  if (url.hostname.indexOf('youtube.com') !== -1 || url.hostname.indexOf('ytimg.com') !== -1) {
    return true;
  }
  if (url.pathname.indexOf('/assets/audio/') !== -1) {
    return true;
  }
  if (url.pathname.endsWith('.wav') || url.pathname.endsWith('.mp3')) {
    return true;
  }
  return false;
}

function networkFirstJson(request) {
  return fetch(request).then(function (response) {
    if (response && response.ok) {
      const responseClone = response.clone();
      caches.open(CACHE_NAME).then(function (cache) {
        cache.put(request, responseClone);
      });
    }
    return response;
  }).catch(function () {
    return caches.match(request);
  });
}

function cacheFirstShell(request) {
  return caches.match(request).then(function (cached) {
    if (cached) {
      return cached;
    }
    return fetch(request).then(function (response) {
      if (response && response.ok && request.url.indexOf(self.location.origin) === 0) {
        const responseClone = response.clone();
        caches.open(CACHE_NAME).then(function (cache) {
          cache.put(request, responseClone);
        });
      }
      return response;
    });
  });
}

self.addEventListener('fetch', function (event) {
  const request = event.request;
  if (request.method !== 'GET') {
    return;
  }

  const url = new URL(request.url);
  if (shouldBypassRequest(url)) {
    return;
  }

  if (url.origin === self.location.origin && url.pathname.endsWith('.json')) {
    event.respondWith(networkFirstJson(request));
    return;
  }

  if (url.origin === self.location.origin) {
    event.respondWith(cacheFirstShell(request));
  }
});
