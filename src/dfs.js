//Depth-first search (DFS) step-free navigator for wheelchair users.
//DFS answers "CAN I get there without stairs?" and returns one step-free route.
//Unlike Dijkstra it ignores edge lengths, so the route it finds is valid but not necessarily the shortest.
//Runs in O(V + E): every node is visited at most once and every edge is checked at most twice (once from each end).
import { PROFILES, accessibilityFactor } from './weights.js';
import { reconstructPath } from './dijkstra.js';

function assertNode(graph, id, role) {
    if(!graph.hasNode(id)) throw new Error(`unknown ${role} node: ${id}`);
}

//Accept a profile object or its name ('wheelchair', 'avoidStairs', ...).
function resolveProfile(profile) {
    const p = typeof profile === 'string' ? PROFILES[profile] : profile;
    if(!p) throw new Error(`Unknown profile: ${profile}`);
    return p;
}

//An edge is usable when the profile doesn't block it.
//For the wheelchair profile, stairs and slopes over 8.33% give Infinity, so they're blocked.
export function isStepFree(edge, profile = PROFILES.wheelchair) {
    return accessibilityFactor(edge, resolveProfile(profile)) !== Infinity;
}

//Find a step-free route from source to target with an iterative DFS.
//Uses an explicit stack instead of recursion, so a long path can't overflow the call stack.
export function stepFreeDFS(graph, source, target, profile = PROFILES.wheelchair) {
    assertNode(graph, source, 'source');
    assertNode(graph, target, 'target');
    const p = resolveProfile(profile);
    source = String(source);
    target = String(target);

    const visited = new Set();
    const prev = new Map();
    //Each stack entry: [node, the node we came from, the edge we used]
    const stack = [[source, null, null]];
    const stats = { visited: 0, edgesChecked: 0, blocked: 0 };

    while(stack.length > 0) {
        const [u, from, edge] = stack.pop();
        if(visited.has(u)) continue;
        visited.add(u);
        stats.visited++;
        if(from !== null) prev.set(u, { node: from, edge });
        if(u === target) break;

        //Push neighbors in reverse so the first neighbor in the list is explored first.
        const next = graph.neighbors(u);
        for(let i = next.length - 1; i >= 0; i--) {
            const { to, edge: e } = next[i];
            if(visited.has(to)) continue;
            stats.edgesChecked++;
            if(accessibilityFactor(e, p) === Infinity) { stats.blocked++; continue; }
            stack.push([to, u, e]);
        }
    }

    const found = visited.has(target);
    if(!found) return { found: false, path: [], edges: [], distance: Infinity, stats };
    const { nodes, edges } = reconstructPath(prev, source, target);
    const distance = edges.reduce((sum, e) => sum + e.length, 0);
    return { found: true, path: nodes, edges, distance, stats };
}

//Every node reachable from source without stairs (or too-steep slopes).
//One DFS answers reachability for ALL destinations at once.
export function stepFreeReachable(graph, source, profile = PROFILES.wheelchair) {
    assertNode(graph, source, 'source');
    const p = resolveProfile(profile);
    const start = String(source);
    const seen = new Set([start]);
    const stack = [start];
    while(stack.length > 0) {
        const u = stack.pop();
        for(const { to, edge } of graph.neighbors(u)) {
            if(seen.has(to) || accessibilityFactor(edge, p) === Infinity) continue;
            seen.add(to);
            stack.push(to);
        }
    }
    return seen;
}
