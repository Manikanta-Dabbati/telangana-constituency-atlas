"""Build the numbered 179-seat scenario from Census district totals and WorldPop."""
import argparse
import json
from collections import defaultdict
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

EDGE = ((0, -1), (1, 0), (0, 1), (-1, 0))
FOUR = ndimage.generate_binary_structure(2, 1)
ROOT = Path(__file__).resolve().parent / "dist" / "data"

def read_js(path):
    source = path.read_text(encoding="utf-8-sig")
    return json.loads(source.split(" = ", 1)[1].strip().removesuffix(";"))

def largest_remainders(values, total):
    units = np.floor(values).astype(int)
    order = np.argsort(-(values - units), kind="stable")
    units[order[:total - units.sum()]] += 1
    return units

def ring_mask(ring, shape, west, north, step):
    xy = np.asarray(ring, dtype=float)
    x = (xy[:,0] - west) / step
    y = (north - xy[:,1]) / step
    result = np.zeros(shape, dtype=bool)
    for row in range(max(0, int(y.min())), min(shape[0], int(y.max()) + 1)):
        mid = row + .5
        cross = (y[:-1] > mid) != (y[1:] > mid)
        intersections = np.sort(x[:-1][cross] + (mid - y[:-1][cross]) *
                                (x[1:][cross] - x[:-1][cross]) / (y[1:][cross] - y[:-1][cross]))
        for start, end in zip(intersections[::2], intersections[1::2]):
            left = max(0, int(np.ceil(start - .5)))
            right = min(shape[1], int(np.ceil(end - .5)))
            result[row, left:right] = True
    return result

def district_grid(features, shape, west, north, step):
    district = np.full(shape, -1, dtype=int)
    for index, feature in enumerate(features):
        shape_data = feature["geometry"]
        polygons = shape_data["coordinates"]
        if shape_data["type"] == "Polygon":
            polygons = [polygons]
        region = np.zeros(shape, dtype=bool)
        for outer, *holes in polygons:
            area = ring_mask(outer, shape, west, north, step)
            for hole in holes:
                area &= ~ring_mask(hole, shape, west, north, step)
            region |= area
        district[region & (district < 0)] = index
    return district

def connected(mask):
    return ndimage.label(mask, structure=FOUR)[1] == 1

def local_mask(cells):
    start = cells.min(axis=0)
    relative = cells - start
    mask = np.zeros(tuple(relative.max(axis=0) + 1), dtype=bool)
    mask[tuple(relative.T)] = True
    return mask

def find_cut(cells, populations, left_seats, seats):
    target = populations.sum() * left_seats / seats
    best = None
    for angle in np.linspace(0, 2*np.pi, 24, endpoint=False):
        direction = np.array([np.sin(angle), np.cos(angle)])
        axis = np.round(cells @ direction, 5)
        order = np.argsort(axis, kind="stable")
        end_of_line = np.flatnonzero(np.diff(axis[order])) + 1
        if not len(end_of_line):
            continue
        prefix = np.cumsum(populations[order])
        error = abs(prefix[end_of_line - 1] - target) / target
        for j in np.argsort(error)[:16]:
            first, last = np.split(order, [end_of_line[j]])
            if len(first) < left_seats or len(last) < seats - left_seats:
                continue
            if best is not None and error[j] > best[0]:
                break
            a, b = local_mask(cells[first]), local_mask(cells[last])
            if connected(a) and connected(b):
                perimeter = sum(np.count_nonzero(mask[:,1:] != mask[:,:-1]) +
                                np.count_nonzero(mask[1:,:] != mask[:-1,:]) +
                                mask[0,:].sum() + mask[-1,:].sum() +
                                mask[:,0].sum() + mask[:,-1].sum()
                                for mask in (a,b))
                score = error[j] + .025 * perimeter / np.sqrt(len(cells))
                if best is None or score < best[0]:
                    best = score, first, last
                break
    if best is None:
        raise ValueError(f"No connected cut for {len(cells)} cells and {seats} seats")
    return best[1:]

def split(cells, weights, seats):
    if seats == 1:
        return [cells]
    left_seats = seats // 2
    first, last = find_cut(cells, weights, left_seats, seats)
    return split(cells[first], weights[first], left_seats) + split(cells[last], weights[last], seats-left_seats)

