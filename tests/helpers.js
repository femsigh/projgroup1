//Helpers for the tests: small raphs, seeded random graphs, path checks.
import assert from 'node:assert/strict';
import {Graph} from '../src/graphAdapter.js';

//Build a graph from a compact edge list: [from, to, length,extra?]
export function graphFrom(edgeList, extraNodes = []){
    const ids = new Set (extraNodes);
    for(const [a,b] of edgeList){ ids.add(a); ids.add(b); } // collect every node id that appears in an edge and any extra nodes
    const nodes = [...ids].map((id,i)=> ({id,name:id, lat: 34.24 + i * 1e-4,lng:-11.53})); //id is tunred itno a node object lat/lng vals are madeup
    const edges =edgeList.map(([ from,to, length,extra = {}]) => ({from,to, length,type: 'walkway', ...extra})); //Every [from, to, length, extra] entry turned into an edge object.
    return new Graph({nodes,edges});
}

//mulberry32: is a rand num. generator you can repeat.
//starts from a "seed" num. and the same seed produces the same sequence of numbers between 0 and 1.
export function mulberry32(seed){
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t>>> 15), t |1);
        t^= t + Math.imul(t ^ (t >>>7 ), t |61);
        return ((t^(t>>> 14))>>>0) / 4294967295;
    };
}
//Edge types to pick from at random
const TYPES =['walkway', 'walkway','sidewalk','path','stairs']; // walkway appears twice so its picked more often like a real campus.

//Random graph data: may be disconnected, has parallel edges, zero lengths
//stairs, slopes and ocngestion, so every weight-func. branch gets used.
export function randomGraphData(V,E, seed){
    const rand = mulberry32(seed);
    const nodes = Array.from({length: V}, (_,i) =>({id:`n${i}`, lat: 34.24 + rand()* 0.01, lng: -118.53 + rand() * 0.01}));
    const edges = [];
    for(let i = 0; i<E; i++){
         const a = Math.floor(rand() * V);
         let b = Math.floor (rand() *V);
         if (b === a) b=(a+1) %V;
         edges.push ({
            from: `n${a}`,
            to: `n${b}`,
            length:rand() <0.05 ?0 : Math.round(rand()*1000) / 10,
            type: TYPES[Math.floor(rand() * TYPES.length)],
            slopePct: rand()<0.2? Math.round(rand() *120)/10:0,
            nearDining: rand()<0.1,
         });  
    }
    return {nodes,edges};
}

//AssertValidPath: check that a returned rout is real, not just its cost.
//between consectutiv nodes, and its edge weights must add up to the cost.
export function assertValidPath(res, source, target, weightFn){ // weightFn must be the same weight func the route was found with, so the sum is measured the same way dijkstra measured it.
    assert.equal(res.path[0], source, 'path starts at the source');
    assert.equal(res.path.at(-1), target,'path ends at the target'); //path.at(-1) is the last item in the array
    assert.equal(res.edges.length, res.path.length -1, 'one edge between each pair of nodes'); // A path with N nodes has N-1 edges between them
    let sum = 0; 
    res.edges.forEach((e,i) => {
        const a = res.path[i], b = res.path[i+1];
        const joins = (e.from === a && e.to ===b) ||(e.from === b && e.to === a);
        assert.ok(joins,`edge ${e.from}-${e.to} does not join ${a} and ${b}`);
        sum += weightFn(e);
    });
    assert.ok(Math.abs(sum - res.cost)< 1e-6,`edge weights add up to ${sum}, but cost is ${res.cost}`);
}
