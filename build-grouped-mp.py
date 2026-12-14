"""Group the unchanged 179 conceptual MLA polygons into 26 connected MP seats."""
import importlib.util
import json
import math
import random
from collections import Counter
from pathlib import Path

import numpy as np
from scipy import optimize, sparse
from balance_parliament import adjacency

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("scenario", HERE / "build-scenario.py")
scenario = importlib.util.module_from_spec(spec)
spec.loader.exec_module(scenario)
features = scenario.read_js(scenario.ROOT / "scenario.js")["features"]
assert [f["properties"]["id"] for f in features] == list(range(1,180))
points = np.array([p for f in features for ring in f["geometry"]["coordinates"] for p in ring])
west, south = points.min(axis=0)
east, north = points.max(axis=0)
step = 1 / 120
shape = (round((north-south)/step), round((east-west)/step))
grid = scenario.district_grid(features, shape, west, north, step) + 1
assert all(scenario.connected(grid==i) for i in range(1,180))
graph, edges = adjacency(grid,179)
population = np.array([f["properties"]["population"] for f in features])
target = population.sum()/26
assert population.sum() == 35003674
def _is_connected(graph, nodes):
    """Return whether the subgraph induced by nodes is connected."""
    if not nodes:
        return False
    start = next(iter(nodes))
    stack = [start]
    seen = {start}
    while stack:
        u = stack.pop()
        for v in graph[u]:
            if v in nodes and v not in seen:
                seen.add(v)
                stack.append(v)
    return len(seen) == len(nodes)


def _group_cost(graph, edges, features, population, target, group, total):
    """Compute compactness and population balance cost for one candidate group."""
    districts = {features[s - 1]["properties"]["district"] for s in group}
    shared = sum(edges[(a, b)] for a in group for b in graph[a] if a < b and b in group)
    return 50 * (total / target - 1) ** 2 + 0.15 * abs(len(group) - 7) + 0.3 * (len(districts) - 1) - 0.0005 * shared


def _anneal_phase(rng, graph, population, groups, part, gpop, steps, t0, t_ratio, move_prob, score_fn, hard_limit=None):
    """Run simulated annealing over 1-node moves and 2-node boundary swaps."""
    for step_i in range(steps):
        temp = t0 * (t_ratio ** (step_i / steps))
        if rng.random() < move_prob:
            u = rng.randint(1, 179)
            gi = part[u]
            if len(groups[gi]) <= 5:
                continue
            nbrs = [part[v] for v in graph[u] if part[v] != gi and len(groups[part[v]]) < 9]
            if not nbrs:
                continue
            gj = rng.choice(nbrs)
            new_pi = gpop[gi] - int(population[u - 1])
            new_pj = gpop[gj] + int(population[u - 1])
            if hard_limit is not None and (hard_limit(new_pi) or hard_limit(new_pj)):
                continue
            groups[gi].remove(u)
            if not _is_connected(graph, groups[gi]):
                groups[gi].add(u)
                continue
            old_c = score_fn(groups[gi] | {u}, gpop[gi]) + score_fn(groups[gj], gpop[gj])
            groups[gj].add(u)
            new_c = score_fn(groups[gi], new_pi) + score_fn(groups[gj], new_pj)
            if new_c <= old_c or rng.random() < math.exp((old_c - new_c) / temp):
                part[u] = gj
                gpop[gi], gpop[gj] = new_pi, new_pj
            else:
                groups[gj].remove(u)
                groups[gi].add(u)
            continue

        u = rng.randint(1, 179)
        gi = part[u]
        nbrs = [part[v] for v in graph[u] if part[v] != gi]
        if not nbrs:
            continue
        gj = rng.choice(nbrs)
        cw = [w for w in groups[gj] if any(part[x] == gi for x in graph[w])]
        if not cw:
            continue
        w = rng.choice(cw)
        new_pi = gpop[gi] - int(population[u - 1]) + int(population[w - 1])
        new_pj = gpop[gj] - int(population[w - 1]) + int(population[u - 1])
        if hard_limit is not None and (hard_limit(new_pi) or hard_limit(new_pj)):
            continue
        old_c = score_fn(groups[gi], gpop[gi]) + score_fn(groups[gj], gpop[gj])
        groups[gi].remove(u)
        groups[gi].add(w)
        groups[gj].remove(w)
        groups[gj].add(u)
        if _is_connected(graph, groups[gi]) and _is_connected(graph, groups[gj]):
            new_c = score_fn(groups[gi], new_pi) + score_fn(groups[gj], new_pj)
            if new_c <= old_c or rng.random() < math.exp((old_c - new_c) / temp):
                part[u], part[w] = gj, gi
                gpop[gi], gpop[gj] = new_pi, new_pj
                continue
        groups[gi].remove(w)
        groups[gi].add(u)
        groups[gj].remove(u)
        groups[gj].add(w)


