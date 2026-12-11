// Build routes with Dijkstra's algorithm and return map-ready route details.
import campusGraphData from './data/campus-graph.json' with {type: 'json'};
import {dijkstra} from './dijkstra.js';
import {Graph} from './graphAdapter.js';
import {PROFILES, makeWeightFn, metersToMiles, walkingMinutes} from './weights.js';

const round = (value, places) => Number(value.toFixed(places));

export function createRouteFinder(graphData) {
    const graph = new Graph(graphData);

    return function findRoute(startId, destinationId, options = {}) {
        if(startId == null || String(startId).trim() === '') {
            throw new Error('a starting node ID is required');
        }
        if(destinationId == null || String(destinationId).trim() === '') {
            throw new Error('a destination node ID is required');
        }

        const source = String(startId), target = String(destinationId);
        const profileName = options.profileName ?? 'distanceOnly';
        const profile = PROFILES[profileName];
        if(!profile) throw new Error(`Unknown profile: ${profileName}`);
        const speed = options.walkingSpeedMps ?? profile.speed;
        if(!Number.isFinite(speed) || speed <= 0) throw new Error('Walking speed must be greater than zero');

        const weightFn = makeWeightFn(profileName, options.time ?? '12:00');
        const result = dijkstra(graph, source, target, weightFn);

        if(!result.found) {
            return {
                found: false,
                startId: source,
                destinationId: target,
                path: [],
                coordinates: [],
                edges: [],
                distanceMeters: null,
                distanceMiles: null,
                estimatedWalkingMinutes: null,
                weightedCost: null,
                stats: result.stats,
            };
        }

        const distanceMeters = result.edges.reduce((sum, edge) => sum + edge.length, 0);
        const coordinates = result.path.map((id) => {
            const node = graph.getNode(id);
            return [node.lat, node.lng];
        });

        return {
            found: true,
            startId: source,
            destinationId: target,
            path: result.path,
            coordinates,
            edges: result.edges,
            distanceMeters: round(distanceMeters, 1),
            distanceMiles: round(metersToMiles(distanceMeters), 3),
            estimatedWalkingMinutes: round(walkingMinutes(distanceMeters, speed), 1),
            weightedCost: round(result.cost, 1),
            stats: result.stats,
        };
    };
}

export const findRoute = createRouteFinder(campusGraphData);

