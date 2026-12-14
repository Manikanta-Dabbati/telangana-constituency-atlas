"use strict";
(() => {
  const $ = id => document.getElementById(id);
  const ns = "http://www.w3.org/2000/svg";
  const icon = name => '<svg aria-hidden="true"><use href="#i-' + name + '"/></svg>';
  const G = globalThis.AtlasGeo;
  if (!G || !globalThis.TG_DISTRICTS || !globalThis.TG_ASSEMBLY || !globalThis.TG_PLACES || !globalThis.AtlasAdmin || !globalThis.TG_CENSUS || !globalThis.TG_SCENARIO || !globalThis.TG_PARLIAMENT || !globalThis.TG_MP_SCENARIO || !globalThis.TG_MP_GROUPED) {
    $("map-status").textContent = "Map data could not load. Reload to try again.";
    return;
  }
  const districts = G.makeAreas(TG_DISTRICTS, "District");
  const assembly = G.makeAreas(TG_ASSEMBLY, "Assembly");
  const proposals = G.makeAreas(TG_SCENARIO, "Proposal");
  const parliament = G.makeAreas(TG_PARLIAMENT, "Parliament");
  const mpProposals = G.makeAreas(TG_MP_SCENARIO, "MP proposal");
  const groupedProposals = G.makeAreas(TG_MP_GROUPED, "Grouped MP");
  const ghmcWards = G.makeAreas(globalThis.TG_GHMC_WARDS || { features: [] }, "GHMC ward");
  const villagePins = globalThis.TG_VILLAGE_PINS || {};
  const mpBaseline = new Map(TG_MP_SCENARIO.allocation.map(parent => [parent.id, parent]));
  const withMpSource = id => mpProposals.filter(proposal => proposal.parentPortions.some(portion => portion.id === id));
  const mpSourceNames = item => (item.parentPortions || []).map(portion => mpBaseline.get(portion.id).en);
  const mpDeviations = mpProposals.map(item => 100 * (item.population / TG_MP_SCENARIO.target - 1));
  const deviationText = value => (value > 0 ? "+" : "") + value.toFixed(1) + "%";
  const parliamentOn = $("parliament");
  const seatViews = {
    scenario: { areas: proposals, concept: true, title: "179-seat MLA proposal", target: TG_SCENARIO.target },
    parliament: { areas: parliament, concept: false, title: "Current 17 MP constituencies (2024)" },
    "mp-scenario": { areas: mpProposals, concept: true, title: "26-seat MP proposal (from 119 MLAs)", target: TG_MP_SCENARIO.target },
    "mp-grouped": { areas: groupedProposals, concept: true, title: "26-seat MP proposal (from 179 MLAs)", target: TG_MP_GROUPED.target }
  };
  const modeMeta = {
    atlas: { label: "Boundaries", tag: "Official" },
    census: { label: "2011 Census", tag: "Census" },
    parliament: { label: "17 MP Seats", tag: "2024 Map" },
    scenario: { label: "179 MLA Plan", tag: "Proposed" },
    "mp-scenario": { label: "26 MPs (119)", tag: "Proposed" },
    "mp-grouped": { label: "26 MPs (179)", tag: "Proposed" }
  };
  const kindDisplay = kind => ({
    Proposal: "Proposed MLA seat",
    "MP proposal": "Proposed MP seat (119-seg)",
    "Grouped MP": "Proposed MP seat (179-MLA)",
    Parliament: "Current MP constituency",
    Assembly: "Current MLA constituency"
  }[kind] || kind || "Map point");
  const viewForSeat = { Proposal: "scenario", Parliament: "parliament", "MP proposal": "mp-scenario", "Grouped MP": "mp-grouped" };
  const mode = $("map-mode"), metric = $("census-metric");
  const inNumber = value => value.toLocaleString("en-IN");
  const seatNumber = item => {
    if (item.kind === "Grouped MP") return "GMP-" + String(item.id).padStart(2, "0");
    if (item.kind === "MP proposal") return "MP-" + String(item.id).padStart(2, "0");
    return String(item.id).padStart(item.kind === "Parliament" ? 2 : 3, "0");
  };
  const radians = Math.PI / 180;
  const ringArea = ring => Math.abs(ring.slice(1).reduce((sum, [lon, lat], i) => {
    const [prevLon, prevLat] = ring[i];
    return sum + (lon - prevLon) * radians * (Math.sin(lat * radians) + Math.sin(prevLat * radians));
  }, 0)) * 6371 ** 2 / 2;
  const geometryAreaKm2 = geometry => {
    if (!geometry) return 0;
    const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
    return polygons.reduce((sum, [outer, ...holes]) => sum + ringArea(outer) - holes.reduce((n, h) => n + ringArea(h), 0), 0);
  };
  const censusStats = new Map(districts.map(item => {
    const area = geometryAreaKm2(item.geometry);
    const stats = TG_CENSUS[item.en];
    const demo = globalThis.TG_DEMOGRAPHY?.[item.en] || {};
    return [item.en, { ...stats, ...demo, density: stats.population / area }];
  }));
  const censusPalette = ["#e5edf5", "#b6d3e9", "#7eafd3", "#528bbb", "#316392", "#214765"];
  const censusMeasures = {
    population: { title: "2011 population", thresholds: [500000, 800000, 1100000, 1600000, 2500000], value: d => d.population, format: inNumber },
    density: { title: "2011 residents per km² (mapped area)", thresholds: [140, 220, 320, 500, 1000], value: d => d.density, format: x => inNumber(Math.round(x)) },
    literacy: { title: "2011 literacy rate", thresholds: [55, 60, 65, 70, 80], value: d => d.literacy, format: x => x.toFixed(1) + "%" },
    urban: { title: "2011 urban population share", thresholds: [10, 20, 30, 45, 65], value: d => 100 * d.urban / d.population, format: x => x.toFixed(1) + "%" },
    sc: { title: "2011 Scheduled Castes (SC) share", thresholds: [12, 15, 18, 20, 22], value: d => d.pop2021abs ? 100 * d.sc / d.pop2021abs : 0, format: x => x.toFixed(1) + "%" },
    st: { title: "2011 Scheduled Tribes (ST) share", thresholds: [3, 7, 12, 18, 28], value: d => d.pop2021abs ? 100 * d.st / d.pop2021abs : 0, format: x => x.toFixed(1) + "%" },
    sexRatio: { title: "2011 sex ratio (females per 1,000 males)", thresholds: [965, 985, 1000, 1015, 1030], value: d => d.sexRatio || 0, format: x => String(Math.round(x)) }
  };
  const places = TG_PLACES.map(p => ({ ...p, coord: [p.lon, p.lat] }));
  const admin = globalThis.AtlasAdmin;
  const all = [...places, ...districts, ...assembly, ...proposals, ...parliament, ...mpProposals, ...groupedProposals, ...ghmcWards, ...admin.mandals.values(), ...admin.villages];
  const nameKey = name => (name || "").normalize().toLowerCase();
  const searchIndex = all.map(item => ({
    item, english: nameKey(item.en), telugu: nameKey(item.te),
    context: nameKey([item.mandal?.en, item.district, item.full, ...mpSourceNames(item)].filter(Boolean).join(" ")),
    code: item.kind === "Proposal" ? "p" + seatNumber(item) : ["MP proposal", "Grouped MP"].includes(item.kind) ? nameKey(seatNumber(item)) :
      item.kind === "Parliament" ? "ls" + seatNumber(item) : item.kind === "GHMC ward" ? "ward " + item.id : String(item.lgd || item.id || "")
  }));
  const mandalOn = $("mandal"), villageOn = $("village"), wardOn = $("ward"), osmOn = $("osm");
  const adminStyles = {
    Mandal: { group: "mandals", minZoom: 2.2, labels: 3.3, input: mandalOn, stroke: "#98612f", fill: "#e3bb78" },
    Village: { group: "villages", minZoom: 8, labels: 10, input: villageOn, stroke: "#3b746c", fill: "#88bdb0" }
  };
  const renderedAdmin = { Mandal: new Map(), Village: new Map() };
  const adminVisible = { Mandal: [], Village: [] };
  const neighbors = [
    { en: "Maharashtra", te: "మహారాష్ట్ర", coord: [77.9, 19.58] },
    { en: "Karnataka", te: "కర్ణాటక", coord: [76.85, 17.25] },
    { en: "Chhattisgarh", te: "ఛత్తీస్‌గఢ్", coord: [81.37, 18.95] },
    { en: "Andhra Pradesh", te: "ఆంధ్ర ప్రదేశ్", coord: [80.32, 16.43] }
  ];
  const districtOn = $("district"), assemblyOn = $("assembly"), view = $("view");
  const districtBox = districts.reduce((b, a) => [Math.min(b[0], a.bounds[0]), Math.min(b[1], a.bounds[1]), Math.max(b[2], a.bounds[2]), Math.max(b[3], a.bounds[3])], [Infinity, Infinity, -Infinity, -Infinity]);
  let width = 1, height = 1, base = 1, zoom = 1, center = [0, 0], selection = null, drawId = 0, animId = 0, labelHits = [], seatShading = "region", hoverItem = null, livePos = null, geoWatchId = null, geoStatusMsg = "", isolatedItem = null;
  const nodes = new Map(), pathItem = new WeakMap(), coarse = .24;
  const palette = ["#ccd9b8", "#e7d2b6", "#c1d9d8", "#dbd1df", "#eadfae", "#c4d6c4", "#e4c9bf", "#c8d6e1"];
  const proposalShades = ["#dcd0e4", "#d4e3bc", "#f0d8b3", "#c4dce4", "#edd4d0", "#d7e1d6", "#eee4ba"];
  const mpShades = ["#cce8e3", "#e5e4bf", "#cadbe8", "#dce5c9", "#dfd6e8"];
  const colors = [];
  for (const item of districts) {
    const near = districts.slice(0, item.index).sort((a, b) => distance(a.coord, item.coord) - distance(b.coord, item.coord)).slice(0, 5);
    let c = item.index % palette.length;
    while (near.some(other => colors[other.index] === c)) c = (c + 1) % palette.length;
    colors.push(c);
  }
  function distance(a, b) { return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2; }
  function pathNode(parent, g, attrs, tol = coarse, item = null) {
    const p = document.createElementNS(ns, "path");
    p.setAttribute("d", G.path(g, tol));
    p.setAttribute("fill-rule", "evenodd");
    for (const [k, v] of Object.entries(attrs)) p.setAttribute(k, v);
    if (item) pathItem.set(p, item);
    $(parent).append(p);
    return p;
  }
  for (const feature of globalThis.TG_CONTEXT?.features || []) {
    const k = feature.properties.kind;
    const parent = k === "border" ? "land" : "water";
    const attr = k === "border" ? { fill: "none", stroke: "#b9bcb0", "stroke-width": 1.1, "stroke-dasharray": "4 3" } :
      { fill: k === "lake" ? "#a9ced2" : "none", stroke: "#89b6be", "stroke-width": k === "lake" ? 1 : 1.45, opacity: .85 };
    pathNode(parent, feature.geometry, attr, .07);
  }
  districts.forEach(item => {
    const p = pathNode("land", item.geometry, { fill: palette[colors[item.index]], stroke: "#819078", "stroke-width": .65 }, coarse, item);
    p.id = "district-" + item.index;
    const outline = pathNode("edges", item.geometry, { fill: "none", stroke: "#66775f", "stroke-width": 1.05 });
    nodes.set(item, { p, outline, quality: 0 });
  });
  assembly.forEach(item => {
    const p = pathNode("seats", item.geometry, { fill: "#dfd3e2", "fill-opacity": 0, stroke: "#785c80", "stroke-width": 1, "stroke-dasharray": "3 2" }, coarse, item);
    nodes.set(item, { p, quality: 0 });
  });
  const proposalPaths = proposals.map(item =>
    pathNode("proposals", item.geometry, { fill: proposalShades[item.index % proposalShades.length], stroke: "#655569", "stroke-width": .95 }, 0, item)
  );
  const parliamentPaths = parliament.map(item => pathNode("parliament-areas", item.geometry, {
    fill: ["#d1dee9", "#dbe8d1", "#e8e0cd", "#ddd5e8"][item.index % 4], stroke: "#254876", "stroke-width": 1.35
  }, 0, item));
  const mpProposalPaths = mpProposals.map(item => pathNode("mp-proposals", item.geometry, {
    fill: mpShades[item.index % mpShades.length], stroke: "#28585d", "stroke-width": 1.15
  }, 0, item));
  const groupedLayer = document.createElementNS(ns, "g"); groupedLayer.id = "grouped-proposals";
  $("mp-proposals").after(groupedLayer);
  const groupedPaths = groupedProposals.map(item => pathNode("grouped-proposals", item.geometry, {
    fill: mpShades[item.index % mpShades.length], stroke: "#28585d", "stroke-width": 1.5
  }, 0, item));
  for (const item of proposals) pathNode("grouped-proposals", item.geometry, {
    fill: "none", stroke: "#655569", "stroke-width": .45, "stroke-dasharray": "2 2", "pointer-events": "none"
  }, 0);
  for (const item of ghmcWards) pathNode("wards", item.geometry, {
    fill: "#f5d8e4", "fill-opacity": .18, stroke: "#a83c67", "stroke-width": 1.1
  }, 0, item);
  if ($("ward-count")) $("ward-count").textContent = ghmcWards.length;

  function deviationFill(delta) {
    if (delta <= -5) return "#8bbbd9";
    if (delta <= -2) return "#bedceb";
    if (delta < 2) return "#d3e5c9";
    if (delta < 5) return "#f3d5a5";
    return "#e8a895";
  }
  function screen(coord) {
    const [x, y] = G.project(coord), s = base * zoom;
    return [(x - center[0]) * s + width / 2, (y - center[1]) * s + height / 2];
  }
  function world(x, y) { return [center[0] + (x - width / 2) / (base * zoom), center[1] + (y - height / 2) / (base * zoom)]; }
  function schedule() { if (!drawId) drawId = requestAnimationFrame(draw); }
  function clampedCenter(c) {
    const nw = G.project([districtBox[0], districtBox[3]]), se = G.project([districtBox[2], districtBox[1]]);
    return [Math.max(nw[0] - 60, Math.min(se[0] + 60, c[0])), Math.max(nw[1] - 60, Math.min(se[1] + 60, c[1]))];
  }
  function clampCenter() { center = clampedCenter(center); }
  function stopAnim() {
    if (animId && typeof cancelAnimationFrame === "function") { cancelAnimationFrame(animId); animId = 0; }
  }
  const canAnimate = () => typeof cancelAnimationFrame === "function" && typeof performance !== "undefined" && !window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  function flyTo(targetCenter, targetZoom, ms = 240) {
    stopAnim();
    const endZoom = Math.max(.72, Math.min(128, targetZoom));
    const endCenter = clampedCenter(targetCenter);
    if (!canAnimate()) {
      center = endCenter; zoom = endZoom; clampCenter(); schedule(); return;
    }
    const startCenter = [...center], startZoom = zoom, startTime = performance.now();
    function step(now) {
      const raw = Math.min(1, (now - startTime) / ms);
      const t = 1 - (1 - raw) ** 3;
      center = [startCenter[0] + (endCenter[0] - startCenter[0]) * t, startCenter[1] + (endCenter[1] - startCenter[1]) * t];
      zoom = startZoom * (endZoom / startZoom) ** t;
      clampCenter();
      draw();
      if (raw < 1) animId = requestAnimationFrame(step);
      else animId = 0;
    }
    animId = requestAnimationFrame(step);
  }
  function zoomAt(value, x = width / 2, y = height / 2, animate = false) {
    const nextZoom = Math.max(.72, Math.min(128, value));
    const before = world(x, y);
    const nextCenter = [
      center[0] + before[0] - (center[0] + (x - width / 2) / (base * nextZoom)),
      center[1] + before[1] - (center[1] + (y - height / 2) / (base * nextZoom))
    ];
    if (animate) flyTo(nextCenter, nextZoom, 190);
    else { stopAnim(); zoom = nextZoom; center = nextCenter; clampCenter(); schedule(); }
  }
  function fit() {
    const [w, s, e, n] = districtBox;
    if (isolatedItem) exitIsolation(false);
    closeDetail();
    flyTo(G.project([(w + e) / 2, (s + n) / 2]), 1, 260);
  }
  function isolateArea(item) {
    if (!item?.geometry) return;
    isolatedItem = item;
    const clip = $("isolate-clip"), border = $("isolate-border"), clipped = $("geo-clipped");
    if (clip && border && clipped) {
      clip.replaceChildren();
      border.replaceChildren();
      const d = G.path(item.geometry, 0);
      const cp = document.createElementNS(ns, "path");
      cp.setAttribute("d", d); cp.setAttribute("clip-rule", "evenodd");
      clip.append(cp);
      clipped.setAttribute("clip-path", "url(#isolate-clip)");
      pathNode("isolate-border", item.geometry, { fill: "none", stroke: "#233c6e", "stroke-width": 2.2 }, 0);
    }
    if ($("isolate-bar") && $("isolate-label")) {
      $("isolate-label").textContent = kindDisplay(item.kind) + " · " + names(item) + (item.te ? " (" + item.te + ")" : "");
      $("isolate-bar").hidden = false;
    }
    const [w, s, e, n] = item.bounds;
    const [l, t] = G.project([w, n]), [r, b] = G.project([e, s]);
    const targetZoom = Math.max(1, Math.min(128, Math.min(width * .74 / Math.max(.001, r - l), height * .72 / Math.max(.001, b - t)) / base));
    closeDetail();
    flyTo([(l + r) / 2, (b + t) / 2], targetZoom, 280);
  }
  function exitIsolation(refit = true) {
    if (!isolatedItem) return;
    isolatedItem = null;
    $("isolate-clip")?.replaceChildren();
    $("isolate-border")?.replaceChildren();
    $("geo-clipped")?.removeAttribute("clip-path");
    if ($("isolate-bar")) $("isolate-bar").hidden = true;
    if (refit) fit();
    else schedule();
  }
  function resize() {
    width = view.clientWidth; height = view.clientHeight;
    const [w, s, e, n] = districtBox;
    const [left, top] = G.project([w, n]), [right, bottom] = G.project([e, s]);
    base = Math.min(width * (width < 500 ? .87 : .80) / (right - left), height * (height < 440 ? .79 : .87) / (bottom - top));
    schedule();
  }
  function updatePaths() {
    const quality = zoom < 3 ? 0 : zoom < 12 ? 1 : 2;
    const lo = G.unproject(world(-40, height + 40)), hi = G.unproject(world(width + 40, -40));
    for (const [item, node] of nodes) {
      if (item.kind === "Assembly" && !assemblyOn.checked) continue;
      const [w, s, e, n] = item.bounds;
      if (e < lo[0] || w > hi[0] || n < lo[1] || s > hi[1] || node.quality === quality) continue;
      const d = G.path(item.geometry, [coarse, .04, 0][quality]);
      node.p.setAttribute("d", d);
      node.outline?.setAttribute("d", d);
      node.quality = quality;
    }
  }
  function renderAdmin() {
    const lo = G.unproject(world(-16, height + 16)), hi = G.unproject(world(width + 16, -16));
    const extent = [lo[0], lo[1], hi[0], hi[1]];
    for (const [kind, style] of Object.entries(adminStyles)) {
      const target = renderedAdmin[kind];
      const autoDistrict = isolatedItem?.kind === "District" && kind === "Mandal";
      const autoMandal = isolatedItem?.kind === "Mandal" && kind === "Village";
      let visible;
      if (autoDistrict) {
        visible = new Set([...admin.query(extent, "Mandal")].filter(m => m.district === isolatedItem.en));
      } else if (autoMandal) {
        visible = new Set([...admin.query(extent, "Village")].filter(v => v.mandal?.lgd === isolatedItem.lgd));
      } else {
        visible = style.input.checked && zoom >= style.minZoom ? admin.query(extent, kind) : new Set();
      }
      adminVisible[kind] = visible;
      for (const [item, node] of target) if (!visible.has(item)) {
        node.remove(); target.delete(item);
      }
      for (const item of visible) if (!target.has(item)) {
        target.set(item, pathNode(style.group, item.geometry, {
          fill: style.fill, "fill-opacity": autoDistrict || autoMandal ? .14 : .08, stroke: style.stroke, "stroke-opacity": .85,
          "stroke-width": kind === "Village" ? .9 : 1.3
        }, 0, item));
      }
    }
    updateStatus();
  }
  const osmCache = new Map();
  let osmPois = [], osmFetchKey = "", osmLoading = false, osmErrorMsg = "";
  function renderOsmData(elements) {
    const roadsG = $("osm-roads"), waterG = $("osm-water"), poisG = $("osm-pois");
    if (!roadsG || !waterG || !poisG) return;
    roadsG.replaceChildren(); waterG.replaceChildren(); poisG.replaceChildren();
    osmPois = [];
    for (const el of elements || []) {
      if (el.type === "way" && el.geometry?.length > 1) {
        const coords = el.geometry.map(pt => [pt.lon, pt.lat]);
        const isClosed = coords[0][0] === coords.at(-1)[0] && coords[0][1] === coords.at(-1)[1];
        const isTank = el.tags?.natural === "water" || el.tags?.landuse === "reservoir";
        const isWaterway = Boolean(el.tags?.waterway);
        if (isTank || isWaterway) {
          const geom = { type: isTank && isClosed ? "Polygon" : "LineString", coordinates: isTank && isClosed ? [coords] : coords };
          pathNode("osm-water", geom, {
            fill: isTank && isClosed ? "#8ec7d6" : "none", "fill-opacity": .75,
            stroke: "#4c95ab", "stroke-width": isTank ? 1.1 : 1.4, "pointer-events": "none"
          }, 0);
          if (isTank && el.tags?.name) {
            const mid = coords[Math.floor(coords.length / 2)];
            osmPois.push({ kind: "Tank / Water body", en: el.tags.name, te: el.tags["name:te"] || "", coord: mid });
          }
        } else {
          const geom = { type: "LineString", coordinates: coords };
          const hw = el.tags?.highway;
          const sw = hw === "primary" ? 2.1 : hw === "secondary" ? 1.6 : hw === "tertiary" ? 1.2 : hw === "track" ? .7 : .9;
          const col = hw === "primary" ? "#c26d18" : hw === "secondary" ? "#d48a29" : hw === "track" ? "#a69279" : "#8c7b68";
          const dash = hw === "track" ? "3 2" : null;
          pathNode("osm-roads", geom, {
            fill: "none", stroke: col, "stroke-width": sw, "stroke-opacity": .85,
            ...(dash ? { "stroke-dasharray": dash } : {}), "pointer-events": "none"
          }, 0);
        }
      } else if (el.type === "node" && el.tags?.name) {
        const poi = { kind: (el.tags.amenity || el.tags.railway || el.tags.place || "OSM place").replace(/_/g, " "), en: el.tags.name, te: el.tags["name:te"] || "", coord: [el.lon, el.lat] };
        osmPois.push(poi);
        const [px, py] = G.project(poi.coord);
        const dot = document.createElementNS(ns, "path");
        dot.setAttribute("d", "M" + px + " " + py + "l0.00001 0");
        dot.setAttribute("stroke", "#c26d18"); dot.setAttribute("stroke-width", "5.5"); dot.setAttribute("stroke-linecap", "round");
        poisG.append(dot);
      }
    }
  }
  function syncOsm() {
    const active = osmOn?.checked && (zoom >= 9.5 || ["Village", "Mandal", "GHMC ward"].includes(isolatedItem?.kind));
    if (!active) {
      if ($("osm-roads")) $("osm-roads").replaceChildren();
      if ($("osm-water")) $("osm-water").replaceChildren();
      if ($("osm-pois")) $("osm-pois").replaceChildren();
      osmPois = []; osmFetchKey = ""; osmErrorMsg = "";
      return;
    }
    if (typeof fetch !== "function") return;
    let lo = G.unproject(world(-10, height + 10)), hi = G.unproject(world(width + 10, -10));
    if (isolatedItem?.bounds) {
      const [iw, is, ie, in_] = isolatedItem.bounds;
      lo = [Math.max(lo[0], iw), Math.max(lo[1], is)];
      hi = [Math.min(hi[0], ie), Math.min(hi[1], in_)];
    }
    if (hi[0] - lo[0] > 0.16 || hi[1] - lo[1] > 0.16) {
      const midLon = (lo[0] + hi[0]) / 2, midLat = (lo[1] + hi[1]) / 2;
      lo = [midLon - 0.06, midLat - 0.06]; hi = [midLon + 0.06, midLat + 0.06];
    }
    const key = [lo[0], lo[1], hi[0], hi[1]].map(n => n.toFixed(2)).join(",");
    if (osmCache.has(key)) {
      if (osmFetchKey !== key) { osmFetchKey = key; osmErrorMsg = ""; renderOsmData(osmCache.get(key)); renderLabels(); }
      return;
    }
    if (osmLoading || osmFetchKey === key) return;
    osmFetchKey = key; osmLoading = true; osmErrorMsg = ""; updateStatus();
    const bboxStr = [lo[0].toFixed(4), lo[1].toFixed(4), hi[0].toFixed(4), hi[1].toFixed(4)].join(",");
    const osmUrl = "https://api.openstreetmap.org/api/0.6/map.json?bbox=" + bboxStr;
    const bbox = [lo[1].toFixed(4), lo[0].toFixed(4), hi[1].toFixed(4), hi[0].toFixed(4)].join(",");
    const query = `[out:json][timeout:12];(way["highway"~"^(primary|secondary|tertiary|residential|unclassified|living_street|track)$"](${bbox});way["natural"="water"](${bbox});way["landuse"="reservoir"](${bbox});way["waterway"~"^(canal|stream|river)$"](${bbox});node["amenity"~"^(school|hospital|clinic|place_of_worship|townhall|post_office|bank|pharmacy)$"](${bbox});node["railway"="station"](${bbox});node["place"~"^(hamlet|suburb|neighbourhood|village)$"](${bbox}););out geom;`;
    const normalizeOsm06 = raw => {
      const els = raw.elements || [];
      const nodeMap = new Map();
      for (const el of els) if (el.type === "node") nodeMap.set(el.id, el);
      const out = [];
      for (const el of els) {
        const t = el.tags;
        if (!t) continue;
        if (el.type === "way" && el.nodes?.length > 1) {
          const ok = /^(primary|secondary|tertiary|residential|unclassified|living_street|track)$/.test(t.highway || "") ||
            t.natural === "water" || t.landuse === "reservoir" || /^(canal|stream|river)$/.test(t.waterway || "");
          if (!ok) continue;
          const geom = el.nodes.map(id => nodeMap.get(id)).filter(Boolean).map(n => ({ lon: n.lon, lat: n.lat }));
          if (geom.length > 1) out.push({ type: "way", tags: t, geometry: geom });
        } else if (el.type === "node" && t.name) {
          const ok = /^(school|hospital|clinic|place_of_worship|townhall|post_office|bank|pharmacy)$/.test(t.amenity || "") ||
            t.railway === "station" || /^(hamlet|suburb|neighbourhood|village)$/.test(t.place || "");
          if (ok) out.push(el);
        }
      }
      return out;
    };
    const fetchWithTimeout = async (url, ms = 10000) => {
      const ctrl = typeof AbortController === "function" ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), ms) : null;
      try {
        const res = await fetch(url, ctrl ? { signal: ctrl.signal } : undefined);
        if (timer) clearTimeout(timer);
        if (!res.ok) throw new Error("HTTP " + res.status);
        return await res.json();
      } catch (e) {
        if (timer) clearTimeout(timer);
        throw e;
      }
    };
    fetchWithTimeout(osmUrl, 10000)
      .then(raw => normalizeOsm06(raw))
      .catch(() => fetchWithTimeout("https://overpass-api.de/api/interpreter?data=" + encodeURIComponent(query), 9000).then(d => d.elements || []))
      .then(els => {
        osmLoading = false;
        osmCache.set(key, els);
        if (osmOn?.checked) { renderOsmData(els); renderLabels(); }
        updateStatus();
      })
      .catch(() => {
        osmLoading = false;
        osmErrorMsg = "OSM live detail unavailable (offline or rate-limited).";
        updateStatus();
      });
  }
  function updateStatus() {
    const status = $("map-status");
    if (!status) return;
    const needVillage = villageOn.checked && zoom < adminStyles.Village.minZoom && isolatedItem?.kind !== "Mandal";
    const needMandal = mandalOn.checked && zoom < adminStyles.Mandal.minZoom && isolatedItem?.kind !== "District";
    const needOsm = osmOn?.checked && zoom < 9.5 && !["Village", "Mandal", "GHMC ward"].includes(isolatedItem?.kind);
    if ($("mandal-hint")) $("mandal-hint").hidden = !needMandal;
    if ($("village-hint")) $("village-hint").hidden = !needVillage;
    if ($("osm-hint")) $("osm-hint").hidden = !needOsm;
    status.replaceChildren();
    if (needVillage || needMandal) {
      const msg = needVillage ? "Zoom in to see village boundaries." : "Zoom in to see mandal boundaries.";
      const span = document.createElement("span"); span.textContent = msg;
      const btn = document.createElement("button"); btn.type = "button"; btn.className = "status-action";
      btn.textContent = needVillage ? "Zoom to 8.5×" : "Zoom to 2.5×";
      btn.onclick = () => flyTo(center, needVillage ? 8.5 : 2.5, 280);
      status.append(span, btn);
    } else if (needOsm) {
      const span = document.createElement("span"); span.textContent = "Zoom in (≥9.5×) or isolate a village to load OSM roads.";
      const btn = document.createElement("button"); btn.type = "button"; btn.className = "status-action";
      btn.textContent = "Zoom to 10×";
      btn.onclick = () => flyTo(center, 10, 280);
      status.append(span, btn);
    } else if (osmLoading) {
      const span = document.createElement("span"); span.textContent = "Loading OpenStreetMap roads & places…";
      status.append(span);
    } else if (osmErrorMsg) {
      const span = document.createElement("span"); span.textContent = osmErrorMsg;
      const dismiss = document.createElement("button"); dismiss.type = "button"; dismiss.className = "status-action";
      dismiss.textContent = "Dismiss"; dismiss.onclick = () => { osmErrorMsg = ""; updateStatus(); };
      status.append(span, dismiss);
    } else if (geoStatusMsg) {
      const span = document.createElement("span"); span.textContent = geoStatusMsg;
      const dismiss = document.createElement("button"); dismiss.type = "button"; dismiss.className = "status-action";
      dismiss.textContent = "Dismiss"; dismiss.onclick = () => { geoStatusMsg = ""; updateStatus(); };
      status.append(span, dismiss);
    }
  }
  function renderLiveLocation() {
    const pin = $("live-pin"), accLayer = $("live-accuracy");
    if (!pin || !accLayer) return;
    accLayer.replaceChildren();
    if (!livePos) { pin.hidden = true; return; }
    const [sx, sy] = screen(livePos.coord);
    const inView = sx >= -24 && sx <= width + 24 && sy >= -24 && sy <= height + 24;
    pin.hidden = !inView;
    if (inView) { pin.style.left = sx + "px"; pin.style.top = sy + "px"; }
    if (livePos.accuracy > 0) {
      const [px, py] = G.project(livePos.coord);
      const r = livePos.accuracy * (100 / 111320);
      const circle = document.createElementNS(ns, "circle");
      circle.setAttribute("cx", px.toFixed(5));
      circle.setAttribute("cy", py.toFixed(5));
      circle.setAttribute("r", r.toFixed(5));
      circle.setAttribute("fill", "#1d6fe6");
      circle.setAttribute("fill-opacity", "0.12");
      circle.setAttribute("stroke", "#1d6fe6");
      circle.setAttribute("stroke-opacity", "0.45");
      circle.setAttribute("stroke-width", "1.2");
      accLayer.append(circle);
    }
  }
  function draw() {
    drawId = 0;
    const z = base * zoom;
    $("geo").setAttribute("transform", "translate(" + (width / 2 - center[0] * z) + " " + (height / 2 - center[1] * z) + ") scale(" + z + ")");
    updatePaths();
    renderAdmin();
    syncOsm();
    renderLabels();
    renderLiveLocation();
    const kmPerPixel = 1.112 / z;
    const maxKm = (width < 470 ? 52 : 85) * kmPerPixel;
    const power = 10 ** Math.floor(Math.log10(maxKm));
    const km = ([5, 2, 1].find(m => m * power <= maxKm) || 1) * power;
    $("scale-text").textContent = km >= 1 ? km + " km" : Math.round(km * 1000) + " m";
    $("scale-bar").style.width = (km / kmPerPixel) + "px";
    $("zoom-out").disabled = zoom <= .72;
    $("zoom-in").disabled = zoom >= 128;
    if ($("zoom-readout")) $("zoom-readout").textContent = (zoom >= 10 ? zoom.toFixed(0) : zoom.toFixed(1)) + "×";
  }
  const names = item => item.kind === "GHMC ward" ? "Ward " + item.id + " · " + item.en :
    (item.kind === "Assembly" || viewForSeat[item.kind]) ? seatNumber(item) + " · " + item.en : item.en;
  function labelContent(parent, en, te) {
    parent.append(document.createTextNode(en));
    if (!te) return;
    const small = document.createElement("small"); small.lang = "te"; small.textContent = te; parent.append(small);
  }
  const measure = document.createElement("canvas").getContext("2d");
  function labelDimensions(en, te, size) {
    measure.font = "600 " + size + "px Segoe UI, sans-serif";
    const english = measure.measureText(en).width;
    measure.font = "500 " + (size * .82) + "px Nirmala UI, sans-serif";
    return Math.max(english, measure.measureText(te || "").width) + 10;
  }
  function renderLabels() {
    const occupied = [], frag = document.createDocumentFragment(), usedNames = new Set();
    labelHits = [];
    const insideIsolated = item => !isolatedItem || item === isolatedItem || (item.coord && G.contains(isolatedItem, item.coord));
    function put(item, className, size, point = false, numberOnly = false) {
      if (!insideIsolated(item)) return;
      const [x, y] = screen(item.coord), en = numberOnly ? seatNumber(item) : names(item), te = numberOnly ? "" : item.te, w = labelDimensions(en, te, size);
      const top = point ? y - 5 : y - size * 1.25;
      const r = [x - w / 2, top, x + w / 2, top + size * 2.4 + 5];
      if (r[0] < 2 || r[2] > width - 2 || r[1] < 2 || r[3] > height - 2) return;
      if (occupied.some(b => r[0] < b[2] && r[2] > b[0] && r[1] < b[3] && r[3] > b[1])) return;
      if (usedNames.has(en.toLowerCase()) && !point) return;
      occupied.push(r); usedNames.add(en.toLowerCase());
      const el = document.createElement("div"); el.className = className;
      el.style.left = x + "px"; el.style.top = y + "px"; labelContent(el, en, te); frag.append(el);
      if (item.kind) labelHits.push({ r, item });
    }
    if (selection?.item && selection.coord && !selection.item.geometry) put(selection.item, "map-label point selected", 14, true);
    const seatView = seatViews[mode.value];
    if (seatView?.concept) {
      const className = (mode.value === "mp-scenario" || mode.value === "mp-grouped") ? "map-label proposal mp-proposal" : "map-label proposal";
      if (seatView.areas.includes(selection?.item)) put(selection.item, className, 12, false, true);
      for (const item of seatView.areas) if (item !== selection?.item) put(item, className, 11, false, true);
    }
    if (mode.value === "parliament" || parliamentOn.checked) {
      for (const item of parliament) put(item, "map-label area parliament-label", 12);
    }
    const pointLabels = places.filter(p => p !== selection?.item && (p.rank === 1 || zoom >= [0, 0, 1.65, 3, 6][p.rank]));
    const capitals = pointLabels.filter(p => p.en === "Hyderabad");
    for (const p of capitals) put(p, "map-label point capital", 17, true);
    for (const kind of ["Village", "Mandal"]) {
      const forced = (isolatedItem?.kind === "District" && kind === "Mandal") || (isolatedItem?.kind === "Mandal" && kind === "Village");
      if (forced || zoom >= adminStyles[kind].labels) {
        for (const item of adminVisible[kind]) {
          if (admin.anchor(item)) put(item, "map-label area " + kind.toLowerCase() + "-label", 12);
        }
      }
    }
    if (assemblyOn.checked && zoom >= 1.6) {
      for (const a of assembly) put(a, "map-label area seat", 12);
    }
    for (const p of pointLabels.filter(p => p.en !== "Hyderabad")) put(p, "map-label point", 13, true);
    if (wardOn?.checked && (zoom >= 3.2 || isolatedItem?.kind === "GHMC ward")) {
      for (const w of ghmcWards) put(w, "map-label area ward-label", 11.5);
    }
    if (osmOn?.checked && osmPois.length) {
      for (const poi of osmPois.slice(0, 60)) put(poi, "map-label point osm-label", 11, true);
    }
    if (districtOn.checked && !seatView && !isolatedItem) for (const d of districts) put(d, "map-label area", 12);
    if (assemblyOn.checked && zoom < 1.6) for (const a of assembly) put(a, "map-label area seat", 12);
    if (!isolatedItem) for (const s of neighbors) put(s, "state-label", 15);
    $("labels").replaceChildren(frag);
  }
  function syncModeUI() {
    const current = modeMeta[mode.value] || { label: mode.value, tag: "View" };
    if ($("mode-tag")) $("mode-tag").textContent = current.tag;
    if ($("crumb-mode")) $("crumb-mode").textContent = current.label;
    document.querySelectorAll("#mode-pills .mode-pill").forEach(btn => {
      const active = btn.dataset.mode === mode.value;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
    document.querySelectorAll("#metric-pills .seg-pill").forEach(btn => {
      const active = btn.dataset.metric === metric.value;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
    document.querySelectorAll("#color-toggle .seg-pill").forEach(btn => {
      const active = btn.dataset.shading === seatShading;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }
  function highlightCensusClass(targetClass) {
    const measures = censusMeasures[metric.value];
    for (const d of districts) {
      const node = nodes.get(d).p;
      if (targetClass === null) { node.removeAttribute("fill-opacity"); continue; }
      const census = censusStats.get(d.en);
      const cls = census ? measures.thresholds.filter(n => measures.value(census) >= n).length : 0;
      node.setAttribute("fill-opacity", cls === targetClass ? "1" : "0.25");
    }
  }
  function applyLayers() {
    const thematic = mode.value === "census";
    const seatView = seatViews[mode.value];
    const scenario = seatView?.concept;
    const parliamentView = mode.value === "parliament";
    const showParliament = parliamentView || parliamentOn.checked;
    const measures = censusMeasures[metric.value];
    $("proposals").style.display = mode.value === "scenario" ? "" : "none";
    $("mp-proposals").style.display = mode.value === "mp-scenario" ? "" : "none";
    $("grouped-proposals").style.display = mode.value === "mp-grouped" ? "" : "none";
    $("parliament-areas").style.display = showParliament ? "" : "none";
    for (const path of parliamentPaths) {
      path.setAttribute("fill-opacity", parliamentView ? .83 : 0);
      path.setAttribute("stroke-dasharray", parliamentView ? "none" : "6 3");
    }
    const devMode = scenario && seatShading === "deviation";
    proposalPaths.forEach((p, i) => {
      const item = proposals[i];
      p.setAttribute("fill", devMode ? deviationFill(100 * (item.population / TG_SCENARIO.target - 1)) : proposalShades[item.index % proposalShades.length]);
    });
    mpProposalPaths.forEach((p, i) => {
      const item = mpProposals[i];
      p.setAttribute("fill", devMode ? deviationFill(100 * (item.population / TG_MP_SCENARIO.target - 1)) : mpShades[item.index % mpShades.length]);
    });
    groupedPaths.forEach((p, i) => {
      const item = groupedProposals[i];
      p.setAttribute("fill", devMode ? deviationFill(100 * (item.population / TG_MP_GROUPED.target - 1)) : mpShades[item.index % mpShades.length]);
    });
    $("census-controls").hidden = !thematic;
    $("scenario-controls").hidden = !seatView;
    if ($("color-toggle")) $("color-toggle").hidden = !scenario;
    if (seatView) {
      $("seat-list-open").textContent = "Browse " + seatView.areas.length + " seats";
      $("seat-view-note").textContent = mode.value === "mp-grouped"
        ? "26 connected MP constituencies built from all 179 proposed MLA seats. Dashed lines show member MLAs. Proposed model using 2011 estimated populations."
        : mode.value === "mp-scenario"
          ? "26 proposed MP constituencies grouped from existing 119 MLA segments to balance 2011 estimated populations."
          : scenario ? "179 proposed MLA constituencies modeled on the 2011 WorldPop population grid."
            : "Current 2024 MP (Lok Sabha) constituencies with 2011 estimated populations and links to overlapping proposals.";
    }
    const themeKey = $("thematic-key");
    themeKey.hidden = !thematic && !scenario;
    themeKey.replaceChildren();
    if (scenario) {
      const summary = document.createElement("span");
      if (mode.value === "mp-scenario") {
        summary.textContent = "26-seat MP model (119 MLAs) · population deviation " + deviationText(Math.min(...mpDeviations)) + " to " + deviationText(Math.max(...mpDeviations));
      } else if (mode.value === "mp-grouped") {
        const deviations = groupedProposals.map(item => 100 * (item.population / TG_MP_GROUPED.target - 1));
        summary.textContent = "26-seat MP model (179 MLAs) · deviation " + deviationText(Math.min(...deviations)) + " to " + deviationText(Math.max(...deviations));
      } else {
        summary.textContent = "179-seat MLA model · WorldPop grid estimates · 2011";
      }
      themeKey.append(summary);
      if (devMode) {
        const leg = document.createElement("div"); leg.className = "dev-legend";
        for (const [color, text] of [["#8bbbd9", "≤ −5%"], ["#bedceb", "−5 to −2%"], ["#d3e5c9", "±2%"], ["#f3d5a5", "+2 to +5%"], ["#e8a895", "≥ +5%"]]) {
          const s = document.createElement("span"), i = document.createElement("i");
          i.style.background = color; s.append(i, text); leg.append(s);
        }
        themeKey.append(leg);
      }
    }
    if (thematic) {
      const title = document.createElement("strong"); title.textContent = measures.title;
      const scale = document.createElement("div"); scale.className = "theme-swatches";
      for (const [i, color] of censusPalette.entries()) {
        const block = document.createElement("i"); block.style.background = color;
        const floor = measures.thresholds[i - 1], cap = measures.thresholds[i];
        block.title = floor === undefined ? "Below " + measures.format(cap) : cap === undefined ? measures.format(floor) + " or more" : measures.format(floor) + " to below " + measures.format(cap);
        block.onmouseenter = () => highlightCensusClass(i);
        block.onmouseleave = () => highlightCensusClass(null);
        scale.append(block);
      }
      const range = document.createElement("div"); range.className = "theme-range";
      for (const edge of ["< " + measures.format(measures.thresholds[0]), "≥ " + measures.format(measures.thresholds.at(-1))]) {
        const span = document.createElement("span"); span.textContent = edge; range.append(span);
      }
      themeKey.append(title, scale, range);
    }
    $("seats").style.display = assemblyOn.checked ? "" : "none";
    if ($("wards")) $("wards").style.display = wardOn?.checked ? "" : "none";
    $("edges").style.display = districtOn.checked ? "" : "none";
    for (const d of districts) {
      const node = nodes.get(d).p;
      const census = censusStats.get(d.en);
      const classIndex = thematic && census ? measures.thresholds.filter(n => measures.value(census) >= n).length : 0;
      node.setAttribute("fill", thematic ? censusPalette[classIndex] : districtOn.checked ? palette[colors[d.index]] : "#e1e6d5");
      node.setAttribute("stroke", districtOn.checked ? "#819078" : "none");
      node.removeAttribute("fill-opacity");
    }
    for (const a of assembly) {
      const p = nodes.get(a).p;
      p.setAttribute("fill", palette[(a.id * 3) % palette.length]);
      p.setAttribute("fill-opacity", districtOn.checked || thematic || seatView ? 0 : .75);
      p.setAttribute("stroke-dasharray", districtOn.checked || thematic || seatView ? "3 2" : "none");
    }
    $("key-dist").hidden = !districtOn.checked; $("key-ac").hidden = !assemblyOn.checked; $("key-pc").hidden = !showParliament;
    $("key-mandal").hidden = !mandalOn.checked; $("key-village").hidden = !villageOn.checked;
    if ($("key-ward")) $("key-ward").hidden = !wardOn?.checked;
    if ($("key-osm")) $("key-osm").hidden = !osmOn?.checked;
    syncModeUI();
    schedule();
  }
  function row(label, item, missing = "Outside mapped coverage") {
    const line = document.createElement("div"); line.className = "detail-row";
    const text = document.createElement("span"); text.textContent = label; line.append(text);
    if (item) labelContent(line, names(item), item.te);
    else line.append(missing);
    return line;
  }
  function detailValue(card, label, value, pill = null) {
    const el = document.createElement("div"); el.className = "detail-row";
    const title = document.createElement("span"); title.textContent = label;
    el.append(title, value);
    if (pill) el.append(pill);
    card.append(el);
  }
  function makeDeltaPill(delta) {
    const pill = document.createElement("b");
    const cls = Math.abs(delta) <= 2 ? "ok" : delta > 0 ? "high" : "low";
    pill.className = "delta-pill " + cls;
    pill.textContent = Math.abs(delta) <= 2 ? "Near target" : delta > 0 ? "Above target" : "Below target";
    return pill;
  }
  function censusDetail(card, item) {
    const census = censusStats.get(item.en);
    if (!census) return;
    detailValue(card, "2011 population", inNumber(census.population));
    detailValue(card, "Rural and urban", inNumber(census.rural) + " rural · " + inNumber(census.urban) + " urban");
    detailValue(card, "Density across mapped area", inNumber(Math.round(census.density)) + " / km²");
    detailValue(card, "Literacy rate", census.literacy.toFixed(2) + "%");
    if (census.pop2021abs) {
      detailValue(card, "Sex ratio (M / F)", census.sexRatio + " · " + inNumber(census.male) + " M / " + inNumber(census.female) + " F");
      detailValue(card, "SC population", inNumber(census.sc) + " (" + (100 * census.sc / census.pop2021abs).toFixed(1) + "%)");
      detailValue(card, "ST population", inNumber(census.st) + " (" + (100 * census.st / census.pop2021abs).toFixed(1) + "%)");
      detailValue(card, "Workers (Main / Marginal)", inNumber(census.workers) + " (" + (100 * census.workers / census.pop2021abs).toFixed(1) + "%) · " + inNumber(census.mainWorkers) + " / " + inNumber(census.marginalWorkers));
      detailValue(card, "Cultivators & Agri labourers", inNumber(census.cultivators) + " cultivators · " + inNumber(census.agriLabourers) + " agri labourers");
    }
  }
  function proposalDetail(card, item) {
    const target = seatViews[viewForSeat[item.kind]].target, delta = 100 * (item.population / target - 1);
    if (item.kind === "Grouped MP") {
      detailValue(card, "Whole proposed MLA seats", String(item.segments.length));
      const list = document.createElement("details"); list.open = true; list.className = "detail-villages";
      const summary = document.createElement("summary"); summary.textContent = "Member MLA constituencies"; list.append(summary);
      for (const member of item.segments) {
        const button = document.createElement("button"); button.type = "button"; button.className = "source-button";
        labelContent(button, "P" + seatNumber(member) + " · " + member.en + " · " + inNumber(member.population), member.te);
        button.onclick = () => { const mla = proposals.find(p => p.id === member.id); showSelection(mla, mla.coord, true); };
        list.append(button);
      }
      card.append(list);
    }
    if (item.parentPortions) {
      detailValue(card, "Estimated 2011 population", inNumber(item.population));
      detailValue(card, "Deviation from " + inNumber(Math.round(target)), deviationText(delta), makeDeltaPill(delta));
      for (const [index, portion] of item.parentPortions.entries()) {
        const source = mpBaseline.get(portion.id);
        detailValue(card, index === 0 ? "Largest existing Lok Sabha contribution" : "Additional existing Lok Sabha contribution",
          source.en + " · " + inNumber(portion.population) + " (" + (100 * portion.population / item.population).toFixed(1) + "%)");
      }
      const segments = document.createElement("details"); segments.className = "detail-villages";
      const summary = document.createElement("summary"); summary.textContent = item.segments.length + " existing Assembly segments";
      const list = document.createElement("ul");
      for (const segment of item.segments) {
        const li = document.createElement("li"); labelContent(li, seatNumber(segment) + " · " + segment.en, segment.te); list.append(li);
      }
      segments.append(summary, list); card.append(segments);
    } else {
      detailValue(card, "Districts in model", item.district);
      detailValue(card, "Estimated 2011 population", inNumber(item.population));
      detailValue(card, "Deviation from " + inNumber(Math.round(target)), deviationText(delta), makeDeltaPill(delta));
    }
    const disclosure = document.createElement("details"); disclosure.className = "detail-villages";
    const summary = document.createElement("summary"); summary.textContent = "Villages by mapped reference point";
    disclosure.append(summary); card.append(disclosure);
    disclosure.addEventListener("toggle", () => {
      if (!disclosure.open) return;
      const villages = [...admin.query(item.bounds, "Village")].filter(v => G.contains(item, admin.anchor(v)));
      const note = document.createElement("p");
      note.textContent = villages.length + " matched villages. Assignment uses a point inside each village. A seat line can cross a village.";
      const list = document.createElement("ul");
      for (const v of villages) {
        const li = document.createElement("li"); labelContent(li, v.en, v.te); list.append(li);
      }
      disclosure.append(note, list);
    }, { once: true });
  }
  function closeDetail() {
    selection = null; $("detail").hidden = true; $("highlight").replaceChildren();
    document.querySelectorAll(".place-btn.active").forEach(el => el.classList.remove("active")); schedule();
  }
  function showSelection(item, coord, focus = false) {
    closeDetail();
    selection = { item, coord };
    const adminLayer = item && adminStyles[item.kind];
    const seatMode = viewForSeat[item?.kind];
    if (seatMode && mode.value !== seatMode && !(item.kind === "Parliament" && parliamentOn.checked && !focus)) {
      mode.value = seatMode;
      applyLayers();
    }
    if (adminLayer && item.geometry) {
      adminLayer.input.checked = true;
      applyLayers();
    }
    if (item?.kind === "District" && !districtOn.checked) { districtOn.checked = true; applyLayers(); }
    if (item?.kind === "Assembly" && !assemblyOn.checked) { assemblyOn.checked = true; applyLayers(); }
    if (item?.kind === "GHMC ward" && wardOn && !wardOn.checked) { wardOn.checked = true; applyLayers(); }
    if (focus && coord) {
      let targetCenter = G.project(coord), targetZoom = zoom;
      if (item?.geometry) {
        const [w, s, e, n] = item.bounds;
        const [l, t] = G.project([w, n]), [r, b] = G.project([e, s]);
        const z = Math.min(width * .74 / (r - l), height * .7 / (b - t)) / base;
        targetZoom = Math.max(adminLayer?.labels || 1, Math.min(128, z));
        targetCenter = [(l + r) / 2, (b + t) / 2];
      } else {
        targetZoom = item?.isLive ? 10 : item?.kind === "Landmark" || item?.kind === "Locality" ? 24 : 7;
      }
      flyTo(targetCenter, targetZoom, 280);
    }
    if (focus && window.matchMedia("(max-width:640px)").matches) $("map").scrollIntoView?.({ block: "start" });
    const card = $("detail"); card.replaceChildren();
    const actions = document.createElement("div"); actions.className = "detail-head-actions";
    if (coord) {
      const zoomBtn = document.createElement("button"); zoomBtn.type = "button"; zoomBtn.className = "detail-action";
      zoomBtn.setAttribute("aria-label", "Zoom to selection"); zoomBtn.title = "Zoom to selection";
      zoomBtn.innerHTML = icon("target"); zoomBtn.onclick = () => showSelection(item, coord, true);
      actions.append(zoomBtn);
    }
    const close = document.createElement("button"); close.type = "button"; close.className = "detail-close";
    close.setAttribute("aria-label", "Close selection"); close.innerHTML = icon("close"); close.onclick = closeDetail;
    actions.append(close);
    const type = document.createElement("div"); type.className = "detail-kind";
    type.textContent = kindDisplay(item?.kind);
    const name = document.createElement("div"); name.className = "detail-name"; name.textContent = item ? names(item) : coord[1].toFixed(4) + "° N, " + coord[0].toFixed(4) + "° E";
    card.append(actions, type, name);
    if (item?.te) { const tel = document.createElement("div"); tel.lang = "te"; tel.className = "detail-te"; tel.textContent = item.te; card.append(tel); }
    if (item?.geometry) {
      const isoBtn = document.createElement("button"); isoBtn.type = "button"; isoBtn.id = "detail-isolate"; isoBtn.className = "detail-isolate-btn";
      isoBtn.innerHTML = icon("fit") + "<span>" + (isolatedItem === item ? "Isolated on map" : "View as separate map") + "</span>";
      isoBtn.onclick = () => isolateArea(item);
      card.append(isoBtn);
    }
    if (item?.isLive) {
      detailValue(card, "Coordinates", coord[1].toFixed(5) + "° N, " + coord[0].toFixed(5) + "° E");
      if (item.accuracy) detailValue(card, "GPS accuracy", "±" + Math.round(item.accuracy) + " m");
    }
    if (item?.kind === "District") censusDetail(card, item);
    if (["Proposal", "MP proposal", "Grouped MP"].includes(item?.kind)) proposalDetail(card, item);
    if (item?.kind === "Parliament") {
      const parent = mpBaseline.get(item.id);
      const related = withMpSource(item.id);
      detailValue(card, "2024 seat category", item.category);
      detailValue(card, "Estimated 2011 population", inNumber(parent.population));
      detailValue(card, "Proposed seats with segments from here", String(related.length));
      const detail = document.createElement("div"); detail.className = "detail-row";
      const choices = document.createElement("div"); choices.className = "related-seats";
      for (const child of related) {
        const button = document.createElement("button"); button.type = "button"; button.textContent = seatNumber(child);
        button.onclick = () => showSelection(child, child.coord, true); choices.append(button);
      }
      detail.append(choices); card.append(detail);
    }
    if (adminLayer) {
      const line = (label, value) => {
        const el = document.createElement("div"); el.className = "detail-row";
        const title = document.createElement("span"); title.textContent = label;
        el.append(title, value); card.append(el);
      };
      if (item.mandal) line("Mandal", item.mandal.en);
      line("District", item.district);
      line("LGD code", String(item.lgd));
      const pin = item.kind === "Village" && villagePins[String(item.lgd)];
      if (pin) line("PIN code", pin);
      if (item.geometry) {
        const areaKm2 = geometryAreaKm2(item.geometry);
        const acres = Math.round(areaKm2 * 247.105);
        line("Mapped area", (areaKm2 >= 10 ? areaKm2.toFixed(1) : areaKm2.toFixed(2)) + " km² (" + inNumber(acres) + " acres)");
      }
      if (item.kind === "Mandal") {
        const mVillages = admin.villages.filter(v => v.mandal?.lgd === item.lgd).length;
        line("Revenue villages", inNumber(mVillages));
      }
      if (item.kind === "Village" && item.geometry) {
        const vCoord = admin.anchor(item);
        const mla = vCoord && assembly.find(a => G.contains(a, vCoord));
        const mp = vCoord && parliament.find(p => G.contains(p, vCoord));
        const prop179 = vCoord && proposals.find(p => G.contains(p, vCoord));
        const mpSet = mode.value === "mp-grouped" ? groupedProposals : mpProposals;
        const prop26 = vCoord && mpSet.find(p => G.contains(p, vCoord));
        const linkRow = (label, targetItem) => {
          if (!targetItem) return;
          const el = document.createElement("div"); el.className = "detail-row";
          const title = document.createElement("span"); title.textContent = label;
          const btn = document.createElement("button"); btn.type = "button"; btn.className = "inline-link-btn";
          btn.textContent = names(targetItem);
          btn.onclick = () => { if (isolatedItem) exitIsolation(false); showSelection(targetItem, targetItem.coord, true); };
          el.append(title, btn); card.append(el);
        };
        linkRow("MLA constituency", mla);
        linkRow("MP constituency", mp);
        linkRow("Proposed 179 MLA", prop179);
        linkRow("Proposed 26 MP", prop26);

        const [w, s, e, n] = item.bounds;
        const pad = 0.0025;
        const candidates = [...admin.query([w - pad, s - pad, e + pad, n + pad], "Village")]
          .filter(v => v !== item && v.geometry);
        const nbrs = candidates.filter(v => {
          const [vw, vs, ve, vn] = v.bounds;
          return vw <= e + pad && ve >= w - pad && vs <= n + pad && vn >= s - pad;
        }).sort((a, b) => distance(admin.anchor(a), vCoord) - distance(admin.anchor(b), vCoord)).slice(0, 10);
        if (nbrs.length) {
          const nbrRow = document.createElement("div"); nbrRow.className = "detail-row";
          const title = document.createElement("span"); title.textContent = "Neighboring villages (" + nbrs.length + ")";
          const wrap = document.createElement("div"); wrap.className = "related-seats";
          for (const nv of nbrs) {
            const b = document.createElement("button"); b.type = "button"; b.textContent = nv.en;
            b.onclick = () => {
              if (isolatedItem?.kind === "Village") isolateArea(nv);
              else showSelection(nv, admin.anchor(nv), true);
            };
            wrap.append(b);
          }
          nbrRow.append(title, wrap); card.append(nbrRow);
        }
      }
      const note = document.createElement("div"); note.className = "detail-note";
      note.textContent = (item.geometry ? "Matched boundary from the source dataset." : "Boundary unavailable for this LGD record.")
        + (item.te && !item.officialTelugu ? " Telugu is transliterated." : "")
        + " (2011 Census counts are at District level.)";
      card.append(note);
    }
    if (item?.kind === "GHMC ward" && item.geometry) {
      const areaKm2 = geometryAreaKm2(item.geometry);
      detailValue(card, "Ward number", String(item.id));
      detailValue(card, "Mapped area", areaKm2.toFixed(2) + " km² (" + inNumber(Math.round(areaKm2 * 247.105)) + " acres)");
      const wCoord = item.coord;
      const mla = assembly.find(a => G.contains(a, wCoord));
      const mp = parliament.find(p => G.contains(p, wCoord));
      const prop179 = proposals.find(p => G.contains(p, wCoord));
      if (mla) detailValue(card, "MLA constituency", names(mla));
      if (mp) detailValue(card, "MP constituency", names(mp));
      if (prop179) detailValue(card, "Proposed 179 MLA", names(prop179));
    }
    if (!adminLayer && !item?.geometry) {
      const district = districts.find(d => G.contains(d, coord));
      const seat = assembly.find(a => G.contains(a, coord));
      const urbanReview = ["Thousand Pillar Temple", "Hanumakonda"].some(n => {
        const anchor = places.find(p => p.en === n);
        return anchor && distance(anchor.coord, coord) < .0005;
      });
      card.append(row("District", district));
      const seatView = seatViews[mode.value];
      if (seatView?.concept) {
        const proposal = seatView.areas.find(it => G.contains(it, coord));
        card.append(row("Proposed seat", proposal, "Outside modeled grid"));
      }
      if (item?.isLive || mode.value === "parliament" || mode.value === "mp-scenario" || parliamentOn.checked) {
        const pSeat = parliament.find(it => G.contains(it, coord));
        card.append(row(item?.isLive ? "MP constituency" : "Existing Lok Sabha seat", pSeat));
      }
      if (district) censusDetail(card, district);
      if (item?.isLive || mandalOn.checked) {
        const matches = admin.at(coord, "Mandal");
        card.append(row("Mandal", matches.length === 1 ? matches[0] : null, matches.length ? "Overlapping source boundaries" : "Boundary unavailable here"));
      }
      if (item?.isLive || villageOn.checked) {
        const matches = admin.at(coord, "Village");
        card.append(row("Village", matches.length === 1 ? matches[0] : null, matches.length ? "Overlapping source boundaries" : "Boundary unavailable here"));
      }
      card.append(row("MLA constituency", urbanReview ? null : seat,
        urbanReview ? "Boundary under review near Hanumakonda" : "Outside mapped coverage"));
      if (district) {
        const isoBtn = document.createElement("button"); isoBtn.type = "button"; isoBtn.id = "detail-isolate"; isoBtn.className = "detail-isolate-btn";
        isoBtn.innerHTML = icon("fit") + "<span>" + (isolatedItem === district ? "Isolated: " + district.en : "View " + district.en + " as separate map") + "</span>";
        isoBtn.onclick = () => isolateArea(district);
        card.append(isoBtn);
      }
      if (!item?.isLive) {
        const [x, y] = G.project(coord);
        const mark = document.createElementNS(ns, "path"); mark.setAttribute("d", "M" + x + " " + y + "l0.00001 0");
        mark.setAttribute("stroke", "#294987"); mark.setAttribute("stroke-width", "10"); mark.setAttribute("stroke-linecap", "round"); $("highlight").append(mark);
      }
    } else if (item?.geometry) {
      pathNode("highlight", item.geometry, { fill: "#294987", "fill-opacity": .14, stroke: "#223f75", "stroke-width": 2.2 }, 0);
    }
    card.hidden = false;
    document.querySelectorAll(".place-btn").forEach(el => el.classList.toggle("active", el.dataset.place === item?.en));
    dismissSearch(); schedule();
  }

  function tooltipStat(item) {
    if (item.kind === "District") {
      const census = censusStats.get(item.en);
      if (!census) return "";
      if (mode.value === "census") {
        const m = censusMeasures[metric.value];
        return m.title.replace("2011 ", "") + ": " + m.format(m.value(census));
      }
      return "2011 Pop: " + inNumber(census.population) + " · Literacy: " + census.literacy.toFixed(1) + "%";
    }
    if (["Proposal", "MP proposal", "Grouped MP"].includes(item.kind)) {
      const target = seatViews[viewForSeat[item.kind]].target;
      const delta = 100 * (item.population / target - 1);
      return "Pop: " + inNumber(item.population) + " (" + deviationText(delta) + ")";
    }
    if (item.kind === "Parliament") {
      const parent = mpBaseline.get(item.id);
      return "2024: " + item.category + " · Pop: " + inNumber(parent.population);
    }
    if (item.kind === "Village") return [item.mandal?.en, item.district].filter(Boolean).join(" · ");
    if (item.kind === "Mandal") return item.district || "";
    return item.kind || "";
  }
  function setHover(item, x = 0, y = 0) {
    const tooltip = $("map-tooltip"), outline = $("hover-outline");
    if (!tooltip || !outline) return;
    if (!item) {
      if (hoverItem) { hoverItem = null; outline.replaceChildren(); view.classList.remove("hovering"); }
      tooltip.hidden = true;
      return;
    }
    view.classList.add("hovering");
    if (item !== hoverItem) {
      hoverItem = item;
      outline.replaceChildren();
      if (item.geometry) pathNode("hover-outline", item.geometry, { fill: "#294987", "fill-opacity": .06, stroke: "#1f3d73", "stroke-width": 1.6 }, 0);
    }
    tooltip.replaceChildren();
    const kind = document.createElement("div"); kind.className = "tip-kind"; kind.textContent = kindDisplay(item.kind);
    const title = document.createElement("div"); title.className = "tip-title"; title.textContent = names(item);
    tooltip.append(kind, title);
    if (item.te) {
      const te = document.createElement("div"); te.className = "tip-te"; te.lang = "te"; te.textContent = item.te;
      tooltip.append(te);
    }
    const stat = tooltipStat(item);
    if (stat) {
      const st = document.createElement("div"); st.className = "tip-stat"; st.textContent = stat;
      tooltip.append(st);
    }
    tooltip.hidden = false;
    const tx = Math.min(Math.max(10, x + 16), Math.max(10, width - 254));
    const ty = Math.min(Math.max(10, y + 16), Math.max(10, height - 96));
    tooltip.style.left = tx + "px";
    tooltip.style.top = ty + "px";
  }

  const popularNames = [["Hyderabad", "city", ""], ["Charminar", "landmark", "warm"], ["Warangal Fort", "fort", "green"], ["Ramappa Temple", "landmark", "purple"]];
  for (const [name, glyph, color] of popularNames) {
    const item = places.find(p => p.en === name); if (!item) continue;
    const b = document.createElement("button"); b.className = "place-btn"; b.dataset.place = name;
    b.innerHTML = '<span class="place-icon ' + color + '">' + icon(glyph) + '</span><span class="place-name"></span><svg class="chev"><use href="#i-chevron"/></svg>';
    labelContent(b.querySelector(".place-name"), item.en, item.te); b.onclick = () => showSelection(item, item.coord, true); $("popular").append(b);
  }
  const input = $("search"), results = $("results"), searchClear = $("search-clear");
  function syncSearchUI() {
    const hasText = input.value.length > 0;
    if (searchClear) searchClear.hidden = !hasText;
    const kbd = input.parentElement?.querySelector("kbd");
    if (kbd) kbd.hidden = hasText;
  }
  function dismissSearch() { results.hidden = true; }
  function search() {
    syncSearchUI();
    const q = input.value.trim().normalize().toLowerCase();
    if (!q) { dismissSearch(); return; }
    const tokens = q.split(/\s+/);
    const hits = [];
    for (const entry of searchIndex) {
      const { item, english, telugu, context, code } = entry;
      let score;
      if (english === q || telugu === q || (code === q || (code && /^\d+$/.test(q) && Number(q) === Number(code)))) score = 0;
      else if (english.startsWith(q) || telugu.startsWith(q)) score = 1;
      else if (english.includes(q) || telugu.includes(q)) score = 2;
      else if (tokens.length > 1 && tokens.some(token => english.includes(token) || telugu.includes(token))
        && tokens.every(token => (english + " " + telugu + " " + context).includes(token))) score = 3;
      if (score !== undefined) hits.push({ item, score });
    }
    hits.sort((a, b) => a.score - b.score);
    results.replaceChildren(); results.hidden = false;
    if (!hits.length) { const msg = document.createElement("div"); msg.className = "empty"; msg.textContent = "No matching place or boundary."; results.append(msg); return; }
    const meta = document.createElement("div"); meta.className = "results-meta";
    const shown = Math.min(25, hits.length);
    meta.innerHTML = "<span>" + (hits.length > 25 ? "Top 25 of " + inNumber(hits.length) + " matches" : hits.length + (hits.length === 1 ? " match" : " matches")) + "</span><span>↑↓ Enter</span>";
    results.append(meta);
    for (const { item } of hits.slice(0, shown)) {
      const b = document.createElement("button"); b.className = "result";
      const n = document.createElement("span"); n.className = "names"; labelContent(n, names(item), item.te);
      if (item.lgd) {
        const metaLine = document.createElement("span"); metaLine.className = "result-meta";
        metaLine.textContent = [item.mandal?.en, item.district].filter(Boolean).join(" · ");
        n.append(metaLine);
      }
      const type = document.createElement("span"); type.className = "type"; type.textContent = item.kind;
      b.append(n, type); b.onclick = () => { input.value = item.en; syncSearchUI(); showSelection(item, item.lgd ? admin.anchor(item) : item.coord, true); }; results.append(b);
    }
  }
  input.oninput = search; input.onfocus = search;
  if (searchClear) searchClear.onclick = () => { input.value = ""; syncSearchUI(); dismissSearch(); input.focus(); };
  document.addEventListener("pointerdown", e => { if (!e.target.closest(".search-box")) dismissSearch(); });
  document.addEventListener("keydown", e => {
    if (e.key === "/" && !$("sources").open && !$("seat-list").open && e.target !== input && e.target.tagName !== "INPUT") { e.preventDefault(); input.focus(); }
    if (e.key === "[" && !$("sources").open && !$("seat-list").open && e.target.tagName !== "INPUT" && e.target.tagName !== "SELECT") {
      e.preventDefault(); $("sidebar-toggle")?.click();
    }
    if (e.key === "Escape") { dismissSearch(); if (results.contains(document.activeElement)) input.focus(); }
  });

  document.querySelector(".search-box").addEventListener("keydown", e => {
    const buttons = [...results.querySelectorAll("button")];
    if (results.hidden) return;
    if (e.key === "Enter" && e.target === input && buttons[0]) { e.preventDefault(); buttons[0].click(); }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault(); const index = buttons.indexOf(document.activeElement);
      const next = buttons[(index + (e.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length];
      next?.focus();
      next?.scrollIntoView?.({ block: "nearest" });
    }
  });
  function local(e) { const r = view.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  function pick(x, y) {
    const hit = labelHits.find(({ r }) => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]);
    if (hit) { showSelection(hit.item, hit.item.coord); return; }
    const coord = G.unproject(world(x, y));
    const themeAreas = seatViews[mode.value]?.areas || (mode.value === "census" ? districts : null);
    if (themeAreas) {
      const selected = themeAreas.find(item => G.contains(item, coord));
      if (selected) { showSelection(selected, coord); return; }
    }
    for (const kind of ["Village", "Mandal"]) {
      const style = adminStyles[kind];
      const auto = (isolatedItem?.kind === "District" && kind === "Mandal") || (isolatedItem?.kind === "Mandal" && kind === "Village");
      if (!auto && (!style.input.checked || zoom < style.minZoom)) continue;
      const matches = admin.at(coord, kind);
      if (matches.length === 1) { showSelection(matches[0], coord); return; }
      if (matches.length > 1) break;
    }
    if (wardOn?.checked) {
      const ward = ghmcWards.find(w => G.contains(w, coord));
      if (ward) { showSelection(ward, coord); return; }
    }
    showSelection(null, coord);
  }
  const pointers = new Map(); let moved = false, origin = [0, 0];
  function midpoint(points) { return [(points[0][0] + points[1][0]) / 2, (points[0][1] + points[1][1]) / 2]; }
  view.onpointerdown = e => {
    if (e.button !== 0) return;
    stopAnim();
    setHover(null);
    const point = local(e); if (!pointers.size) { origin = point; moved = false; }
    pointers.set(e.pointerId, point); if (pointers.size > 1) moved = true;
    view.setPointerCapture(e.pointerId); view.classList.add("dragging");
  };
  view.onpointermove = e => {
    if (!pointers.has(e.pointerId)) {
      if (!pointers.size && e.pointerType !== "touch") {
        const [x, y] = local(e);
        const hit = labelHits.find(({ r }) => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]);
        setHover(hit?.item || pathItem.get(e.target) || null, x, y);
      }
      return;
    }
    const old = [...pointers.values()], prev = pointers.get(e.pointerId), pos = local(e);
    pointers.set(e.pointerId, pos); const cur = [...pointers.values()];
    if (cur.length === 1) {
      if (Math.hypot(pos[0] - origin[0], pos[1] - origin[1]) > 4) moved = true;
      if (moved) { center[0] -= (pos[0] - prev[0]) / (base * zoom); center[1] -= (pos[1] - prev[1]) / (base * zoom); }
    } else if (cur.length === 2) {
      const before = midpoint(old), after = midpoint(cur);
      const ratio = Math.sqrt(distance(cur[0], cur[1]) / Math.max(.01, distance(old[0], old[1])));
      zoomAt(zoom * ratio, ...before);
      center[0] -= (after[0] - before[0]) / (base * zoom); center[1] -= (after[1] - before[1]) / (base * zoom);
    }
    clampCenter(); schedule();
  };
  view.onpointerleave = () => { if (!pointers.size) setHover(null); };
  function endPointer(e, cancelled) {
    if (!pointers.delete(e.pointerId)) return;
    if (!pointers.size) { view.classList.remove("dragging"); if (!moved && !cancelled) pick(...local(e)); }
  }
  view.onpointerup = e => endPointer(e, false); view.onpointercancel = e => endPointer(e, true);
  view.addEventListener("wheel", e => { e.preventDefault(); zoomAt(zoom * Math.exp(-Math.sign(e.deltaY) * .18), ...local(e)); }, { passive: false });
  view.ondblclick = e => { closeDetail(); zoomAt(zoom * 2, ...local(e), true); };
  view.onkeydown = e => {
    const offset = 70 / (base * zoom);
    switch (e.key) {
      case "ArrowLeft": center[0] -= offset; break; case "ArrowRight": center[0] += offset; break;
      case "ArrowUp": center[1] -= offset; break; case "ArrowDown": center[1] += offset; break;
      case "+": case "=": zoomAt(zoom * 1.6, width / 2, height / 2, true); return;
      case "-": zoomAt(zoom / 1.6, width / 2, height / 2, true); return;
      case "Home": fit(); return; case "Escape": if (selection) closeDetail(); else exitIsolation(); return; default: return;
    }
    e.preventDefault(); clampCenter(); schedule();
  };
  $("zoom-in").onclick = () => zoomAt(zoom * 1.6, width / 2, height / 2, true);
  $("zoom-out").onclick = () => zoomAt(zoom / 1.6, width / 2, height / 2, true);
  $("fit").onclick = fit;
  if ($("isolate-exit")) $("isolate-exit").onclick = () => exitIsolation(true);
  function stopLiveLocation() {
    if (geoWatchId !== null && globalThis.navigator?.geolocation) {
      globalThis.navigator.geolocation.clearWatch(geoWatchId);
    }
    geoWatchId = null;
    livePos = null;
    geoStatusMsg = "";
    const btn = $("locate");
    if (btn) { btn.classList.remove("active", "locating"); btn.setAttribute("aria-pressed", "false"); }
    if (selection?.item?.isLive) closeDetail();
    else { updateStatus(); schedule(); }
  }
  function applyLivePosition(pos, shouldFocus) {
    const coord = [pos.coords.longitude, pos.coords.latitude];
    const inside = districts.some(d => G.contains(d, coord));
    livePos = { coord, accuracy: pos.coords.accuracy || 0, inside };
    const btn = $("locate");
    if (btn) { btn.classList.remove("locating"); btn.classList.add("active"); btn.setAttribute("aria-pressed", "true"); }
    geoStatusMsg = inside ? "" : "Live location (" + coord[1].toFixed(3) + "° N, " + coord[0].toFixed(3) + "° E) is outside Telangana.";
    const liveItem = { kind: "Live location", en: "Your live location", isLive: true, accuracy: livePos.accuracy, coord };
    if (shouldFocus) {
      if (inside) flyTo(G.project(coord), Math.max(zoom, 10), 320);
      showSelection(liveItem, coord, false);
    } else if (selection?.item?.isLive) {
      showSelection(liveItem, coord, false);
    }
    updateStatus();
    schedule();
  }
  function handleGeoError(err) {
    const btn = $("locate");
    if (btn) btn.classList.remove("locating");
    if (err?.code === 1) {
      stopLiveLocation();
      geoStatusMsg = "Location permission denied. Allow location access in browser settings.";
    } else if (err?.code === 3) {
      geoStatusMsg = "Location request timed out. Try again.";
    } else {
      geoStatusMsg = "Unable to determine live location right now.";
    }
    updateStatus();
  }
  if ($("locate")) {
    $("locate").onclick = () => {
      if (geoWatchId !== null || livePos) { stopLiveLocation(); return; }
      const geo = globalThis.navigator?.geolocation;
      if (!geo) {
        geoStatusMsg = "Live geolocation is not supported in this browser.";
        updateStatus();
        return;
      }
      $("locate").classList.add("locating");
      geoStatusMsg = "Locating your live position…";
      updateStatus();
      geo.getCurrentPosition(
        pos => {
          applyLivePosition(pos, true);
          if (geoWatchId === null && geo.watchPosition) {
            geoWatchId = geo.watchPosition(p => applyLivePosition(p, false), () => {}, { enableHighAccuracy: true, maximumAge: 5000 });
          }
        },
        handleGeoError,
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 10000 }
      );
    };
  }
  districtOn.onchange = assemblyOn.onchange = parliamentOn.onchange = mandalOn.onchange = villageOn.onchange = () => { closeDetail(); applyLayers(); };
  if (wardOn) wardOn.onchange = () => { closeDetail(); applyLayers(); };
  if (osmOn) osmOn.onchange = () => { applyLayers(); };
  $("district-count").textContent = districts.length; $("assembly-count").textContent = assembly.length;
  const mappedMandals = Object.keys(TG_ADMIN.mandalShapes).length;
  const mappedVillages = Object.keys(TG_ADMIN.villageShapes).length;
  $("mandal-count").textContent = admin.mandals.size.toLocaleString("en-IN");
  $("village-count").textContent = admin.villages.length.toLocaleString("en-IN");
  $("coverage").textContent = "Boundaries for " + mappedMandals.toLocaleString("en-IN") + " mandals and "
    + mappedVillages.toLocaleString("en-IN") + " villages. Search includes all directory records.";
  mode.onchange = () => { closeDetail(); applyLayers(); };
  metric.onchange = applyLayers;

  document.querySelectorAll("#mode-pills .mode-pill").forEach(btn => {
    btn.onclick = () => { mode.value = btn.dataset.mode; mode.onchange(); };
  });
  document.querySelectorAll("#metric-pills .seg-pill").forEach(btn => {
    btn.onclick = () => { metric.value = btn.dataset.metric; metric.onchange(); };
  });
  document.querySelectorAll("#color-toggle .seg-pill").forEach(btn => {
    btn.onclick = () => { seatShading = btn.dataset.shading; applyLayers(); };
  });
  if ($("sidebar-toggle")) {
    $("sidebar-toggle").onclick = () => {
      const ws = $("workspace");
      const collapsed = ws.classList.toggle("sidebar-collapsed");
      $("sidebar-toggle").setAttribute("aria-expanded", collapsed ? "false" : "true");
      setTimeout(resize, 210);
    };
  }

  const seatDialog = $("seat-list"), seatFilter = $("seat-filter"), seatSort = $("seat-sort");
  let currentSeatSort = "id";
  function renderSeatList() {
    const q = nameKey(seatFilter.value.trim());
    const rows = $("seat-rows"); rows.replaceChildren();
    const current = seatViews[mode.value];
    $("seat-list-title").textContent = current.title;
    $("seat-list-note").textContent = current.concept ? "Conceptual seats based on modeled 2011 population." : "Existing seats with 2011 population estimates. Select a seat to see which proposals use its Assembly segments.";
    const seatPop = item => current.concept ? item.population : mpBaseline.get(item.id).population;
    const filtered = current.areas.filter(item => {
      if (!q) return true;
      const number = seatNumber(item);
      return [number, String(item.id), item.en, item.te, item.district || "", ...mpSourceNames(item)].some(value => nameKey(value).includes(q));
    });
    const sortBy = currentSeatSort;
    filtered.sort((a, b) => {
      if (sortBy === "pop-desc") return seatPop(b) - seatPop(a);
      if (sortBy === "pop-asc") return seatPop(a) - seatPop(b);
      if (sortBy === "dev" && current.target) return Math.abs(seatPop(b) / current.target - 1) - Math.abs(seatPop(a) / current.target - 1);
      return a.id - b.id;
    });
    if ($("seat-summary")) {
      $("seat-summary").textContent = "Showing " + filtered.length + " of " + current.areas.length + " seats" +
        (current.target ? " · Target " + inNumber(Math.round(current.target)) : "");
    }
    for (const item of filtered) {
      const number = seatNumber(item);
      const button = document.createElement("button"); button.className = "seat-ref-row";
      const code = document.createElement("strong"); code.textContent = number;
      const label = document.createElement("span"); labelContent(label, item.en, item.te);
      const popValue = seatPop(item);
      const pop = document.createElement("strong"); pop.textContent = inNumber(popValue);
      if (current.target) {
        const diff = document.createElement("small");
        diff.textContent = deviationText(100 * (popValue / current.target - 1));
        pop.append(diff);
      }
      if (item.kind === "Grouped MP") {
        const count = document.createElement("small"); count.textContent = item.segments.length + " whole MLAs"; label.append(count);
      }
      button.append(code, label, pop); rows.append(button);
      button.onclick = () => { seatDialog.close(); showSelection(item, item.coord, true); };
    }
    if (!rows.firstChild) rows.textContent = "No matching seats.";
  }
  seatFilter.oninput = renderSeatList;
  if (seatSort) seatSort.onchange = () => { currentSeatSort = seatSort.value; renderSeatList(); };
  $("seat-list-open").onclick = () => {
    seatFilter.value = "";
    currentSeatSort = "id";
    if (seatSort) try { seatSort.value = "id"; } catch {}
    renderSeatList();
    seatDialog.showModal();
  };
  $("seat-list-close").onclick = () => seatDialog.close();
  seatDialog.onclick = e => { if (e.target === seatDialog) seatDialog.close(); };
  $("sources-open").onclick = () => $("sources").showModal(); $("sources-close").onclick = () => $("sources").close();
  $("sources").onclick = e => { if (e.target === $("sources")) $("sources").close(); };
  resize(); fit(); applyLayers(); new ResizeObserver(resize).observe(view);
})();