def outlines(cells):
    cells = {tuple(p) for p in cells}
    outgoing = defaultdict(set)
    for y,x in cells:
        vertices = [(x,y),(x+1,y),(x+1,y+1),(x,y+1)]
        for i,(dx,dy) in enumerate(EDGE):
            if (y+dy,x+dx) not in cells:
                outgoing[vertices[i]].add(vertices[(i+1)%4])
    rings = []
    while outgoing:
        start = min(outgoing)
        curr = start
        prev = (start[0]-1,start[1])
        ring = [start]
        while True:
            dx,dy = curr[0]-prev[0],curr[1]-prev[1]
            direction_order = [(-dy,dx),(dx,dy),(dy,-dx),(-dx,-dy)]
            options = outgoing[curr]
            link = next((curr[0]+a,curr[1]+b) for a,b in direction_order if (curr[0]+a,curr[1]+b) in options)
            options.remove(link)
            if not options:
                del outgoing[curr]
            ring.append(link)
            if link == start:
                break
            prev,curr = curr,link
        # Drop vertices along straight sections.
        ring = [cur for prev,cur,nxt in zip(ring[-2:-1]+ring,ring,ring[1:]) if not (
            (prev[0]==cur[0]==nxt[0]) or (prev[1]==cur[1]==nxt[1]))]
        rings.append(ring + [ring[0]])
    area = lambda ring: sum(x1*y2-x2*y1 for (x1,y1),(x2,y2) in zip(ring,ring[1:])) / 2
    assert sum(area(ring) for ring in rings) == len(cells)
    return sorted(rings,key=area,reverse=True)

# Table B segment names matched to statewide Assembly numbers.
PC_SEGMENTS = (
    (1,5,6,7,8,9,10), (2,3,4,22,23,24,25), (26,27,28,29,30,31,32),
    (11,12,17,18,19,20,21), (13,14,15,16,35,36,38), (33,34,37,39,40,41,42),
    (43,44,45,46,47,49,71), (57,59,60,61,62,63,70), (58,64,65,66,67,68,69),
    (50,51,52,53,54,55,56), (72,73,74,75,76,77,84), (78,79,80,81,82,83,85),
    (86,87,88,89,90,91,92), (48,93,94,95,96,97,98), (99,100,104,105,106,107,108),
    (101,102,103,109,110,111,119), (112,113,114,115,116,117,118)
)

def connected_segment_groups(area, weights, segments, seat_count):
    """Partition the seven eligible segments and minimize squared population error."""
    core_ids, _ = ndimage.label(area, structure=FOUR)
    main_id = np.bincount(core_ids.ravel())[1:].argmax() + 1
    main = core_ids == main_id
    segment_grid, ids = segments
    bounds = ndimage.find_objects(main.astype(int))[0]
    masks = [(segment_grid == seat) & area for seat in ids]
    population = [weights[mask].sum() for mask in masks]
    full = (1 << len(ids)) - 1
    target = sum(population) / seat_count
    choices = {}
    for subset in range(1,full+1):
        positions = [i for i in range(len(ids)) if subset & (1<<i)]
        mask = np.logical_or.reduce([masks[i] for i in positions])
        if connected(mask[bounds] & main[bounds]):
            error = (sum(population[i] for i in positions)/target - 1) ** 2
            choices[subset] = error, mask, tuple(ids[i] for i in positions)

    def search(remaining, count):
        if count == 1:
            return (choices[remaining][0], [remaining]) if remaining in choices else None
        best = None
        first = remaining & -remaining
        sub = (remaining-1) & remaining
        while sub:
            if sub & first and sub in choices:
                rest = search(remaining ^ sub,count-1)
                if rest:
                    error = choices[sub][0] + rest[0]
                    if best is None or error < best[0]:
                        best = error, [sub, *rest[1]]
            sub = (sub-1) & remaining
        return best

    partition = search(full,seat_count)
    if partition is None:
        raise ValueError(f"No connected grouping of Assembly segments {ids}")
    ordered = sorted(partition[1],key=lambda subset: np.argwhere(choices[subset][1]).mean(axis=0)[0])
    return [np.argwhere(choices[s][1]) for s in ordered], [choices[s][2] for s in ordered]

def grid_geometry(cells, shape, longitude, latitude):
    mask = np.zeros(shape,dtype=bool)
    mask[tuple(cells.T)] = True
    labels, count = ndimage.label(mask,structure=FOUR)
    polygons = []
    for component in range(1,count+1):
        rings = outlines(np.argwhere(labels==component))
        polygons.append([[[longitude(x),latitude(y)] for x,y in ring] for ring in rings])
    return {"type":"MultiPolygon","coordinates":polygons}

