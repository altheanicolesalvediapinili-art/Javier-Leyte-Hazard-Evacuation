const javierCenter = [10.7780, 124.9450];
const map = L.map("map").setView(javierCenter, 12);

const topoLayer = L.tileLayer(
  "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
  { maxZoom: 17, attribution: "OpenTopoMap (CC-BY-SA)" }
).addTo(map);

const osmLayer = L.tileLayer(
  "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
  { maxZoom: 19, attribution: "OpenStreetMap contributors" }
);

const satLayer = L.tileLayer(
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
  { maxZoom: 19, attribution: "Tiles Esri" }
);

L.control.layers(
  { "Topographic Terrain": topoLayer, "Street Map": osmLayer, "Satellite Imagery": satLayer },
  null,
  { position: "topright" }
).addTo(map);

const GEOJSON_URL = "https://raw.githubusercontent.com/altheanicolesalvediapinili-art/Javier-Leyte-Hazard-Evacuation/refs/heads/main/javier_leyte.geojson";
const CSV_URL = "https://raw.githubusercontent.com/altheanicolesalvediapinili-art/Javier-Leyte-Hazard-Evacuation/refs/heads/main/javier_leyte.csv";

function createMinimalIcon(strokeHex, fillRgba, shapeClass, size, showCoreDot, doubleRing) {
  const el = document.createElement("div");
  el.className = "min-pin " + shapeClass;
  el.style.width = size + "px";
  el.style.height = size + "px";
  el.style.border = "2.5px solid " + strokeHex;
  el.style.backgroundColor = fillRgba;

  if (doubleRing) {
    el.style.boxShadow = "0 0 0 2.5px rgba(255,255,255,0.9), 0 0 0 4.5px " + strokeHex;
  } else {
    el.style.boxShadow = "0 2px 6px rgba(15, 23, 42, 0.25)";
  }

  if (showCoreDot) {
    const core = document.createElement("span");
    core.className = "pin-dot-core";
    core.style.backgroundColor = strokeHex;
    el.appendChild(core);
  }

  return L.divIcon({
    className: "",
    html: el,
    iconSize: L.point(size, size),
    iconAnchor: L.point(size / 2, size / 2),
    popupAnchor: L.point(0, -size / 2)
  });
}

function buildPopup(badgeBg, badgeLabel, title, brgy, lat, lng, nearestText, details) {
  const box = document.createElement("div");
  box.className = "popup-box";

  const badge = document.createElement("span");
  badge.className = "popup-badge";
  badge.style.backgroundColor = badgeBg;
  badge.textContent = badgeLabel;
  box.appendChild(badge);

  const h3 = document.createElement("h3");
  h3.textContent = title;
  box.appendChild(h3);

  const p1 = document.createElement("p");
  p1.textContent = "Barangay: " + brgy + ", Javier, Leyte";
  box.appendChild(p1);

  const p2 = document.createElement("p");
  p2.textContent = "Coordinates: " + lat.toFixed(5) + "° N, " + lng.toFixed(5) + "° E";
  box.appendChild(p2);

  if (nearestText) {
    const pNear = document.createElement("div");
    pNear.className = "popup-nearest";
    pNear.textContent = "Nearest Evacuation: " + nearestText;
    box.appendChild(pNear);
  }

  const p3 = document.createElement("p");
  p3.textContent = "Details: " + details;
  box.appendChild(p3);

  return box;
}

function getRiskPalette(risk) {
  if (risk === "High") return { hex: "#dc2626", rgba: "rgba(220, 38, 38, 0.24)" };
  if (risk === "Moderate") return { hex: "#d97706", rgba: "rgba(217, 119, 6, 0.24)" };
  if (risk === "Low") return { hex: "#0284c7", rgba: "rgba(2, 132, 199, 0.24)" };
  if (risk === "Safe") return { hex: "#059669", rgba: "rgba(5, 150, 105, 0.24)" };
  return { hex: "#7c3aed", rgba: "rgba(124, 58, 237, 0.24)" };
}

