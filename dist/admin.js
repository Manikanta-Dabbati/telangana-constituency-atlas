"use strict";

globalThis.AtlasAdmin = (() => {
  const data = globalThis.TG_ADMIN;
  const geo = globalThis.AtlasGeo;
  const districts = new Map(data.districts);
  const mandals = new Map();
  const grid = new Map();
  const cell = value => Math.floor(value * 8);
  const key = (x,y) => x + ":" + y;

  function addGeometry(item, polygons) {
    if (!polygons) return item;
    item.geometry = {type:"MultiPolygon", coordinates:polygons};
    item.bounds = geo.bounds(item.geometry);
    const [w,s,e,n] = item.bounds;
    for (let x=cell(w); x<=cell(e); x++) for (let y=cell(s); y<=cell(n); y++) {
      const id = key(x,y);
      if (!grid.has(id)) grid.set(id, []);
      grid.get(id).push(item);
    }
    return item;
  }

  for (const [lgd,en,te,districtCode] of data.mandals) {
    const district = districts.get(districtCode);
    const item = {lgd,en,te,district,districtCode,kind:"Mandal"};
    mandals.set(lgd, addGeometry(item, data.mandalShapes[lgd]));
  }
  const villages = data.villages.map(([lgd,en,te,mandalCode,officialTelugu]) => {
    const mandal = mandals.get(mandalCode);
    return addGeometry({lgd,en,te,mandal,district:mandal.district,officialTelugu,kind:"Village"},data.villageShapes[lgd]);
  });

  function query([w,s,e,n],kind) {
    const visible = new Set();
    for (let x=cell(w); x<=cell(e); x++) for (let y=cell(s); y<=cell(n); y++) {
      for (const item of grid.get(key(x,y)) || []) {
        const [a,b,c,d] = item.bounds;
        if (item.kind===kind && a<=e && c>=w && b<=n && d>=s) visible.add(item);
      }
    }
    return visible;
  }

  function anchor(item) {
    if (!item.coord && item.geometry) item.coord = geo.interior(item);
    return item.coord;
  }

  function at([x,y],kind) {
    return [...query([x,y,x,y],kind)].filter(item=>geo.contains(item,[x,y]));
  }

  return {mandals, villages, query, anchor, at};
})();
