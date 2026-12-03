/* Local equidistant cylindrical projection, with the standard parallel at 18°N. */
globalThis.AtlasGeo = (() => {
  const xFactor = 100 * Math.cos(Math.PI / 10);
  const project = ([lon, lat]) => [(lon - 79) * xFactor, (18 - lat) * 100];
  const unproject = ([x, y]) => [79 + x / xFactor, 18 - y / 100];
  const polygons = g => g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  function lines(g) {
    if (g.type === "LineString") return [g.coordinates];
    if (g.type === "MultiLineString") return g.coordinates;
    return polygons(g).flat();
  }
  function bounds(g) {
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    for (const line of lines(g)) for (const [x,y] of line) {
      box[0] = Math.min(x,box[0]); box[1] = Math.min(y,box[1]);
      box[2] = Math.max(x,box[2]); box[3] = Math.max(y,box[3]);
    }
    return box;
  }
  function ringContains(ring,x,y) {
    let inside = false;
    for (let i=0,j=ring.length-1;i<ring.length;j=i++) {
      const [a,b] = ring[i], [c,d] = ring[j];
      if ((b>y)!==(d>y) && x < (c-a)*(y-b)/(d-b)+a) inside = !inside;
    }
    return inside;
  }
  function contains(item,[x,y]) {
    const [w,s,e,n] = item.bounds;
    if (x<w || x>e || y<s || y>n) return false;
    return polygons(item.geometry).some(([outer,...holes]) =>
      ringContains(outer,x,y) && !holes.some(hole=>ringContains(hole,x,y)));
  }
  // Find a long, interior horizontal interval for labels on irregular polygons.
  function interior(item) {
    const [w,s,e,n] = item.bounds;
    const mid = [(w+e)/2,(s+n)/2];
    if (contains(item,mid)) return mid;
    let bestWidth = 0, best = null;
    for (const poly of polygons(item.geometry)) {
      let low = Infinity, high = -Infinity;
      for (const [,y] of poly[0]) {
        low=Math.min(low,y); high=Math.max(high,y);
      }
      for (const fraction of [.5,.4,.6,.3,.7,.2,.8]) {
        const y = low + (high-low)*fraction;
        const crossings = [];
        for (const ring of poly) for(let i=1;i<ring.length;i++) {
          const [a,b]=ring[i-1],[c,d]=ring[i];
          if ((b>y)!==(d>y)) crossings.push(a+(c-a)*(y-b)/(d-b));
        }
        crossings.sort((a,b)=>a-b);
        for(let k=0;k+1<crossings.length;k+=2) {
          const width = crossings[k+1]-crossings[k];
          const point = [crossings[k]+width/2,y];
          if(width>bestWidth && contains(item,point)){bestWidth=width; best=point;}
        }
      }
    }
    return best || polygons(item.geometry)[0][0][0];
  }
  function makeAreas(fc,kind) {
    return fc.features.map(({geometry,properties},i) => {
      const item = {...properties, kind, geometry, index:i, bounds:bounds(geometry)};
      item.coord = properties.label || interior(item);
      return item;
    });
  }
  function path(g,tolerance) {
    const closed = g.type.endsWith("Polygon");
    return lines(g).map(line=>{
      const parts=[];
      let lastX=Infinity,lastY=Infinity;
      for(let i=0;i<line.length;i++) {
        const [x,y]=project(line[i]);
        if (i>0 && i<line.length-1 && Math.abs(x-lastX)+Math.abs(y-lastY)<tolerance) continue;
        parts.push((parts.length?"L":"M")+x.toFixed(5)+" "+y.toFixed(5));
        lastX=x;lastY=y;
      }
      return parts.join("")+(closed?"Z":"");
    }).join("");
  }
  return {project,unproject,makeAreas,contains,path,bounds,interior};
})();