function getMarkerVisual(props) {
  const pal = getRiskPalette(props.Risk_or_Status);
  if (props.Category === "Municipal Compound") {
    const isNew = props.Subcategory && props.Subcategory.indexOf("New") !== -1;
    return createMinimalIcon("#7c3aed", isNew ? "rgba(124, 58, 237, 0.24)" : "rgba(124, 58, 237, 0.20)", "pin-hub", isNew ? 24 : 22, true, isNew);
  }
  if (props.Category === "Flood") {
    return createMinimalIcon(pal.hex, pal.rgba, "pin-flood", 22, true, false);
  }
  if (props.Category === "Landslide") {
    return createMinimalIcon(pal.hex, pal.rgba, "pin-landslide", 18, true, false);
  }
  if (props.Subcategory === "Primary Municipal Hub") {
    return createMinimalIcon("#059669", "rgba(5, 150, 105, 0.28)", "pin-hub", 24, true, true);
  }
  return createMinimalIcon("#059669", "rgba(5, 150, 105, 0.22)", "pin-evac", 20, true, false);
}

const compoundLayer = L.layerGroup().addTo(map);
const markersLayer = L.layerGroup().addTo(map);
let loadedFeatures = [];

function renderCompoundMarkers() {
  compoundLayer.clearLayers();
  const compoundItems = loadedFeatures.filter(function(f) {
    return f.properties.Category === "Municipal Compound";
  });

  L.geoJSON(compoundItems, {
    pointToLayer: function(feature, latlng) {
      return L.marker(latlng, { icon: getMarkerVisual(feature.properties) });
    },
    onEachFeature: function(feature, layer) {
      const p = feature.properties;
      const coords = feature.geometry.coordinates;
      layer.bindPopup(
        buildPopup(
          "#7c3aed",
          p.Subcategory || p.Category,
          p.Name,
          p.Barangay,
          coords[1],
          coords[0],
          "",
          p.Capacity_or_Notes
        )
      );
    }
  }).addTo(compoundLayer);
}

function updateMap() {
  markersLayer.clearLayers();
  const listEl = document.getElementById("feature-list");
  listEl.innerHTML = "";

  const checkedCats = Array.from(document.querySelectorAll(".layer-filter:checked")).map(function(c) {
    return c.value;
  });
  const riskVal = document.getElementById("risk-filter").value;

  const filtered = loadedFeatures.filter(function(f) {
    const p = f.properties;
    if (p.Category === "Municipal Compound") return false;
    const catOk = checkedCats.indexOf(p.Category) !== -1;
    const riskOk = riskVal === "ALL" || p.Risk_or_Status === riskVal;
    return catOk && riskOk;
  });

  document.getElementById("feature-count").textContent = filtered.length;

  L.geoJSON(filtered, {
    pointToLayer: function(feature, latlng) {
      return L.marker(latlng, { icon: getMarkerVisual(feature.properties) });
    },
    onEachFeature: function(feature, layer) {
      const p = feature.properties;
      const coords = feature.geometry.coordinates;
      const pal = getRiskPalette(p.Risk_or_Status);

      layer.bindPopup(
        buildPopup(
          pal.hex,
          p.Category + " \u2022 " + p.Risk_or_Status,
          p.Name,
          p.Barangay,
          coords[1],
          coords[0],
          p.Nearest_Evacuation || "",
          p.Capacity_or_Notes
        )
      );

      const li = document.createElement("li");
      li.style.borderLeftColor = pal.hex;

      const titleEl = document.createElement("strong");
      titleEl.textContent = p.Name;
      li.appendChild(titleEl);

      const subEl = document.createElement("small");
      subEl.textContent = p.Category + " (" + p.Risk_or_Status + ") \u2022 Brgy. " + p.Barangay;
      li.appendChild(subEl);

      li.addEventListener("click", function() {
        map.flyTo([coords[1], coords[0]], 15, { duration: 0.8 });
        layer.openPopup();
      });

      listEl.appendChild(li);
    }
  }).addTo(markersLayer);
}

// Fetch live GeoJSON from your GitHub repository
fetch(GEOJSON_URL)
  .then(function(response) {
    if (!response.ok) throw new Error("HTTP " + response.status);
    return response.json();
  })
  .then(function(geojsonData) {
    loadedFeatures = geojsonData.features || [];
    renderCompoundMarkers();
    updateMap();
  })
  .catch(function(err) {
    console.error("Failed to load GeoJSON from GitHub:", err);
  });

document.querySelectorAll(".layer-filter").forEach(function(cb) {
  cb.addEventListener("change", updateMap);
});

document.getElementById("risk-filter").addEventListener("change", updateMap);

document.getElementById("btn-reset-view").addEventListener("click", function() {
  map.flyTo(javierCenter, 12, { duration: 0.8 });
});
