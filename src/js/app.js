// ══════════════════════════════════════
//  공공주도 해상풍력 정보지도 - Main App
// ══════════════════════════════════════

// ── MAP INIT ──
const map = L.map('map', {
  center: [34.8, 127.0],
  zoom: 7,
  zoomControl: false,
  minZoom: 6,
  maxZoom: 16,
});

L.control.zoom({ position: 'bottomleft' }).addTo(map);

// ── BASE TILES ──
const osmTile = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution: '© OpenStreetMap contributors',
  maxZoom: 18,
});

const cartoDark = L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
  attribution: '© CARTO',
  maxZoom: 18,
});

const cartoLight = L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
  attribution: '© CARTO',
  maxZoom: 18,
});

// Default
cartoLight.addTo(map);

// ── STATE ──
let projectsData = [];
const layerGroups = {
  markers: { group: L.layerGroup().addTo(map), active: true },
  fishing: { group: L.layerGroup(), active: false },
  route: { group: L.layerGroup(), active: false },
  setback: { group: L.layerGroup(), active: false },
};

// ── LOAD DATA ──
async function loadData() {
  try {
    const [projRes, fishRes, routeRes] = await Promise.all([
      fetch('data/projects.json'),
      fetch('data/fishing-zones.geojson'),
      fetch('data/ship-routes.geojson'),
    ]);

    projectsData = await projRes.json();
    const fishingData = await fishRes.json();
    const routeData = await routeRes.json();

    renderMarkers(projectsData);
    renderFishingZones(fishingData);
    renderShipRoutes(routeData);
    renderSetbackLines();
    updateHeaderStats();
  } catch (err) {
    console.error('데이터 로드 실패:', err);
  }
}

// ── RENDER MARKERS ──
function renderMarkers(projects) {
  layerGroups.markers.group.clearLayers();

  projects.forEach((p) => {
    const markerClass = p.operating ? 'wind-marker operating' : p.id === 'ulsan' ? 'wind-marker floating' : 'wind-marker';

    const icon = L.divIcon({
      html: `<div class="${markerClass}">⚡</div>`,
      className: '',
      iconSize: [32, 32],
      iconAnchor: [16, 16],
      popupAnchor: [0, -18],
    });

    const marker = L.marker([p.lat, p.lng], { icon }).addTo(layerGroups.markers.group);

    const popupHtml = `
      <div class="popup-mini">
        <div class="popup-mini-name">${p.name}</div>
        <div class="popup-mini-status">📍 ${p.location} · ${p.status}</div>
        <div class="popup-mini-capacity">⚡ ${p.capacity}</div>
        <button class="popup-mini-btn" onclick="openInfoPanel('${p.id}')">상세 정보 보기 →</button>
      </div>
    `;

    marker.bindPopup(popupHtml, { maxWidth: 260, closeButton: true });
  });
}

// ── RENDER FISHING ZONES ──
function renderFishingZones(geojson) {
  const layer = L.geoJSON(geojson, {
    style: {
      color: '#FF8F00',
      weight: 2,
      fillColor: '#FF8F00',
      fillOpacity: 0.12,
      dashArray: '6,4',
    },
    onEachFeature: (feature, layer) => {
      const p = feature.properties;
      layer.bindTooltip(`<b>${p.name}</b><br>${p.type}${p.area_km2 ? ' · ' + p.area_km2 + ' km²' : ''}`, {
        sticky: true,
      });
    },
  });
  layerGroups.fishing.group.addLayer(layer);
}

// ── RENDER SHIP ROUTES ──
function renderShipRoutes(geojson) {
  const layer = L.geoJSON(geojson, {
    style: (feature) => ({
      color: '#E53935',
      weight: feature.properties.traffic === 'high' ? 3 : 2,
      opacity: feature.properties.traffic === 'high' ? 0.7 : 0.45,
      dashArray: '10,8',
    }),
    onEachFeature: (feature, layer) => {
      layer.bindTooltip(`<b>${feature.properties.name}</b><br>${feature.properties.type}`, { sticky: true });
    },
  });
  layerGroups.route.group.addLayer(layer);
}

// ── RENDER SETBACK LINES ──
function renderSetbackLines() {
  const coastPoints = [
    [37.00, 126.50], [36.50, 126.30], [35.95, 126.50], [35.70, 126.35],
    [35.40, 126.20], [35.10, 126.10], [34.80, 126.05], [34.50, 126.30],
    [34.30, 126.55], [34.15, 126.70], [34.05, 126.90], [33.95, 127.10],
    [33.50, 126.55], [33.25, 126.20],
  ];

  const makeOffsetLine = (pts, offset) => pts.map((p) => [p[1] - offset, p[0]]);

  const setback10 = makeOffsetLine(coastPoints, 0.09);
  const setback30 = makeOffsetLine(coastPoints, 0.27);

  const geojson = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { name: '해안선 기준 10km', distance: '10km' },
        geometry: { type: 'LineString', coordinates: setback10 },
      },
      {
        type: 'Feature',
        properties: { name: '해안선 기준 30km', distance: '30km' },
        geometry: { type: 'LineString', coordinates: setback30 },
      },
    ],
  };

  const layer = L.geoJSON(geojson, {
    style: (feature) => ({
      color: '#7B1FA2',
      weight: feature.properties.distance === '10km' ? 2.5 : 2,
      opacity: feature.properties.distance === '10km' ? 0.6 : 0.3,
      dashArray: '6,6',
    }),
    onEachFeature: (feature, layer) => {
      layer.bindTooltip(`<b>${feature.properties.name}</b>`, { sticky: true });
    },
  });

  layerGroups.setback.group.addLayer(layer);
}