def parliament_plan(district, weights, totals, west, north, step, size):
    parents = read_js(ROOT/"parliament.js")["features"]
    assembly = read_js(ROOT/"assembly.js")["features"]
    assert sorted(seat for group in PC_SEGMENTS for seat in group) == list(range(1,120))
    assert [f["properties"]["id"] for f in parents] == list(range(1,18))
    parent_grid = district_grid(parents,weights.shape,west,north,step)
    weights = weights.copy()
    weights[parent_grid<0] = 0
    weights[district<0] = 0
    for i,total in enumerate(totals):
        inside = (district==i) & (parent_grid>=0)
        weights[inside] *= total / weights[inside].sum()
    raw = np.array([weights[parent_grid==i].sum() for i in range(len(parents))])
    parent_population = largest_remainders(raw * totals.sum()/raw.sum(), int(totals.sum()))
    target = float(totals.sum()/size)
    quotas = largest_remainders(parent_population / target,size)
    assert quotas.min() >= 1 and quotas.sum() == size
    census_segments = {f["properties"]["id"]:f for f in assembly}
    proposals = []
    allocation = []
    longitude = lambda x: round(west+x*step,7)
    latitude = lambda y: round(north-y*step,7)
    cells_count = 0
    for i,(parent,seat_count,ids) in enumerate(zip(parents,quotas,PC_SEGMENTS)):
        attrs = parent["properties"]
        area = parent_grid==i
        allocation.append({**attrs,"population":int(parent_population[i]),"seats":int(seat_count)})
        if seat_count == 1:
            groups, memberships = [np.argwhere(area)], [ids]
        else:
            segment_grid = district_grid([census_segments[s] for s in ids],weights.shape,west,north,step)
            has_segment = area & (segment_grid>=0)
            nearest = ndimage.distance_transform_edt(~has_segment,return_distances=False,return_indices=True)
            assigned = np.take(np.array(ids),segment_grid[tuple(nearest)])
            groups, memberships = connected_segment_groups(area,weights,(assigned,ids),seat_count)
        pops = np.array([weights[tuple(group.T)].sum() for group in groups])
        pops = largest_remainders(pops * parent_population[i]/pops.sum(),parent_population[i])
        for j,(group,ac_ids,population) in enumerate(zip(groups,memberships,pops),1):
            cells_count += len(group)
            suffix = "" if seat_count==1 else " "+str(j)
            mean = group.mean(axis=0)
            y,x = group[np.argmin(np.sum((group-mean)**2,axis=1))]
            props = {
                "label":[longitude(x+.5),latitude(y+.5)],
                "id":len(proposals)+1,"en":attrs["en"]+suffix,"te":attrs["te"]+suffix,
                "parentId":attrs["id"],"parent":attrs["en"],"population":int(population),
                "segments":[{"id":s,"en":census_segments[s]["properties"]["en"],
                             "te":census_segments[s]["properties"]["te"]} for s in ac_ids]
            }
            geometry = grid_geometry(group,weights.shape,longitude,latitude)
            proposals.append({"type":"Feature","properties":props,"geometry":geometry})
    assert cells_count == np.count_nonzero(parent_grid>=0)
    assert len(proposals)==size and sum(p["properties"]["population"] for p in proposals)==totals.sum()
    return {"type":"FeatureCollection","target":target,"allocation":allocation,"features":proposals}