def _sa_partition(graph, edges, features, population, target, tolerance, seed):
    """Build and polish a 26-group connected partition within population tolerance."""
    rng = random.Random(seed)
    seeds = rng.sample(range(1, 180), 26)
    part = {s: i for i, s in enumerate(seeds)}
    groups = [{s} for s in seeds]
    unassigned = set(range(1, 180)) - set(seeds)
    while unassigned:
        cands = []
        for i, g in enumerate(groups):
            nbrs = [v for u in g for v in graph[u] if v in unassigned]
            if nbrs:
                cands.append((sum(population[u - 1] for u in g), i, nbrs))
        if not cands:
            return None
        _, i, nbrs = min(cands)
        v = rng.choice(nbrs)
        groups[i].add(v)
        part[v] = i
        unassigned.remove(v)

    gpop = [int(sum(population[u - 1] for u in g)) for g in groups]

    def dev_score(g, p):
        dev = abs(p / target - 1)
        pen = 50.0 if (len(g) < 5 or len(g) > 9) else 0.0
        return (dev * 20) ** 4 + (dev * 10) ** 2 + pen

    _anneal_phase(rng, graph, population, groups, part, gpop, 40000, 2.0, 0.0005, 0.55, dev_score)
    if any(len(g) < 5 or len(g) > 9 or abs(p / target - 1) > tolerance for g, p in zip(groups, gpop)):
        return None

    cost_fn = lambda g, p: _group_cost(graph, edges, features, population, target, g, p)
    over_limit = lambda p: abs(p / target - 1) > tolerance
    _anneal_phase(rng, graph, population, groups, part, gpop, 15000, 0.15, 0.01, 0.50, cost_fn, over_limit)
    return [(frozenset(g), p) for g, p in zip(groups, gpop)]


# Note: Exact LP column generation proved +/-5% is infeasible (slack=0.4286) for
# 26 connected groups of 5-9 MLAs, and HiGHS presolve stalls on all ~573k-600k
# enumerated columns. Multi-start SA + MILP recombination solves <=7.5% cleanly.
print("Searching connected 26-MP partitions of 5-9 whole conceptual MLAs", flush=True)
chosen = None
solver_status = ""
for tolerance in (0.075, 0.10):
    pool_map = {}
    best_sa = None
    best_sa_cost = float("inf")
    for seed in range(100, 160):
        sol = _sa_partition(graph, edges, features, population, target, tolerance, seed)
        if sol is None:
            continue
        sol_cost = sum(_group_cost(graph, edges, features, population, target, g, p) for g, p in sol)
        for g, p in sol:
            pool_map[g] = p
        if sol_cost < best_sa_cost:
            best_sa_cost = sol_cost
            best_sa = [g for g, _ in sol]
        if best_sa is not None and seed >= 120:
            break
    print(f"Population band {tolerance:.1%}: {len(pool_map)} pooled groups from SA", flush=True)
    if best_sa is None:
        continue
    chosen = best_sa
    solver_status = f"Simulated annealing + polish within {tolerance:.1%} (cost {best_sa_cost:.3f})"
    feasible = list(pool_map.items())
    rows, cols, values, cost = [], [], [], []
    for column, (group, total) in enumerate(feasible):
        rows.extend([s - 1 for s in group] + [179])
        cols.extend([column] * (len(group) + 1))
        values.extend([1] * (len(group) + 1))
        cost.append(_group_cost(graph, edges, features, population, target, group, total))
    matrix = sparse.csc_matrix((values, (rows, cols)), shape=(180, len(feasible)), dtype=float)
    rhs = np.r_[np.ones(179), 26]
    milp_res = optimize.milp(
        np.array(cost),
        integrality=np.ones(len(feasible)),
        bounds=optimize.Bounds(0, 1),
        constraints=optimize.LinearConstraint(matrix, rhs, rhs),
        options={"time_limit": 20, "mip_rel_gap": 0.01},
    )
    if milp_res.x is not None:
        picked = [feasible[i][0] for i in np.flatnonzero(milp_res.x > 0.5)]
        if len(picked) == 26 and sorted(s for g in picked for s in g) == list(range(1, 180)):
            chosen = picked
            solver_status = f"SA + MILP recombination within {tolerance:.1%}: {milp_res.message}"
    break
if chosen is None:
    raise RuntimeError("No complete solution found within search limits; no map written")

# Use original coordinate values for the union, preserving the MLA boundaries.
xs = {round((x-west)/step):float(x) for x,y in points}
ys = {round((north-y)/step):float(y) for x,y in points}
longitude = lambda x: xs.get(x,round(west+x*step,7))
latitude = lambda y: ys.get(y,round(north-y*step,7))
chosen.sort(key=lambda g:(-np.mean([features[s-1]["properties"]["label"][1] for s in g]),min(g)))
output = []
for code,group in enumerate(chosen,1):
    cells = np.argwhere(np.isin(grid,list(group)))
    assert scenario.connected(scenario.local_mask(cells))
    mean = cells.mean(axis=0)
    y,x = cells[np.argmin(((cells-mean)**2).sum(axis=1))]
    members = [features[s-1]["properties"] for s in sorted(group)]
    props = {"id":code,"en":f"MLA group {code}","te":f"శాసనసభ సమూహం {code}",
        "population":int(sum(m["population"] for m in members)),
        "label":[round(west+(x+.5)*step,7),round(north-(y+.5)*step,7)],
        "district":", ".join(sorted({m["district"] for m in members})),
        "segments":[{k:m[k] for k in ("id","en","te","population")} for m in members]}
    output.append({"type":"Feature","properties":props,"geometry":scenario.grid_geometry(cells,shape,longitude,latitude)})
payload = {"type":"FeatureCollection","target":float(target),"populationYear":2011,
    "method":"26 connected groups of 5–9 whole conceptual MLA seats; estimated populations inherited from the unchanged 179-seat map. Not an official delimitation.",
    "solverStatus":solver_status,"features":output}
assert sum(f["properties"]["population"] for f in output)==population.sum()
scenario.write_plan(payload,scenario.ROOT/"mp-grouped.js","TG_MP_GROUPED")
print("MLA counts:",dict(sorted(Counter(len(g) for g in chosen).items())),flush=True)