// ── HEADER STATS ──
function updateHeaderStats() {
  const total = projectsData.length;
  const totalCapacity = projectsData.reduce((sum, p) => {
    const num = parseFloat(p.capacity.replace(/,/g, ''));
    return sum + (isNaN(num) ? 0 : num);
  }, 0);
  const operating = projectsData.filter((p) => p.operating).length;

  document.getElementById('stat-projects').textContent = total;
  document.getElementById('stat-capacity').textContent = totalCapacity.toLocaleString();
  document.getElementById('stat-operating').textContent = operating;
}

// ── LAYER TOGGLE ──
function toggleLayer(name) {
  const l = layerGroups[name];
  l.active = !l.active;

  const toggle = document.getElementById('toggle-' + name);
  if (toggle) toggle.classList.toggle('active', l.active);

  if (l.active) {
    map.addLayer(l.group);
  } else {
    map.removeLayer(l.group);
  }
}

// ── PANEL TOGGLE ──
function togglePanel() {
  const panel = document.getElementById('layerPanel');
  const btn = document.getElementById('panelToggleBtn');
  panel.classList.toggle('collapsed');
  btn.classList.toggle('visible', panel.classList.contains('collapsed'));
}

// ── INFO PANEL ──
function openInfoPanel(projectId) {
  const p = projectsData.find((x) => x.id === projectId);
  if (!p) return;

  map.closePopup();

  document.getElementById('info-status').textContent = p.status;
  document.getElementById('info-name').textContent = p.name;
  document.getElementById('info-location').textContent = p.location;
  document.getElementById('info-capacity').textContent = p.capacity;
  document.getElementById('info-turbines').textContent = p.turbines;
  document.getElementById('info-area').textContent = p.area;
  document.getElementById('info-year').textContent = p.year;
  document.getElementById('info-developer').textContent = p.developer || '-';
  document.getElementById('info-depth').textContent = p.depth || '-';
  document.getElementById('info-distance').textContent = p.distance || '-';

  // 인근 어업권 충돌 여부 (샘플)
  const conflictEl = document.getElementById('info-conflict');
  if (['sinan', 'seonamhae', 'wando'].includes(p.id)) {
    conflictEl.style.display = 'block';
    const texts = {
      sinan: '신안군 양식어업구역(12.5km²)과 일부 중첩 구간이 존재합니다. 어업권 보상 협의가 진행 중입니다.',
      seonamhae: '부안군 정치망어업구역(5.7km²)과 인접하여 조업 영향 분석이 필요합니다.',
      wando: '완도군 정치망어업구역(6.2km²)과 일부 중첩이 확인되었습니다.',
    };
    document.getElementById('info-conflict-text').textContent = texts[p.id];
  } else {
    conflictEl.style.display = 'none';
  }

  document.getElementById('infoPanel').classList.add('open');

  // 지도 이동
  map.flyTo([p.lat, p.lng], 10, { duration: 0.8 });
}

function closeInfoPanel() {
  document.getElementById('infoPanel').classList.remove('open');
}

// ── SEARCH ──
function handleSearch(e) {
  const query = e.target.value.toLowerCase().trim();
  const resultsEl = document.getElementById('searchResults');

  if (!query) {
    resultsEl.classList.remove('visible');
    return;
  }

  const matches = projectsData.filter(
    (p) =>
      p.name.toLowerCase().includes(query) ||
      p.location.toLowerCase().includes(query) ||
      p.status.includes(query)
  );

  if (matches.length === 0) {
    resultsEl.classList.remove('visible');
    return;
  }

  resultsEl.innerHTML = matches
    .map(
      (p) => `
    <div class="search-result-item" onclick="openInfoPanel('${p.id}'); document.getElementById('searchResults').classList.remove('visible'); document.getElementById('searchInput').value = '';">
      <div class="search-result-name">${p.name}</div>
      <div class="search-result-meta">${p.location} · ${p.status} · ${p.capacity}</div>
    </div>
  `
    )
    .join('');

  resultsEl.classList.add('visible');
}

// ── INIT ──
loadData();

// Close search results on outside click
document.addEventListener('click', (e) => {
  if (!e.target.closest('.search-bar')) {
    document.getElementById('searchResults').classList.remove('visible');
  }
});
