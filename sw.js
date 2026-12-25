var C='kitasync-v10',F=['./','index.html','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png','notif-192.png','badge-96.png'];
self.addEventListener('install',function(e){e.waitUntil(caches.open(C).then(function(c){return c.addAll(F);}).then(function(){return self.skipWaiting();}));});
self.addEventListener('activate',function(e){e.waitUntil(caches.keys().then(function(ks){return Promise.all(ks.filter(function(k){return k!==C;}).map(function(k){return caches.delete(k);}));}).then(function(){return self.clients.claim();}));});
self.addEventListener('fetch',function(e){if(e.request.method!=='GET'||new URL(e.request.url).origin!==self.location.origin)return;e.respondWith(fetch(e.request).then(function(r){if(r.ok){var c=r.clone();caches.open(C).then(function(ch){ch.put(e.request,c);});}return r;}).catch(function(){return caches.match(e.request).then(function(m){return m||caches.match('index.html');});}));});

/* push dari pasangan: kalau app sedang dilihat tampilkan banner di dalam app, kalau tidak tampilkan notifikasi HP */
self.addEventListener('push',function(e){
  var m={};try{m=e.data.json();}catch(x){}
  if(!m.title)return;
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(function(cs){
    var seen=cs.filter(function(c){return c.visibilityState==='visible'&&c.focused;});
    if(seen.length){seen[0].postMessage({nt:'push',msg:m});return;}
    return self.registration.showNotification(m.title,{body:m.body,tag:m.id,icon:'notif-192.png',badge:'badge-96.png',vibrate:[60,80,60],data:{tab:m.tab,game:m.game}});
  }));
});
self.addEventListener('notificationclick',function(e){
  var d=e.notification.data||{};e.notification.close();
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(function(cs){
    if(cs.length){cs[0].postMessage({nt:'open',tab:d.tab,game:d.game});return cs[0].focus();}
    return self.clients.openWindow('index.html#n='+(d.tab||'home')+(d.game?'.'+d.game:''));
  }));
});
