"use strict";
(() => {
  const $ = id => document.getElementById(id);
  const ns = "http://www.w3.org/2000/svg";
  const icon = name => '<svg aria-hidden="true"><use href="#i-'+name+'"/></svg>';
  const G = globalThis.AtlasGeo;
  if (!G || !globalThis.TG_DISTRICTS || !globalThis.TG_ASSEMBLY || !globalThis.TG_PLACES || !globalThis.AtlasAdmin || !globalThis.TG_CENSUS || !globalThis.TG_SCENARIO || !globalThis.TG_PARLIAMENT || !globalThis.TG_MP_SCENARIO) {
    $("map-status").textContent = "Map data could not load. Reload to try again.";
    return;
  }
  const districts = G.makeAreas(TG_DISTRICTS,"District");
  const assembly = G.makeAreas(TG_ASSEMBLY,"Assembly");
  const proposals = G.makeAreas(TG_SCENARIO,"Proposal");
  const parliament = G.makeAreas(TG_PARLIAMENT,"Parliament");
  const mpProposals = G.makeAreas(TG_MP_SCENARIO,"MP proposal");
  const mpBaseline = new Map(TG_MP_SCENARIO.allocation.map(parent=>[parent.id,parent]));
  const withMpSource = id=>mpProposals.filter(proposal=>proposal.parentPortions.some(portion=>portion.id===id));
  const mpSourceNames = item=>(item.parentPortions || []).map(portion=>mpBaseline.get(portion.id).en);
  const mpDeviations = mpProposals.map(item=>100*(item.population/TG_MP_SCENARIO.target-1));
  const deviationText = value=>(value>0?"+":"")+value.toFixed(1)+"%";
  const parliamentOn = $("parliament");
  const seatViews = {
    scenario:{areas:proposals,concept:true,title:"179-seat Assembly reference",target:TG_SCENARIO.target},
    parliament:{areas:parliament,concept:false,title:"Existing Lok Sabha reference"},
    "mp-scenario":{areas:mpProposals,concept:true,title:"26-seat Lok Sabha reference",target:TG_MP_SCENARIO.target}
  };
  const viewForSeat = {Proposal:"scenario",Parliament:"parliament","MP proposal":"mp-scenario"};
  const mode = $("map-mode"), metric = $("census-metric");
  const inNumber = value=>value.toLocaleString("en-IN");
  const seatNumber = item=>{
    if (item.kind==="MP proposal") return "MP-"+String(item.id).padStart(2,"0");
    return String(item.id).padStart(item.kind==="Parliament"?2:3,"0");
  };
  const radians=Math.PI/180;
  const ringArea = ring => Math.abs(ring.slice(1).reduce((sum,[lon,lat],i)=>{
    const [prevLon,prevLat]=ring[i];
    return sum+(lon-prevLon)*radians*(Math.sin(lat*radians)+Math.sin(prevLat*radians));
  },0))*6371**2/2;
  const censusStats = new Map(districts.map(item=>{
    const polygons=item.geometry.type==="Polygon"?[item.geometry.coordinates]:item.geometry.coordinates;
    const area=polygons.reduce((sum,[outer,...holes])=>sum+ringArea(outer)-holes.reduce((n,h)=>n+ringArea(h),0),0);
    const stats=TG_CENSUS[item.en];
    return [item.en,{...stats,density:stats.population/area}];
  }));
  const censusPalette = ["#e5edf5","#b6d3e9","#7eafd3","#528bbb","#316392","#214765"];
  const censusMeasures = {
    population:{title:"2011 population",thresholds:[500000,800000,1100000,1600000,2500000],value:d=>d.population,format:inNumber},
    density:{title:"2011 residents per km² (mapped area)",thresholds:[140,220,320,500,1000],value:d=>d.density,format:x=>inNumber(Math.round(x))},
    literacy:{title:"2011 literacy rate",thresholds:[55,60,65,70,80],value:d=>d.literacy,format:x=>x.toFixed(1)+"%"},
    urban:{title:"2011 urban population share",thresholds:[10,20,30,45,65],value:d=>100*d.urban/d.population,format:x=>x.toFixed(1)+"%"}
  };
  const places = TG_PLACES.map(p=>({...p,coord:[p.lon,p.lat]}));
  const admin = globalThis.AtlasAdmin;
  const all = [...places,...districts,...assembly,...proposals,...parliament,...mpProposals,...admin.mandals.values(),...admin.villages];
  const nameKey = name => (name || "").normalize().toLowerCase();
  const searchIndex = all.map(item=>({
    item, english:nameKey(item.en), telugu:nameKey(item.te),
    context:nameKey([item.mandal?.en,item.district,...mpSourceNames(item)].filter(Boolean).join(" ")),
    code:item.kind==="Proposal"?"p"+seatNumber(item):item.kind==="MP proposal"?nameKey(seatNumber(item)):
      item.kind==="Parliament"?"ls"+seatNumber(item):String(item.lgd || item.id || "")
  }));
  const mandalOn = $("mandal"), villageOn = $("village");
  const adminStyles = {
    Mandal:{group:"mandals",minZoom:2.2,labels:3.3,input:mandalOn,stroke:"#98612f",fill:"#e3bb78"},
    Village:{group:"villages",minZoom:8,labels:10,input:villageOn,stroke:"#3b746c",fill:"#88bdb0"}
  };
  const renderedAdmin = {Mandal:new Map(),Village:new Map()};
  const adminVisible = {Mandal:[],Village:[]};
  const neighbors = [
    {en:"Maharashtra",te:"మహారాష్ట్ర",coord:[77.9,19.58]},
    {en:"Karnataka",te:"కర్ణాటక",coord:[76.85,17.25]},
    {en:"Chhattisgarh",te:"ఛత్తీస్‌గఢ్",coord:[81.37,18.95]},
    {en:"Andhra Pradesh",te:"ఆంధ్ర ప్రదేశ్",coord:[80.32,16.43]}
  ];
  const districtOn = $("district"), assemblyOn = $("assembly"), view = $("view");
  const districtBox = districts.reduce((b,a)=>[Math.min(b[0],a.bounds[0]),Math.min(b[1],a.bounds[1]),Math.max(b[2],a.bounds[2]),Math.max(b[3],a.bounds[3])],[Infinity,Infinity,-Infinity,-Infinity]);
  let width=1,height=1,base=1,zoom=1,center=[0,0],selection=null,drawId=0,labelHits=[];
  const nodes=new Map(), coarse=.24;
  const palette=["#ccd9b8","#e7d2b6","#c1d9d8","#dbd1df","#eadfae","#c4d6c4","#e4c9bf","#c8d6e1"];
  const colors=[];
  for(const item of districts) {
    const near=districts.slice(0,item.index).sort((a,b)=>distance(a.coord,item.coord)-distance(b.coord,item.coord)).slice(0,5);
    let c=item.index % palette.length;
    while (near.some(other=>colors[other.index]===c)) c=(c+1)%palette.length;
    colors.push(c);
  }
  function distance(a,b){return (a[0]-b[0])**2+(a[1]-b[1])**2;}
  function pathNode(parent,g,attrs,tol=coarse) {
    const p=document.createElementNS(ns,"path");
    p.setAttribute("d",G.path(g,tol));
    p.setAttribute("fill-rule","evenodd");
    for(const [k,v] of Object.entries(attrs)) p.setAttribute(k,v);
    $(parent).append(p);
    return p;
  }
  for(const feature of globalThis.TG_CONTEXT?.features||[]) {
    const k=feature.properties.kind;
    const parent=k==="border"?"land":"water";
    const attr=k==="border"?{fill:"none",stroke:"#b9bcb0","stroke-width":1.1,"stroke-dasharray":"4 3"}:
      {fill:k==="lake"?"#a9ced2":"none",stroke:"#89b6be","stroke-width":k==="lake"?1:1.45,opacity:.85};
    pathNode(parent,feature.geometry,attr,.07);
  }
  districts.forEach(item=>{
    const p=pathNode("land",item.geometry,{fill:palette[colors[item.index]],stroke:"#819078","stroke-width":.65});

    p.id="district-"+item.index;

    // Separate boundary stroke can be brought above the assembly fills.
    const outline=pathNode("edges",item.geometry,{fill:"none",stroke:"#66775f","stroke-width":1.05});
    nodes.set(item,{p,outline,quality:0});
  });
  assembly.forEach(item=>{
    const p=pathNode("seats",item.geometry,{fill:"#dfd3e2","fill-opacity":0,stroke:"#785c80","stroke-width":1,"stroke-dasharray":"3 2"});
    nodes.set(item,{p,quality:0});
  });
  proposals.forEach(item=>{
    const shades=["#dcd0e4","#d4e3bc","#f0d8b3","#c4dce4","#edd4d0","#d7e1d6","#eee4ba"];
    pathNode("proposals",item.geometry,{fill:shades[item.index%shades.length],stroke:"#655569","stroke-width":.95},0);
  });
  const parliamentPaths = parliament.map(item=>pathNode("parliament-areas",item.geometry,{
    fill:["#d1dee9","#dbe8d1","#e8e0cd","#ddd5e8"][item.index%4],stroke:"#254876","stroke-width":1.35
  },0));
  for (const item of mpProposals) pathNode("mp-proposals",item.geometry,{
    fill:["#cce8e3","#e5e4bf","#cadbe8","#dce5c9","#dfd6e8"][item.index%5],
    stroke:"#28585d","stroke-width":1.15
  },0);
  function screen(coord) {
    const [x,y]=G.project(coord),s=base*zoom;
    return [(x-center[0])*s+width/2,(y-center[1])*s+height/2];
  }
  function world(x,y){return [center[0]+(x-width/2)/(base*zoom),center[1]+(y-height/2)/(base*zoom)];}
  function schedule(){if(!drawId) drawId=requestAnimationFrame(draw);}
  function clampCenter(){
    const nw=G.project([districtBox[0],districtBox[3]]),se=G.project([districtBox[2],districtBox[1]]);
    center=[Math.max(nw[0]-60,Math.min(se[0]+60,center[0])),Math.max(nw[1]-60,Math.min(se[1]+60,center[1]))];
  }
  function zoomAt(value,x=width/2,y=height/2) {
    const before=world(x,y);
    zoom=Math.max(.72,Math.min(128,value));
    const after=world(x,y);
    center=[center[0]+before[0]-after[0],center[1]+before[1]-after[1]];
    clampCenter();schedule();
  }
  function fit(){
    const [w,s,e,n]=districtBox;
    center=G.project([(w+e)/2,(s+n)/2]);
    zoom=1;
    closeDetail();schedule();
  }
  function resize(){
    width=view.clientWidth;height=view.clientHeight;
    const [w,s,e,n]=districtBox;
    const [left,top]=G.project([w,n]),[right,bottom]=G.project([e,s]);
    base=Math.min(width*(width<500?.87:.80)/(right-left),height*(height<440?.79:.87)/(bottom-top));
    schedule();
  }
  function updatePaths() {
    const quality=zoom<3?0:zoom<12?1:2;
    const lo=G.unproject(world(-40,height+40)),hi=G.unproject(world(width+40,-40));
    for(const [item,node] of nodes) {
      if(item.kind==="Assembly" && !assemblyOn.checked) continue;
      const [w,s,e,n]=item.bounds;
      if(e<lo[0]||w>hi[0]||n<lo[1]||s>hi[1]||node.quality===quality) continue;
      const d=G.path(item.geometry,[coarse,.04,0][quality]);
      node.p.setAttribute("d",d);
      node.outline?.setAttribute("d",d);
      node.quality=quality;
    }
  }
  function renderAdmin() {
    const lo=G.unproject(world(-16,height+16)), hi=G.unproject(world(width+16,-16));
    const extent=[lo[0],lo[1],hi[0],hi[1]];
    for (const [kind,style] of Object.entries(adminStyles)) {
      const target=renderedAdmin[kind];
      const visible=style.input.checked && zoom>=style.minZoom ? admin.query(extent,kind) : new Set();
      adminVisible[kind]=visible;
      for (const [item,node] of target) if (!visible.has(item)) {
        node.remove();target.delete(item);
      }
      for (const item of visible) if (!target.has(item)) {
        target.set(item,pathNode(style.group,item.geometry,{
          fill:style.fill,"fill-opacity":.08,stroke:style.stroke,"stroke-opacity":.79,
          "stroke-width":kind==="Village"?.85:1.25
        },0));
      }
    }
    $("map-status").textContent=[
      mandalOn.checked && zoom<adminStyles.Mandal.minZoom ? "Zoom in to see mandal boundaries." : "",
      villageOn.checked && zoom<adminStyles.Village.minZoom ? "Zoom in to see village boundaries." : ""
    ].filter(Boolean).pop() || "";
  }
  function draw() {
    drawId=0;
    const z=base*zoom;
    $("geo").setAttribute("transform","translate("+(width/2-center[0]*z)+" "+(height/2-center[1]*z)+") scale("+z+")");
    updatePaths();
    renderAdmin();
    renderLabels();
    const kmPerPixel=1.112/z;
    const maxKm=(width<470?52:85)*kmPerPixel;
    const power=10**Math.floor(Math.log10(maxKm));
    const km=([5,2,1].find(m=>m*power<=maxKm)||1)*power;
    $("scale-text").textContent=km>=1?km+" km":Math.round(km*1000)+" m";
    $("scale-bar").style.width=(km/kmPerPixel)+"px";
    $("zoom-out").disabled=zoom<=.72;
    $("zoom-in").disabled=zoom>=128;
  }
  const names = item=>(item.kind==="Assembly" || viewForSeat[item.kind])?seatNumber(item)+" · "+item.en:item.en;
  function labelContent(parent,en,te){
    parent.append(document.createTextNode(en));
    if (!te) return;
    const small=document.createElement("small");small.lang="te";small.textContent=te;parent.append(small);
  }
  const measure=document.createElement("canvas").getContext("2d");
  function labelDimensions(en,te,size){
    measure.font="600 "+size+"px Segoe UI, sans-serif";
    const english=measure.measureText(en).width;
    measure.font="500 "+(size*.82)+"px Nirmala UI, sans-serif";
    return Math.max(english,measure.measureText(te || "").width)+10;
  }
  function renderLabels(){
    const occupied=[],frag=document.createDocumentFragment(),usedNames=new Set();
    labelHits=[];
    function put(item,className,size,point=false,numberOnly=false){
      const [x,y]=screen(item.coord),en=numberOnly?seatNumber(item):names(item),te=numberOnly?"":item.te,w=labelDimensions(en,te,size);
      const top=point?y-5:y-size*1.25;
      const r=[x-w/2,top,x+w/2,top+size*2.4+5];
      if(r[0]<2||r[2]>width-2||r[1]<2||r[3]>height-2) return;
      if(occupied.some(b=>r[0]<b[2]&&r[2]>b[0]&&r[1]<b[3]&&r[3]>b[1]))return;
      if(usedNames.has(en.toLowerCase()) && !point)return;
      occupied.push(r);usedNames.add(en.toLowerCase());
      const el=document.createElement("div");el.className=className;
      el.style.left=x+"px";el.style.top=y+"px";labelContent(el,en,te);frag.append(el);
      if(item.kind)labelHits.push({r,item});
    }
    if(selection?.item && selection.coord && !selection.item.geometry)put(selection.item,"map-label point selected",14,true);
    const seatView=seatViews[mode.value];
    if (seatView?.concept) {
      const className=mode.value==="mp-scenario"?"map-label proposal mp-proposal":"map-label proposal";
      if (seatView.areas.includes(selection?.item)) put(selection.item,className,12,false,true);
      for (const item of seatView.areas) if (item!==selection?.item) put(item,className,11,false,true);
    }
    if (mode.value==="parliament" || parliamentOn.checked) {
      for (const item of parliament) put(item,"map-label area parliament-label",12);
    }
    const pointLabels=places.filter(p=>p!==selection?.item && (p.rank===1||zoom>=[0,0,1.65,3,6][p.rank]));
    const capitals=pointLabels.filter(p=>p.en==="Hyderabad");
    for(const p of capitals)put(p,"map-label point capital",17,true);
    for (const kind of ["Village","Mandal"]) if (zoom>=adminStyles[kind].labels) {
      for (const item of adminVisible[kind]) {
        if (admin.anchor(item)) put(item,"map-label area "+kind.toLowerCase()+"-label",12);
      }
    }
    if(assemblyOn.checked && zoom>=1.6) {
      for(const a of assembly) put(a,"map-label area seat",12);
    }
    for(const p of pointLabels.filter(p=>p.en!=="Hyderabad"))put(p,"map-label point",13,true);
    if(districtOn.checked && !seatView)for(const d of districts)put(d,"map-label area",12);
    if(assemblyOn.checked && zoom<1.6)for(const a of assembly)put(a,"map-label area seat",12);
    for(const s of neighbors)put(s,"state-label",15);
    $("labels").replaceChildren(frag);
  }
  function applyLayers(){
    const thematic = mode.value==="census";
    const seatView = seatViews[mode.value];
    const scenario = seatView?.concept;
    const parliamentView = mode.value==="parliament";
    const showParliament = parliamentView || parliamentOn.checked;
    const measures = censusMeasures[metric.value];
    $("proposals").style.display=mode.value==="scenario"?"":"none";
    $("mp-proposals").style.display=mode.value==="mp-scenario"?"":"none";
    $("parliament-areas").style.display=showParliament?"":"none";
    for (const path of parliamentPaths) {
      path.setAttribute("fill-opacity",parliamentView?.83:0);
      path.setAttribute("stroke-dasharray",parliamentView?"none":"6 3");
    }
    $("census-controls").hidden=!thematic;
    $("scenario-controls").hidden=!seatView;
    if (seatView) {
      $("seat-list-open").textContent="Browse "+seatView.areas.length+" seats";
      $("seat-view-note").textContent=mode.value==="mp-scenario"
        ?"Neighboring Lok Sabha seats can share whole Assembly segments to balance estimated 2011 populations."
        :scenario?"Conceptual boundaries. Population estimates use the 2011 grid."
        :"2024 seat reference with estimated 2011 populations and links to overlapping proposals.";
    }
    const themeKey=$("thematic-key");
    themeKey.hidden=!thematic && !scenario;
    themeKey.replaceChildren();
    if (scenario) themeKey.textContent=mode.value==="mp-scenario"
      ?"Lok Sabha concept · population deviation "+deviationText(Math.min(...mpDeviations))+" to "+deviationText(Math.max(...mpDeviations))
      :"Conceptual Assembly · WorldPop grid estimates · 2011";
    if (thematic) {
      const title=document.createElement("strong");title.textContent=measures.title;
      const scale=document.createElement("div");scale.className="theme-swatches";
      for (const [i,color] of censusPalette.entries()) {
        const block=document.createElement("i");block.style.background=color;
        const floor=measures.thresholds[i-1],cap=measures.thresholds[i];
        block.title=floor===undefined?"Below "+measures.format(cap):cap===undefined?measures.format(floor)+" or more":measures.format(floor)+" to below "+measures.format(cap);
        scale.append(block);
      }
      const range=document.createElement("div");range.className="theme-range";
      for (const edge of ["< "+measures.format(measures.thresholds[0]),"≥ "+measures.format(measures.thresholds.at(-1))]) {
        const span=document.createElement("span");span.textContent=edge;range.append(span);
      }
      themeKey.append(title,scale,range);
    }
    $("seats").style.display=assemblyOn.checked?"":"none";
    $("edges").style.display=districtOn.checked?"":"none";
    for(const d of districts){
      const node=nodes.get(d).p;
      const census=censusStats.get(d.en);
      const classIndex=thematic && census?measures.thresholds.filter(n=>measures.value(census)>=n).length:0;
      node.setAttribute("fill",thematic?censusPalette[classIndex]:districtOn.checked?palette[colors[d.index]]:"#e1e6d5");
      node.setAttribute("stroke",districtOn.checked?"#819078":"none");
    }
    for(const a of assembly){
      const p=nodes.get(a).p;
      p.setAttribute("fill",palette[(a.id*3)%palette.length]);
      p.setAttribute("fill-opacity",districtOn.checked||thematic||seatView?0:.75);
      p.setAttribute("stroke-dasharray",districtOn.checked||thematic||seatView?"3 2":"none");
    }
    $("key-dist").hidden=!districtOn.checked;$("key-ac").hidden=!assemblyOn.checked;$("key-pc").hidden=!showParliament;
    $("key-mandal").hidden=!mandalOn.checked;$("key-village").hidden=!villageOn.checked;
    schedule();
  }
  function row(label,item,missing="Outside mapped coverage") {
    const line=document.createElement("div");line.className="detail-row";
    const text=document.createElement("span");text.textContent=label;line.append(text);
    if(item) labelContent(line,names(item),item.te);
    else line.append(missing);
    return line;
  }
  function detailValue(card,label,value) {
    const el=document.createElement("div");el.className="detail-row";
    const title=document.createElement("span");title.textContent=label;
    el.append(title,value);card.append(el);
  }
  function censusDetail(card,item) {
    const census=censusStats.get(item.en);
    if (!census) return;
    detailValue(card,"2011 population",inNumber(census.population));
    detailValue(card,"Rural and urban",inNumber(census.rural)+" rural · "+inNumber(census.urban)+" urban");
    detailValue(card,"Density across mapped area",inNumber(Math.round(census.density))+" / km²");
    detailValue(card,"Literacy rate",census.literacy.toFixed(2)+"%");
  }
  function proposalDetail(card,item) {
    const target=seatViews[viewForSeat[item.kind]].target, delta=100*(item.population/target-1);
    if (item.parentPortions) {
      detailValue(card,"Estimated 2011 population",inNumber(item.population));
      detailValue(card,"Deviation from "+inNumber(Math.round(target)),deviationText(delta));
      for (const [index,portion] of item.parentPortions.entries()) {
        const source=mpBaseline.get(portion.id);
        detailValue(card,index===0?"Largest existing Lok Sabha contribution":"Additional existing Lok Sabha contribution",
          source.en+" · "+inNumber(portion.population)+" ("+(100*portion.population/item.population).toFixed(1)+"%)");
      }
      const segments=document.createElement("details");segments.className="detail-villages";
      const summary=document.createElement("summary");summary.textContent=item.segments.length+" existing Assembly segments";
      const list=document.createElement("ul");
      for (const segment of item.segments) {
        const li=document.createElement("li");labelContent(li,seatNumber(segment)+" · "+segment.en,segment.te);list.append(li);
      }
      segments.append(summary,list);card.append(segments);
    } else {
      detailValue(card,"Districts in model",item.district);
      detailValue(card,"Estimated 2011 population",inNumber(item.population));
      detailValue(card,"Deviation from "+inNumber(Math.round(target)),deviationText(delta));
    }
    const disclosure=document.createElement("details");disclosure.className="detail-villages";
    const summary=document.createElement("summary");summary.textContent="Villages by mapped reference point";
    disclosure.append(summary);card.append(disclosure);
    disclosure.addEventListener("toggle",()=>{
      if (!disclosure.open) return;
      const villages=[...admin.query(item.bounds,"Village")].filter(v=>G.contains(item,admin.anchor(v)));
      const note=document.createElement("p");
      note.textContent=villages.length+" matched villages. Assignment uses a point inside each village. A seat line can cross a village.";
      const list=document.createElement("ul");
      for (const v of villages) {
        const li=document.createElement("li");labelContent(li,v.en,v.te);list.append(li);
      }
      disclosure.append(note,list);
    },{once:true});
  }
  function closeDetail(){
    selection=null;$("detail").hidden=true;$("highlight").replaceChildren();
    document.querySelectorAll(".place-btn.active").forEach(el=>el.classList.remove("active"));schedule();
  }
  function showSelection(item,coord,focus=false) {
    closeDetail();
    selection={item,coord};
    const adminLayer=item && adminStyles[item.kind];
    const seatMode=viewForSeat[item?.kind];
    // In a comparison view, opening an existing Lok Sabha seat keeps both layers visible.
    if (seatMode && mode.value!==seatMode && !(item.kind==="Parliament" && parliamentOn.checked && !focus)) {
      mode.value=seatMode;
      applyLayers();
    }
    if (adminLayer && item.geometry) {
      adminLayer.input.checked=true;
      applyLayers();
    }
    if(item?.kind==="District"&&!districtOn.checked){districtOn.checked=true;applyLayers();}
    if(item?.kind==="Assembly"&&!assemblyOn.checked){assemblyOn.checked=true;applyLayers();}
    if(focus && coord){
      center=G.project(coord);
      if(item.geometry){
        const [w,s,e,n]=item.bounds;
        const [l,t]=G.project([w,n]),[r,b]=G.project([e,s]);
        const z=Math.min(width*.74/(r-l),height*.7/(b-t))/base;
        zoom=Math.max(adminLayer?.labels || 1,Math.min(128,z));
        center=[(l+r)/2,(b+t)/2];
      }else zoom=item.kind==="Landmark"||item.kind==="Locality"?24:7;
    }
    if (focus && window.matchMedia("(max-width:640px)").matches) $("map").scrollIntoView({block:"start"});
    const card=$("detail");card.replaceChildren();
    const close=document.createElement("button");close.type="button";close.className="detail-close";close.setAttribute("aria-label","Close selection");close.innerHTML=icon("close");close.onclick=closeDetail;
    const type=document.createElement("div");type.className="detail-kind";type.textContent=item?.kind==="Proposal"?"Conceptual seat":item?.kind==="MP proposal"?"Conceptual Lok Sabha seat":
      item?.kind==="Parliament"?"Existing Lok Sabha constituency":item?.kind==="Assembly"?"Assembly constituency":item?.kind||"Map point";
    const name=document.createElement("div");name.className="detail-name";name.textContent=item?names(item):coord[1].toFixed(4)+"° N, "+coord[0].toFixed(4)+"° E";
    card.append(close,type,name);
    if(item?.te){const tel=document.createElement("div");tel.lang="te";tel.className="detail-te";tel.textContent=item.te;card.append(tel);}
    if (item?.kind==="District") censusDetail(card,item);
    if (item?.kind==="Proposal" || item?.kind==="MP proposal") proposalDetail(card,item);
    if (item?.kind==="Parliament") {
      const parent=mpBaseline.get(item.id);
      const related=withMpSource(item.id);
      detailValue(card,"2024 seat category",item.category);
      detailValue(card,"Estimated 2011 population",inNumber(parent.population));
      detailValue(card,"Proposed seats with segments from here",String(related.length));
      const detail=document.createElement("div");detail.className="detail-row";
      const choices=document.createElement("div");choices.className="related-seats";
      for (const child of related) {
        const button=document.createElement("button");button.type="button";button.textContent=seatNumber(child);
        button.onclick=()=>showSelection(child,child.coord,true);choices.append(button);
      }
      detail.append(choices);card.append(detail);
    }
    if (adminLayer) {
      const line=(label,value)=>{
        const el=document.createElement("div");el.className="detail-row";
        const title=document.createElement("span");title.textContent=label;
        el.append(title,value);card.append(el);
      };
      if (item.mandal) line("Mandal",item.mandal.en);
      line("District",item.district);
      line("LGD code",String(item.lgd));
      const note=document.createElement("div");note.className="detail-note";
      note.textContent=(item.geometry ? "Matched boundary from the source dataset." : "Boundary unavailable for this LGD record.")
        + (item.te && !item.officialTelugu ? " Telugu is transliterated." : "");
      card.append(note);
    }
    if(!adminLayer && !item?.geometry) {
      const district = districts.find(d=>G.contains(d,coord));
      const seat = assembly.find(a=>G.contains(a,coord));
      const urbanReview = ["Thousand Pillar Temple","Hanumakonda"].some(name=>{
        const anchor=places.find(p=>p.en===name);
        return anchor && distance(anchor.coord,coord)<.0005;
      });
      card.append(row("District",district));
      const seatView=seatViews[mode.value];
      if (seatView?.concept) {
        const proposal=seatView.areas.find(item=>G.contains(item,coord));
        card.append(row("Conceptual seat",proposal,"Outside modeled grid"));
      }
      if (mode.value==="parliament" || mode.value==="mp-scenario" || parliamentOn.checked) {
        const seat=parliament.find(item=>G.contains(item,coord));
        card.append(row("Existing Lok Sabha seat",seat));
      }
      if (mode.value==="census" && district) censusDetail(card,district);
      if (mandalOn.checked) {
        const matches=admin.at(coord,"Mandal");
        card.append(row("Mandal",matches.length===1?matches[0]:null,matches.length?"Overlapping source boundaries":"Boundary unavailable here"));
      }
      if (villageOn.checked) {
        const matches=admin.at(coord,"Village");
        card.append(row("Village",matches.length===1?matches[0]:null,matches.length?"Overlapping source boundaries":"Boundary unavailable here"));
      }
      card.append(row("MLA constituency",urbanReview?null:seat,
        urbanReview?"Boundary under review near Hanumakonda":"Outside mapped coverage"));
      const [x,y]=G.project(coord);
      const mark=document.createElementNS(ns,"path");mark.setAttribute("d","M"+x+" "+y+"l0.00001 0");
      mark.setAttribute("stroke","#36578a");mark.setAttribute("stroke-width","9");mark.setAttribute("stroke-linecap","round");$("highlight").append(mark);
    }else if(item?.geometry) pathNode("highlight",item.geometry,{fill:"#5976a2","fill-opacity":.13,stroke:"#344f7a","stroke-width":2},0);
    card.hidden=false;
    document.querySelectorAll(".place-btn").forEach(el=>el.classList.toggle("active",el.dataset.place===item?.en));
    dismissSearch();schedule();
  }
  const popularNames=[["Hyderabad","city",""],["Charminar","landmark","warm"],["Warangal Fort","fort","green"],["Ramappa Temple","landmark","purple"]];
  for(const [name,glyph,color] of popularNames){
    const item=places.find(p=>p.en===name);if(!item)continue;
    const b=document.createElement("button");b.className="place-btn";b.dataset.place=name;
    b.innerHTML='<span class="place-icon '+color+'">'+icon(glyph)+'</span><span class="place-name"></span><svg class="chev"><use href="#i-chevron"/></svg>';
    labelContent(b.querySelector(".place-name"),item.en,item.te);b.onclick=()=>showSelection(item,item.coord,true);$("popular").append(b);
  }
  const input=$("search"), results=$("results");
  function dismissSearch(){results.hidden=true;}
  function search(){
    const q=input.value.trim().normalize().toLowerCase();
    if(!q){dismissSearch();return;}
    const tokens=q.split(/\s+/);
    const hits=[];
    for (const entry of searchIndex) {
      const {item,english,telugu,context,code}=entry;
      let score;
      if (english===q || telugu===q || (code===q || (code && /^\d+$/.test(q) && Number(q)===Number(code)))) score=0;
      else if (english.startsWith(q) || telugu.startsWith(q)) score=1;
      else if (english.includes(q) || telugu.includes(q)) score=2;
      else if (tokens.length>1 && tokens.some(token=>english.includes(token)||telugu.includes(token))
        && tokens.every(token=>(english+" "+telugu+" "+context).includes(token))) score=3;
      if (score!==undefined) hits.push({item,score});
    }
    hits.sort((a,b)=>a.score-b.score);
    results.replaceChildren();results.hidden=false;
    if(!hits.length){const msg=document.createElement("div");msg.className="empty";msg.textContent="No matching place or boundary.";results.append(msg);}
    for(const {item} of hits.slice(0,25)) {
      const b=document.createElement("button");b.className="result";
      const n=document.createElement("span");n.className="names";labelContent(n,names(item),item.te);
      if (item.lgd) {
        const meta=document.createElement("span");meta.className="result-meta";
        meta.textContent=[item.mandal?.en,item.district].filter(Boolean).join(" · ");
        n.append(meta);
      }
      const type=document.createElement("span");type.className="type";type.textContent=item.kind;
      b.append(n,type);b.onclick=()=>{input.value=item.en;showSelection(item,item.lgd?admin.anchor(item):item.coord,true);};results.append(b);
    }
  }
  input.oninput=search;input.onfocus=search;
  document.addEventListener("pointerdown",e=>{if(!e.target.closest(".search-box"))dismissSearch();});
  document.addEventListener("keydown",e=>{
    if(e.key==="/"&&!$("sources").open && e.target!==input){e.preventDefault();input.focus();}
    if(e.key==="Escape"){dismissSearch();if(results.contains(document.activeElement))input.focus();}
  });

  document.querySelector(".search-box").addEventListener("keydown",e=>{
    const buttons=[...results.querySelectorAll("button")];
    if(results.hidden)return;
    if(e.key==="Enter"&&e.target===input&&buttons[0]){e.preventDefault();buttons[0].click();}
    if(e.key==="ArrowDown"||e.key==="ArrowUp"){
      e.preventDefault();const index=buttons.indexOf(document.activeElement);
      buttons[(index+(e.key==="ArrowDown"?1:-1)+buttons.length)%buttons.length]?.focus();
    }
  });
  function local(e){const r=view.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top];}
  function pick(x,y) {
    const hit=labelHits.find(({r})=>x>=r[0]&&x<=r[2]&&y>=r[1]&&y<=r[3]);
    if(hit){showSelection(hit.item,hit.item.coord);return;}
    const coord=G.unproject(world(x,y));
    const themeAreas=seatViews[mode.value]?.areas || (mode.value==="census"?districts:null);
    if (themeAreas) {
      const selected=themeAreas.find(item=>G.contains(item,coord));
      if (selected) {showSelection(selected,coord);return;}
    }
    for (const kind of ["Village","Mandal"]) {
      const style=adminStyles[kind];
      if (!style.input.checked || zoom<style.minZoom) continue;
      const matches=admin.at(coord,kind);
      if (matches.length===1) {showSelection(matches[0],coord);return;}
      if (matches.length>1) break;
    }
    showSelection(null,coord);
  }
  const pointers=new Map();let moved=false,origin=[0,0];
  function midpoint(points){return [(points[0][0]+points[1][0])/2,(points[0][1]+points[1][1])/2];}
  view.onpointerdown=e=>{
    if(e.button!==0)return;
    const point=local(e);if(!pointers.size){origin=point;moved=false;}
    pointers.set(e.pointerId,point);if(pointers.size>1)moved=true;
    view.setPointerCapture(e.pointerId);view.classList.add("dragging");
  };
  view.onpointermove=e=>{
    if(!pointers.has(e.pointerId))return;
    const old=[...pointers.values()],prev=pointers.get(e.pointerId),pos=local(e);
    pointers.set(e.pointerId,pos);const cur=[...pointers.values()];
    if(cur.length===1){
      if(Math.hypot(pos[0]-origin[0],pos[1]-origin[1])>4)moved=true;
      if(moved){center[0]-=(pos[0]-prev[0])/(base*zoom);center[1]-=(pos[1]-prev[1])/(base*zoom);}
    }else if(cur.length===2){
      const before=midpoint(old),after=midpoint(cur);
      const ratio=Math.sqrt(distance(cur[0],cur[1])/Math.max(.01,distance(old[0],old[1])));
      zoomAt(zoom*ratio,...before);
      center[0]-=(after[0]-before[0])/(base*zoom);center[1]-=(after[1]-before[1])/(base*zoom);
    }
    clampCenter();schedule();
  };
  function endPointer(e,cancelled){
    if(!pointers.delete(e.pointerId))return;
    if(!pointers.size){view.classList.remove("dragging");if(!moved&&!cancelled)pick(...local(e));}
  }
  view.onpointerup=e=>endPointer(e,false);view.onpointercancel=e=>endPointer(e,true);
  view.addEventListener("wheel",e=>{e.preventDefault();zoomAt(zoom*Math.exp(-Math.sign(e.deltaY)*.18),...local(e));},{passive:false});
  view.ondblclick=e=>{closeDetail();zoomAt(zoom*2,...local(e));};
  view.onkeydown=e=>{
    const offset=70/(base*zoom);
    switch(e.key){
      case "ArrowLeft":center[0]-=offset;break;case "ArrowRight":center[0]+=offset;break;
      case "ArrowUp":center[1]-=offset;break;case "ArrowDown":center[1]+=offset;break;
      case "+":case "=":zoomAt(zoom*1.6);break;case "-":zoomAt(zoom/1.6);break;
      case "Home":fit();break;case "Escape":closeDetail();break;default:return;
    }
    e.preventDefault();clampCenter();schedule();
  };
  $("zoom-in").onclick=()=>zoomAt(zoom*1.6);$("zoom-out").onclick=()=>zoomAt(zoom/1.6);$("fit").onclick=fit;
  districtOn.onchange=assemblyOn.onchange=parliamentOn.onchange=mandalOn.onchange=villageOn.onchange=()=>{closeDetail();applyLayers();};
  $("district-count").textContent=districts.length;$("assembly-count").textContent=assembly.length;
  const mappedMandals=Object.keys(TG_ADMIN.mandalShapes).length;
  const mappedVillages=Object.keys(TG_ADMIN.villageShapes).length;
  $("mandal-count").textContent=admin.mandals.size.toLocaleString("en-IN");
  $("village-count").textContent=admin.villages.length.toLocaleString("en-IN");
  $("coverage").textContent="Boundaries for "+mappedMandals.toLocaleString("en-IN")+" mandals and "
    +mappedVillages.toLocaleString("en-IN")+" villages. Search includes all directory records.";
  mode.onchange=()=>{closeDetail();applyLayers();};
  metric.onchange=applyLayers;
  const seatDialog=$("seat-list"), seatFilter=$("seat-filter");
  function renderSeatList() {
    const q=nameKey(seatFilter.value.trim());
    const rows=$("seat-rows");rows.replaceChildren();
    const current=seatViews[mode.value];
    $("seat-list-title").textContent=current.title;
    $("seat-list-note").textContent=current.concept?"Conceptual seats based on modeled 2011 population.":"Existing seats with 2011 population estimates. Select a seat to see which proposals use its Assembly segments.";
    for (const item of current.areas) {
      const number=seatNumber(item);
      if (q && ![number,String(item.id),item.en,item.te,item.district||"",...mpSourceNames(item)].some(value=>nameKey(value).includes(q))) continue;
      const button=document.createElement("button");button.className="seat-ref-row";
      const code=document.createElement("strong");code.textContent=number;
      const label=document.createElement("span");labelContent(label,item.en,item.te);
      const pop=document.createElement("strong");pop.textContent=current.concept?inNumber(item.population):inNumber(mpBaseline.get(item.id).population);
      if (item.kind==="MP proposal") {
        const diff=document.createElement("small");diff.textContent=deviationText(100*(item.population/current.target-1));pop.append(diff);
      }
      button.append(code,label,pop);rows.append(button);
      button.onclick=()=>{seatDialog.close();showSelection(item,item.coord,true);};
    }
    if (!rows.firstChild) rows.textContent="No matching seats.";
  }
  seatFilter.oninput=renderSeatList;
  $("seat-list-open").onclick=()=>{seatFilter.value="";renderSeatList();seatDialog.showModal();};
  $("seat-list-close").onclick=()=>seatDialog.close();
  $("sources-open").onclick=()=>$("sources").showModal();$("sources-close").onclick=()=>$("sources").close();
  $("sources").onclick=e=>{if(e.target===$("sources"))$("sources").close();};
  resize();fit();applyLayers();new ResizeObserver(resize).observe(view);
})();

