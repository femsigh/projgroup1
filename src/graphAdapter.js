export class Graph {
    constructor(data) {
        if(!data || !Array.isArray(data.nodes) || !Array.isArray(data.edges)) {
            throw new Error('Graph data must contain nodes and edges arrays');
        }

        this.nodes = new Map();
        this.adjacency = new Map();

        for(const node of data.nodes) {
            const id = String(node.id);
            if(this.nodes.has(id)) throw new Error(`duplicate node: ${id}`);
            this.nodes.set(id, {...node, id});
            this.adjacency.set(id, []);
        }

        for(const edge of data.edges) {
            const from = String(edge.from), to = String(edge.to);
            const length = Number(edge.length);
            if(!this.nodes.has(from) || !this.nodes.has(to)) {
                throw new Error(`edge references an unknown node: ${from} -> ${to}`);
            }
            if(!Number.isFinite(length) || length < 0) {
                throw new Error(`invalid edge length: ${from} -> ${to}`);
            }

            const normalized = {...edge, from, to, length};
            this.adjacency.get(from).push({to, edge: normalized});
            this.adjacency.get(to).push({to: from, edge: normalized});
        }
    }

    hasNode(id) {
        return this.nodes.has(String(id));
    }

    getNode(id) {
        return this.nodes.get(String(id));
    }

    neighbors(id) {
        const nodeId = String(id);
        if(!this.hasNode(nodeId)) throw new Error(`unknown node: ${nodeId}`);
        return this.adjacency.get(nodeId);
    }
}

