import ELK from 'elkjs/lib/elk.bundled.js';
const meio = b => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
export async function posicionar(m, def) {
    const gerados: string[] = [];
    const criar = (t, attrs) => m.create(t, attrs);
    const raiz = def.rootElements.find(n => n.participants) || def.rootElements.find(n => n.$type === 'bpmn:Process');
    let plane = def.diagrams?.[0]?.plane;
    if (!plane) {
        plane = criar('bpmndi:BPMNPlane', { bpmnElement: raiz, planeElement: [] });
        def.diagrams = [criar('bpmndi:BPMNDiagram', { plane })];
    }
    const itens = plane.get('planeElement');
    const bounds = new Map<any, any>(itens.filter(i => i.bounds).map(i => [i.bpmnElement, i.bounds]));
    function shape(n, x, y, width, height) {
        if (bounds.has(n))
            return bounds.get(n);
        const b = criar('dc:Bounds', { x, y, width, height });
        itens.push(criar('bpmndi:BPMNShape', { bpmnElement: n, bounds: b, isHorizontal: true }));
        gerados.push(n.id);
        bounds.set(n, b);
        return b;
    }
    const links: any[] = [...raiz.messageFlows ?? []];
    let y = 50;
    const pools = raiz.participants ?? [null];
    for (const pool of pools) {
        const p = pool ? pool.processRef : raiz;
        const todos = [...p?.flowElements ?? [], ...p?.artifacts ?? [], ...(pool === pools[0] && pool ? raiz.artifacts ?? [] : [])];
        const nodes = todos.filter(n => !n.sourceRef && !n.targetRef && !n.$instanceOf('bpmn:DataObject'));
        const edges = todos.filter(n => n.sourceRef && n.targetRef);
        links.push(...edges);
        const lanes = p?.laneSets?.flatMap(s => s.lanes) ?? [];
        const faltam = nodes.some(n => !bounds.has(n));
        const ordem = new Map<string, number>();
        if (faltam) {
            const ids = new Set(nodes.map(n => n.id));
            const graph = await new ELK().layout({ id: 'root', layoutOptions: { 'elk.algorithm': 'layered' },
                children: nodes.map(n => ({ id: n.id, width: 110, height: 80 })),
                edges: edges.filter(e => ids.has(e.sourceRef.id) && ids.has(e.targetRef.id)).map(e => ({ id: e.id, sources: [e.sourceRef.id], targets: [e.targetRef.id] })) });
            graph.children?.forEach(n => ordem.set(n.id, n.x ?? 0));
        }
        const top = bounds.get(pool)?.y ?? y;
        y = top;
        const width = Math.max(500, nodes.length * 180 + 180);
        for (const lane of lanes.length ? lanes : [null]) {
            const row = nodes.filter(n => (lanes.find(l => l.flowNodeRef?.includes(n)) ?? lanes[0]) === lane || !lane);
            row.sort((a, b) => (ordem.get(a.id) ?? 0) - (ordem.get(b.id) ?? 0));
            const start = bounds.get(lane)?.y ?? y;
            let x = (bounds.get(pool)?.x ?? 40) + 110;
            for (const n of row) {
                if (bounds.has(n))
                    continue;
                while ([...bounds].some(([obj, b]) => !/(Participant|Lane)$/.test(obj.$type) && x < b.x + b.width + 20 && x + 140 > b.x && start + 170 > b.y && start + 30 < b.y + b.height))
                    x += 160;
                const size = /Event$/.test(n.$type) ? 36 : /Gateway$/.test(n.$type) ? 50 : 0;
                shape(n, x, start + 100 - (size || 80) / 2, size || 110, size || 80);
                x += 180;
            }
            if (lane)
                shape(lane, 70, start, width - 30, 200);
            y = start + 200;
        }
        if (pool)
            shape(pool, 40, top, width, y - top);
        y += 70;
    }
    for (const l of links) {
        if (itens.some(i => i.bpmnElement === l))
            continue;
        const a = bounds.get(l.sourceRef), b = bounds.get(l.targetRef);
        if (!a || !b)
            continue;
        const pt = (s, t) => {
            const c = meio(s), d = meio(t), dx = d.x - c.x, dy = d.y - c.y;
            const k = 2 * Math.max(Math.abs(dx) / s.width, Math.abs(dy) / s.height) || 1;
            return criar('dc:Point', { x: c.x + dx / k, y: c.y + dy / k });
        };
        itens.push(criar('bpmndi:BPMNEdge', { bpmnElement: l, waypoint: [pt(a, b), pt(b, a)] }));
        gerados.push(l.id);
    }
    return gerados;
}
