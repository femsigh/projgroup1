// dijkstra's algorithm 
import {MinHeap} from './minHeap.js';

const defaultWeight = (edge) => edge.length;
 
function assertNode(graph,id,role) {
    if(!graph.hasNode(id)) throw new Error(`unknown ${role} node: ${id}`);
}

function checkWeight (w, edge){
    const edgeId = edge.id ?? `${edge.from} -> ${edge.to}`;
    if(w === Infinity) return;
    if(!Number.isFinite(w)) throw new Error(`Edge ${edgeId} produced an invalid weight`);
    if(w<0) throw new Error(`Dijkstra requires non-negative weights: edge ${edgeId} = ${w}`);
}

//Target back to source
export function reconstructPath(prev, source, target) {
    const nodes = [target];
    const edges = [];
    let cur = target;
    while (cur !== source) {
        const step = prev.get(cur);
        if(!step) return null;
        edges.push(step.edge);
        cur= step.node;
        nodes.push(cur);
    }
    return { nodes: nodes.reverse(), edges: edges.reverse()
    };
}

function results(found, cost, path, stats){
    return{
        found,
        cost: found ? cost : Infinity,
        path: found ? path.nodes : [],
        edges: found? path.edges :[],
        stats,
    };
}

//Dijkstra's algorithm wiht bin heap 
export function dijkstra(graph ,source,target,weightFn = defaultWeight){
    assertNode(graph, source, 'source');
    if(target != null) assertNode(graph, target,'target');

    const dist = new Map([[source, 0]]);
    const prev = new Map();
    const settled = new Set();
    const heap = new MinHeap();
    heap.push(0, source);
    const stats = { visited: 0, relaxations:0, heapPushes:1};

    while(heap.size >0){
        const [d, u] = heap.pop();
        if (settled.has(u))continue;
        settled.add(u);
        stats.visited++;
        if( u === target) break;

        for(const {to, edge} of graph.neighbors(u)) {
            if(settled.has(to)) continue;
            const w = weightFn(edge, u , to);
            if(w === Infinity) continue;
            checkWeight(w,edge);
            stats.relaxations++;
            const nd = d + w;
            const old = dist.get(to);
            if (old === undefined || nd < old) {
                dist.set (to,nd);
                prev.set(to,{ node: u, edge});
                heap.push(nd, to);
                stats.heapPushes++;
            }
        }
    }
    if(target == null) return{ dist, prev, stats};
    const found = settled.has(target);
    const path = found ? reconstructPath(prev, source, target): null; 
    return {
        found,
        cost: found ? dist.get(target) : Infinity,
        path: found ? path.nodes : [],
        edges: found ? path.edges :[],
         stats,
        };
}

// O(V^2) Dijkstra with linear scan instead of heap
// to compare runtime

export function dijkstraArray( graph, source, target, weightFn =defaultWeight){
    assertNode(graph, source,'source');
    assertNode(graph, target, 'target');
    const ids = [...graph.nodes.keys()];
    const n = ids.length;
    const index = new Map(ids.map((id, i) => [id, i]));
    const dist = new Float64Array(n).fill(Infinity);
    const done = new Uint8Array(n);
    const prev = new Map();
    dist[index.get(source)] = 0;
    const stats = {visited:0, relaxations: 0, heapPushes: 0};
    const t = index.get(target);

    for(let iter=0; iter < n; iter++){
        let u=-1, best = Infinity;
        for (let i =0; i<n;i++){
            if(!done[i] && dist[i] <best) {
                best = dist[i]; u = i;
            }
        }
        if(u === -1) break;
        done[u] = 1;
        stats.visited++;
        if(u=== t) break;
        for (const {to, edge} of graph.neighbors(ids[u])){
            const v = index.get(to);
            if(done[v]) continue;
            const w =weightFn(edge,ids[u],to);
            if(w === Infinity) continue;
            checkWeight(w,edge);
            stats.relaxations++;
            if(best + w <dist[v]){
                dist[v] = best + w;
                prev.set(to, {node: ids[u], edge });
            }
        }
    }
    const found = done[t] ===1;
    return results(found, dist[t], found ? reconstructPath(prev, source, target): null, stats);
}
