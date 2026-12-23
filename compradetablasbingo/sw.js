/* LA TERRAZA BINGO - Service Worker
   No almacena ni modifica datos de Firebase. Solo recibe archivos compartidos
   desde el menú Compartir de Android y los entrega al formulario existente. */

const SHARE_PATH = new URL('./share-target/', self.registration.scope).pathname;
const DB_NAME = 'la-terraza-bingo-share';
const STORE_NAME = 'shared-files';

self.addEventListener('install', function (event) {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});

function abrirDB() {
  return new Promise(function (resolve, reject) {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = function () {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = function () { resolve(request.result); };
    request.onerror = function () { reject(request.error); };
  });
}

async function guardarArchivoCompartido(request) {
  const formData = await request.formData();
  const archivo = formData.get('files');

  if (!(archivo instanceof File) || !archivo.size) {
    throw new Error('No se recibió un archivo de imagen válido.');
  }

  const db = await abrirDB();
  await new Promise(function (resolve, reject) {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put({
      id: 'latest',
      file: archivo,
      name: archivo.name || 'comprobante-compartido',
      type: archivo.type || 'image/jpeg',
      createdAt: Date.now()
    });
    tx.oncomplete = resolve;
    tx.onerror = function () { reject(tx.error); };
    tx.onabort = function () { reject(tx.error); };
  });
  db.close();
}

self.addEventListener('fetch', function (event) {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method === 'POST' && url.pathname === SHARE_PATH) {
    event.respondWith((async function () {
      try {
        await guardarArchivoCompartido(request);
        const destino = new URL('./index.html?shared=1', self.registration.scope);
        return Response.redirect(destino.href, 303);
      } catch (error) {
        console.error('Error al recibir archivo compartido:', error);
        const destino = new URL('./index.html?shareError=1', self.registration.scope);
        return Response.redirect(destino.href, 303);
      }
    })());
  }
});
