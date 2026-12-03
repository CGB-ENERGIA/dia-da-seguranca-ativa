// Aviso da Galeria que chega mesmo com o app fechado (Web Push). Importado pelo service worker.
self.addEventListener("push", e => {
  let d = {};
  try { d = e.data.json(); } catch { /* sem corpo */ }
  e.waitUntil(self.registration.showNotification(d.titulo || "Fotos serão apagadas em breve", {
    body: d.corpo || "Abra o app e salve no celular as fotos da Galeria.",
    tag: "dsa-fotos",
    icon: "logo-cgb.png",
  }));
});

self.addEventListener("notificationclick", e => {
  e.notification.close();
  const destino = new URL("./#/registrar/galeria", self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async abertas => {
    if (!abertas.length) return self.clients.openWindow(destino);
    await abertas[0].focus();
    return abertas[0].navigate(destino).catch(() => {});
  }));
});
