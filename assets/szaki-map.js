/*
  Szaki weboldal – az app térképének webes mása (2026-12-11).
  A tulajdonos kérése: "a terkep legyen ami az appba van vagod 1/1".

  Honnan jön: a csempék, a színszűrő, a jelölők, a saját helyzet pöttye és a
  pontozott útvonal-vonal szó szerint a szaki/src/components/map/
  szakiMapHtml.ts-ből; a felső sáv (bezárás, Térkép/Lista, saját helyzet), a
  Mind/Szakemberek/Munkák szűrő, az "A közeledben" kártyasor és a kiválasztott
  jelölő kártyája a szaki/app/map/index.tsx elrendezését követi.

  FONTOS: a térképen látható nevek, értékelések és árak PÉLDAADATOK – az
  oldal ezt a térkép mellett ki is írja. Valódi felhasználói adat nincs benne,
  és a látogató helyzetét sem kérjük el (a "saját helyzet" egy rögzített pont).
  A Leaflet a saját tárhelyről töltődik (vendor/leaflet), nem külső CDN-ről.
*/
(function () {
  var app = document.getElementById('mapApp');
  if (!app) return;

  var ME = [47.4979, 19.0540];
  var ITEMS = [
    { kind: 'professional', id: 'p1', name: 'Kovács Bence', initials: 'KB', cat: 'Villanyszerelő', rating: 4.9, reviews: 38, from: 9000, lat: 47.5046, lng: 19.0473 },
    { kind: 'professional', id: 'p2', name: 'Tóth Mária', initials: 'TM', cat: 'Festő, mázoló', rating: 4.8, reviews: 21, from: 7500, lat: 47.4912, lng: 19.0641 },
    { kind: 'professional', id: 'p3', name: 'Szabó Gergő', initials: 'SG', cat: 'Vízszerelő', rating: 5.0, reviews: 12, from: 10000, lat: 47.5011, lng: 19.0702 },
    { kind: 'professional', id: 'p4', name: 'Nagy Eszter', initials: 'NE', cat: 'Takarítás', rating: 4.7, reviews: 54, from: 4500, lat: 47.4895, lng: 19.0398 },
    { kind: 'professional', id: 'p5', name: 'Varga Dániel', initials: 'VD', cat: 'Burkoló', rating: 4.9, reviews: 17, from: 8000, lat: 47.5102, lng: 19.0611 },
    { kind: 'job', id: 'j1', name: 'Csaptelep cseréje a konyhában', min: 15000, max: 25000, lat: 47.4958, lng: 19.0719 },
    { kind: 'job', id: 'j2', name: 'Nappali festése, 28 m²', min: 90000, max: 140000, lat: 47.5059, lng: 19.0339 },
    { kind: 'job', id: 'j3', name: 'Három lámpa felszerelése', min: 12000, max: 20000, lat: 47.4868, lng: 19.0552 }
  ];

  var BRIEFCASE = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M9 6V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v1" stroke="#B2D5E5" stroke-width="2" stroke-linecap="round"/><rect x="3" y="6.5" width="18" height="13" rx="3" fill="#B2D5E5"/><rect x="3" y="11" width="18" height="2" fill="#0F1B2E" opacity=".55"/><rect x="10.5" y="10" width="3" height="4" rx="1" fill="#0F1B2E"/></svg>';
  var STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.8 5.9 6.4.9-4.6 4.5 1.1 6.4L12 17.4l-5.700 3.100 1.100-6.400L2.800 9.600l6.400-.900L12 2.800z"/></svg>';
  var TAG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.500 12.200V4.500a1 1 0 0 1 1-1h7.700l8.300 8.300a1 1 0 0 1 0 1.400l-7.300 7.300a1 1 0 0 1-1.400 0L3.500 12.200z"/><circle cx="8" cy="8" r="1.300"/></svg>';
  var CHEV = '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';

  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function huf(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' Ft'; }
  function range(d) { return huf(d.min).replace(' Ft', '') + '–' + huf(d.max); }
  function km(a, b) {
    var R = 6371, toR = Math.PI / 180, dLat = (b[0] - a[0]) * toR, dLng = (b[1] - a[1]) * toR;
    var x = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a[0] * toR) * Math.cos(b[0] * toR) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.sqrt(x));
  }
  // Ugyanaz a forma, mint az appban (src/utils/formatters.ts → formatDistance).
  function dist(v) { return v < 1 ? Math.round(v * 1000) + ' m' : v.toFixed(1).replace('.', ',') + ' km'; }
  ITEMS.forEach(function (d) { d.km = km(ME, [d.lat, d.lng]); });
  ITEMS.sort(function (a, b) { return a.km - b.km; });

  var el = {
    map: document.getElementById('szMap'), rail: document.getElementById('mRail'), list: document.getElementById('mList'),
    sheet: document.getElementById('mSheet'), state: document.getElementById('mState'), toast: document.getElementById('mToast')
  };
  var map = null, markers = {}, data = {}, selectedKey = null, routeLayers = [], filter = 'all', toastTimer = null;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function visible() { return ITEMS.filter(function (d) { return filter === 'all' || d.kind === filter; }); }
  function avatar(d, big) {
    return d.kind === 'professional'
      ? '<span class="m-ava' + (big ? ' big' : '') + '">' + esc(d.initials) + '</span>'
      : '<span class="m-ava job' + (big ? ' big' : '') + '">' + BRIEFCASE + '</span>';
  }
  function metaLine(d) {
    return d.kind === 'professional'
      ? '<span class="m-meta">' + STAR + '<strong>' + d.rating.toFixed(1).replace('.', ',') + '</strong>&nbsp;(' + d.reviews + ')&nbsp;·&nbsp;' + dist(d.km) + '</span>'
      : '<span class="m-meta">' + range(d) + '&nbsp;·&nbsp;' + dist(d.km) + '</span>';
  }
  function cardHtml(d, withChev) {
    return '<button type="button" class="m-card" data-key="' + d.kind + '_' + d.id + '">' + avatar(d) +
      '<div><b>' + esc(d.name) + '</b>' + (d.kind === 'professional' ? '<span class="m-cat">' + esc(d.cat) + '</span>' : '') + metaLine(d) + '</div>' + (withChev ? CHEV : '') + '</button>';
  }
  function renderLists() {
    var v = visible();
    var empty = filter === 'job' ? 'Jelenleg nincs nyitott munka a közeledben.' : 'Jelenleg nincs elérhető szakember a közeledben.';
    el.rail.innerHTML = v.map(function (d) { return cardHtml(d, false); }).join('');
    el.list.innerHTML = v.length ? v.map(function (d) { return cardHtml(d, true); }).join('') : '<p class="m-meta">' + empty + '</p>';
  }

  function pinHtml(d, isSel, delay) {
    var chip = '', face;
    if (d.kind === 'professional') {
      face = '<div class="sz-face">' + esc(d.initials) + '</div>';
      chip = '<div class="sz-chip">★ ' + d.rating.toFixed(1) + '</div>';
    } else {
      face = '<div class="sz-face">' + BRIEFCASE + '</div>';
    }
    return '<div class="sz-pin ' + (d.kind === 'job' ? 'sz-job' : 'sz-pro') + (isSel ? ' sel' : '') + '" style="animation-delay:' + delay + 'ms">' +
      (isSel ? '<div class="sz-pulse"></div>' : '') + face + chip + '</div>';
  }
  function iconFor(d, isSel, delay) { return L.divIcon({ className: '', html: pinHtml(d, isSel, delay), iconSize: [40, 40], iconAnchor: [20, 20] }); }

  function setMarkers() {
    Object.keys(markers).forEach(function (k) { map.removeLayer(markers[k]); });
    markers = {}; data = {};
    visible().forEach(function (d, i) {
      var key = d.kind + '_' + d.id;
      var m = L.marker([d.lat, d.lng], { icon: iconFor(d, key === selectedKey, Math.min(i * 35, 600)), riseOnHover: true, keyboard: true, title: d.name, alt: d.name }).addTo(map);
      m.on('click', function (ev) { if (ev && ev.originalEvent) L.DomEvent.stopPropagation(ev); select(key); });
      m.on('keypress', function (ev) { if (ev.originalEvent && (ev.originalEvent.key === 'Enter' || ev.originalEvent.key === ' ')) select(key); });
      markers[key] = m; data[key] = d;
    });
    if (selectedKey && !markers[selectedKey]) clearSelection();
  }
  function clearRoute() { routeLayers.forEach(function (l) { map.removeLayer(l); }); routeLayers = []; }
  function drawRoute(to) {
    clearRoute();
    var pts = [ME, to];
    routeLayers.push(L.polyline(pts, { color: '#3B92BA', weight: 10, opacity: .22, lineCap: 'round', interactive: false }).addTo(map));
    routeLayers.push(L.polyline(pts, { color: '#B2D5E5', weight: 4, opacity: .95, lineCap: 'round', className: 'sz-route', interactive: false }).addTo(map));
  }
  function fillSheet(d) {
    var isPro = d.kind === 'professional';
    el.sheet.innerHTML =
      '<div class="head">' + avatar(d, true) +
        '<div class="who2"><b' + (isPro ? '' : ' class="wrap2"') + '>' + esc(d.name) + '</b>' + (isPro ? '<span class="m-cat">' + esc(d.cat) + '</span>' + metaLine(d) : '<span class="m-meta">' + dist(d.km) + '</span>') + '</div>' +
        '<button type="button" class="m-x" data-act="close" aria-label="Bezárás"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>' +
      '</div>' +
      '<span class="m-price">' + TAG + (isPro ? huf(d.from) + '-tól' : range(d)) + '</span>' +
      '<div class="m-actions">' +
        '<button type="button" class="sec" data-act="route"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.500 3.500L3.500 10.500l7 2.500 2.500 7 7.500-16.500z"/></svg>Útvonal</button>' +
        '<button type="button" class="pri" data-act="open">' + (isPro ? 'Profil megtekintése' : 'Munka megtekintése') + '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button>' +
      '</div>';
  }
  function select(key) {
    if (!map || !markers[key]) return;
    if (app.classList.contains('is-list')) setMode('map');
    var prev = selectedKey;
    selectedKey = key;
    if (prev && markers[prev] && data[prev]) { markers[prev].setIcon(iconFor(data[prev], false, 0)); markers[prev].setZIndexOffset(0); }
    var m = markers[key];
    m.setIcon(iconFor(data[key], true, 0));
    m.setZIndexOffset(1000);
    var to = m.getLatLng();
    drawRoute(to);
    fillSheet(data[key]);
    app.classList.add('has-sel');
    // Ugyanaz a ráközelítés, mint az appban – a kitöltés a kisebb kerethez igazítva,
    // hogy a lenti kártya ne takarja ki a jelölőt.
    map.flyToBounds(L.latLngBounds([ME, to]), { paddingTopLeft: [44, 160], paddingBottomRight: [44, 200], maxZoom: 15.5, duration: reduce ? 0 : .7, animate: !reduce });
  }
  function clearSelection() {
    if (selectedKey && markers[selectedKey] && data[selectedKey]) { markers[selectedKey].setIcon(iconFor(data[selectedKey], false, 0)); markers[selectedKey].setZIndexOffset(0); }
    selectedKey = null;
    if (map) clearRoute();
    app.classList.remove('has-sel');
  }
  function setMode(mode) {
    app.classList.toggle('is-list', mode === 'list');
    [].forEach.call(app.querySelectorAll('.m-seg button'), function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-mode') === mode ? 'true' : 'false'); });
    if (mode === 'map' && map) setTimeout(function () { map.invalidateSize(); }, 0);
  }
  function toast(text) {
    el.toast.textContent = text;
    el.toast.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.classList.remove('on'); }, 2600);
  }
  function showState(kind) {
    if (!kind) { el.state.hidden = true; return; }
    el.state.hidden = false;
    el.state.innerHTML = kind === 'loading'
      ? '<strong>Térkép betöltése…</strong>'
      : '<strong>Nem sikerült betölteni a térképet</strong><span>Ellenőrizd az internetkapcsolatot, majd próbáld újra.</span><button type="button" data-act="retry">Újrapróbálás</button>';
  }

  function start() {
    if (map) return;
    if (typeof window.L === 'undefined') { showState('error'); return; }
    showState('loading');
    try {
      map = L.map(el.map, {
        zoomControl: false, attributionControl: true, zoomSnap: 0.25, scrollWheelZoom: false,
        // Érintőképernyőn az egyujjas húzás az oldalt görgeti, nem a térképet (kétujjas nagyítás marad).
        dragging: !L.Browser.mobile, keyboard: false
      }).setView(ME, 13.25);
      map.attributionControl.setPrefix('');
      var loaded = false, errors = 0;
      var base = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', { maxZoom: 16, className: 'szaki-base', attribution: 'Esri' }).addTo(map);
      L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}', { maxZoom: 16, className: 'szaki-labels', pane: 'overlayPane' }).addTo(map);
      base.on('tileload', function () { if (!loaded) { loaded = true; showState(null); } });
      base.on('tileerror', function () { errors++; if (!loaded && errors >= 4) showState('error'); });
      setTimeout(function () { if (!loaded) showState('error'); }, 12000);
      L.marker(ME, { icon: L.divIcon({ className: '', html: '<div class="sz-me"><b></b><i></i></div>', iconSize: [18, 18], iconAnchor: [9, 9] }), zIndexOffset: 900, interactive: false, keyboard: false }).addTo(map);
      setMarkers();
      map.on('click', clearSelection);
    } catch (err) { map = null; showState('error'); }
  }

  app.addEventListener('click', function (e) {
    var t = e.target.closest('button'); if (!t) return;
    var act = t.getAttribute('data-act');
    if (t.hasAttribute('data-mode')) { setMode(t.getAttribute('data-mode')); return; }
    if (t.hasAttribute('data-filter')) {
      filter = t.getAttribute('data-filter');
      [].forEach.call(app.querySelectorAll('.m-filters button'), function (b) { b.setAttribute('aria-pressed', b === t ? 'true' : 'false'); });
      renderLists(); if (map) setMarkers();
      return;
    }
    if (t.classList.contains('m-card')) { select(t.getAttribute('data-key')); return; }
    if (act === 'close') clearSelection();
    else if (act === 'locate') { clearSelection(); if (map) map.flyTo(ME, 14.5, { duration: reduce ? 0 : .8, animate: !reduce }); }
    else if (act === 'route') toast('Az appban ez a gomb útvonaltervezést indít a kiválasztott helyre.');
    else if (act === 'open') toast('Az appban innen nyílik a teljes profil, illetve a munka adatlapja.');
    else if (act === 'x') toast('Az appban ez a gomb bezárja a térképet.');
    else if (act === 'retry') { if (map) { map.remove(); map = null; markers = {}; data = {}; routeLayers = []; selectedKey = null; app.classList.remove('has-sel'); } start(); }
  });

  renderLists();
  // A térkép (és a csempék) csak akkor töltődnek, amikor a látogató odaér.
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) { if (entries[0].isIntersecting) { io.disconnect(); start(); } }, { rootMargin: '300px 0px' });
    io.observe(app);
  } else start();
})();
