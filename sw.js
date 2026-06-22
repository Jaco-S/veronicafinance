/* ══════════════════════════════════════════════════════════════
   sw.js — Service Worker
   Tarjeta Digital: Verónica Castro · Agente de Financiamiento
   Estrategia: Cache-first con actualización en red
══════════════════════════════════════════════════════════════ */

const CACHE_NAME = 'vcastro-card-v2';

// ── INSTALL: abrir caché (recursos se agregan dinámicamente en fetch) ──
self.addEventListener('install', function(event) {
  console.log('[SW] Instalando...');
  event.waitUntil(
    caches.open(CACHE_NAME).then(function(cache) {
      // Cachear la raíz al instalar
      return cache.addAll(['./']);
    }).catch(function() {
      // Si no puede cachear la raíz, continuar igual
    })
  );
  self.skipWaiting(); // Activar inmediatamente sin esperar
});

// ── ACTIVATE: limpiar cachés viejas ──────────────────────────────────
self.addEventListener('activate', function(event) {
  console.log('[SW] Activado');
  event.waitUntil(
    caches.keys().then(function(keys) {
      return Promise.all(
        keys
          .filter(function(key) { return key !== CACHE_NAME; })
          .map(function(key) {
            console.log('[SW] Borrando caché antigua:', key);
            return caches.delete(key);
          })
      );
    })
  );
  self.clients.claim(); // Controlar páginas sin recargar
});

// ── FETCH: Cache-first con fallback a red ────────────────────────────
self.addEventListener('fetch', function(event) {
  // Solo interceptar GET
  if (event.request.method !== 'GET') return;

  // No interceptar peticiones a otras herramientas externas (analytics, etc.)
  var url = new URL(event.request.url);
  if (url.origin !== location.origin && !url.href.includes('fonts.googleapis.com') && !url.href.includes('fonts.gstatic.com')) {
    // Para recursos externos que no sean fuentes, ir directo a red
    event.respondWith(
      fetch(event.request).catch(function() {
        return caches.match(event.request);
      })
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then(function(cachedResponse) {
      // Si está en caché, devolver inmediatamente
      if (cachedResponse) {
        // En paralelo, actualizar la caché en segundo plano (stale-while-revalidate)
        fetch(event.request).then(function(networkResponse) {
          if (networkResponse && networkResponse.status === 200) {
            caches.open(CACHE_NAME).then(function(cache) {
              cache.put(event.request, networkResponse);
            });
          }
        }).catch(function() {});
        return cachedResponse;
      }

      // Si no está en caché, ir a la red y guardar una copia
      return fetch(event.request).then(function(networkResponse) {
        if (!networkResponse || networkResponse.status !== 200 || networkResponse.type === 'opaque') {
          return networkResponse;
        }
        var responseToCache = networkResponse.clone();
        caches.open(CACHE_NAME).then(function(cache) {
          cache.put(event.request, responseToCache);
        });
        return networkResponse;
      }).catch(function() {
        // Sin red y sin caché — responder con caché si existe algo
        return caches.match(event.request) || new Response(
          '<!DOCTYPE html><html><body style="font-family:sans-serif;text-align:center;padding:40px;background:#0D1B3E;color:white"><h2>Sin conexión</h2><p>Recarga cuando tengas señal.</p></body></html>',
          { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
        );
      });
    })
  );
});