def write_plan(payload, output, variable):
    output.write_text(f"globalThis.{variable} = "+json.dumps(payload,ensure_ascii=False,separators=(",",":"))+";\n",encoding="utf-8")
    deviations = [100*(p["properties"]["population"]/payload["target"]-1) for p in payload["features"]]
    print("Seats:",len(deviations),"Population deviations (%):",round(min(deviations),2),round(max(deviations),2))
    if "allocation" in payload:
        for parent in payload["allocation"]:
            print(parent["id"],parent["en"],parent["population"],parent["seats"])

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("worldpop_tif", type=Path)
    parser.add_argument("--chamber", choices=["assembly","parliament"], default="assembly")
    parser.add_argument("--output", type=Path)

    args = parser.parse_args()
    parliamentary = args.chamber == "parliament"
    size = 26 if parliamentary else 179
    output = args.output or ROOT / ("mp-scenario.js" if parliamentary else "scenario.js")
    variable = "TG_MP_SCENARIO" if parliamentary else "TG_SCENARIO"
    features = read_js(ROOT / "districts.js")["features"]
    census = read_js(ROOT / "census.js")
    totals = np.array([census[f["properties"]["en"]]["population"] for f in features])
    assert totals.sum() == 35003674

    with Image.open(args.worldpop_tif) as raster:
        step, step_y, _ = raster.tag_v2[33550]
        x0,y0,_,west,north,_ = raster.tag_v2[33922]
        assert step == step_y and x0 == y0 == 0 and 4326 in raster.tag_v2[34735]
        left, top = int((77-west)/step), int((north-20.1)/step)
        right, bottom = int((81.7-west)/step)+1, int((north-15.6)/step)+1
        weights = np.array(raster.crop((left,top,right,bottom)),dtype=float)
        weights[~np.isfinite(weights) | (weights<0)] = 0
    west += left * step
    north -= top * step
    district = district_grid(features, weights.shape, west, north, step)
    if parliamentary:
        write_plan(parliament_plan(district,weights,totals,west,north,step,size),output,variable)
        return
    core = district.copy()
    satellites = np.zeros(district.shape,dtype=bool)
    for i in range(len(features)):
        labels, count = ndimage.label(district==i,structure=FOUR)
        if count > 1:
            biggest = np.bincount(labels.ravel())[1:].argmax()+1
            satellites |= (labels>0) & (labels!=biggest)
    # Move contiguous satellite patches to adjacent connected district cores.
    core[satellites] = -1
    while satellites.any():
        expanded = ndimage.maximum_filter(core,footprint=FOUR)
        joined = satellites & (expanded>=0)
        if not joined.any():
            break
        core[joined] = expanded[joined]
        satellites[joined] = False
    assert all(connected(core==i) for i in range(len(features)))
    longitude = lambda x: round(west + x*step,7)
    latitude = lambda y: round(north - y*step,7)
    # These neighbors share a modeling region so that low-population Mulugu
    # can share a seat without forcing a large district-only deviation.
    names = [f["properties"]["en"] for f in features]
    combined = [names.index(name) for name in ("Jayashankar Bhupalpally","Mulugu")]
    regions = [[i] for i in range(len(features)) if i not in combined] + [combined]
    regions.sort(key=lambda ids:-max(features[i]["properties"]["label"][1] for i in ids))
    region_totals = np.array([totals[ids].sum() for ids in regions])
    quotas = largest_remainders(region_totals * size / totals.sum(), size)
    for i,total in enumerate(totals):
        subset = core==i
        weights[subset] *= total / weights[subset].sum()

    proposals = []
    cells_count = 0
    sequence = defaultdict(int)
    for ids, total, seats in zip(regions,region_totals,quotas):
        mask = np.isin(core,ids)
        assert connected(mask), [names[i] for i in ids]
        cells = np.argwhere(mask)
        groups = split(cells,weights[tuple(cells.T)],seats)
        counts = np.array([weights[tuple(p.T)].sum() for p in groups])
        pops = largest_remainders(counts*total/counts.sum(), total)
        for group, population in zip(groups,pops):
            assert connected(local_mask(group))
            cells_count += len(group)
            rings = [[[longitude(x),latitude(y)] for x,y in ring] for ring in outlines(group)]
            mean = group.mean(axis=0)
            y,x = group[np.argmin(np.sum((group-mean)**2,axis=1))]
            members = core[tuple(group.T)]
            modeled = np.bincount(members,weights=weights[tuple(group.T)],minlength=len(features))
            member_ids = sorted(set(members),key=lambda i:(-modeled[i],i))
            attrs = features[member_ids[0]]["properties"]
            sequence[attrs["en"]] += 1
            code = len(proposals)+1
            proposals.append({"type":"Feature","properties":{
                "id":code,"en":attrs["en"]+" "+str(sequence[attrs["en"]]),
                "te":attrs["te"]+" "+str(sequence[attrs["en"]]),
                "district":", ".join(names[i] for i in member_ids),"population":int(population),
                "label":[longitude(x+.5),latitude(y+.5)],
            },"geometry":{"type":"Polygon","coordinates":rings}})
    assert len(proposals) == size and cells_count == np.count_nonzero(core>=0)
    assert sum(p["properties"]["population"] for p in proposals) == totals.sum()
    payload = {"target":float(totals.sum()/size),"unassignedCells":int(satellites.sum()),
               "type":"FeatureCollection","features":proposals}
    write_plan(payload, output, variable)

if __name__ == "__main__":
    main()
