"""Find adjacent whole-segment groups with balanced parliamentary populations."""
from collections import Counter

import numpy as np
from scipy import ndimage, optimize, sparse

FOUR = ndimage.generate_binary_structure(2, 1)


def adjacency(grid, seat_count=119):
    # Use each segment's mainland for adjacency. Existing detached fragments
    # remain assigned to their original segment, but cannot connect two seats.
    main = grid.copy()
    for seat in range(1,seat_count+1):
        labels, count = ndimage.label(grid==seat,structure=FOUR)
        if count > 1:
            largest = np.bincount(labels.ravel())[1:].argmax()+1
            main[(labels>0)&(labels!=largest)] = 0
    graph = {seat:set() for seat in range(1,seat_count+1)}
    edges = Counter()
    for a,b in ((main[:-1,:],main[1:,:]),(main[:,:-1],main[:,1:])):
        border = (a!=b)&(a>0)&(b>0)
        for x,y in zip(a[border],b[border]):
            graph[int(x)].add(int(y))
            graph[int(y)].add(int(x))
            edges[tuple(sorted((int(x),int(y))))] += 1
    return graph, edges


def connected_candidates(graph,population,lower,upper):
    for root in graph:
        singleton = frozenset([root])
        seen = {singleton}
        stack = [(singleton,population[root-1])]
        while stack:
            seats,total = stack.pop()
            if lower <= total <= upper:
                yield seats,total
            for neighbor in set().union(*(graph[s] for s in seats))-seats:
                if neighbor <= root:
                    continue
                expanded = seats | {neighbor}
                value = total + population[neighbor-1]
                if value<=upper and expanded not in seen:
                    seen.add(expanded)
                    stack.append((expanded,value))


def balance_seats(grid,population,parents,size,target):
    graph,edges = adjacency(grid)
    candidates = list(connected_candidates(graph,population,target*.80,target*1.20))
    print("Connected candidate groups:",len(candidates),flush=True)
    # First secure a complete cover at a tight tolerance, then improve how much
    # of each proposed seat lies within its largest existing constituency.
    for tolerance in (.08,.10,.125,.15,.20):
        feasible = [(group,total) for group,total in candidates
                    if abs(total/target-1) <= tolerance + 1e-9]
        row,col,data,objective = [],[],[],[]
        for column,(group,total) in enumerate(feasible):
            row.extend([*(s-1 for s in group),119])
            col.extend([column]*(len(group)+1))
            data.extend([1]*(len(group)+1))
            parent_population = Counter()
            for seat in group:
                parent_population[parents[seat]] += population[seat-1]
            moved = (total-max(parent_population.values()))/target
            shared = sum(edges[(x,y)] for x in group for y in graph[x] if x<y and y in group)
            objective.append(moved + .13*(len(parent_population)-1) +
                             18*(total/target-1)**2 - .00075*shared)
        matrix = sparse.csc_matrix((data,(row,col)),shape=(120,len(feasible)),dtype=float)
        rhs = np.r_[np.ones(119),size]
        result = optimize.milp(
            np.asarray(objective),integrality=np.ones(len(feasible)),
            bounds=optimize.Bounds(0,1),
            constraints=optimize.LinearConstraint(matrix,rhs,rhs),
            options={"time_limit":35,"mip_rel_gap":.03},
        )
        print(f"Tolerance {tolerance:.1%}: {result.message}",flush=True)
        if result.x is not None:
            chosen = [feasible[i][0] for i in np.flatnonzero(result.x>.5)]
            if len(chosen)==size and sorted(s for g in chosen for s in g)==list(range(1,120)):
                return chosen
    raise ValueError("No valid partition of all Assembly segments found within 20%")
