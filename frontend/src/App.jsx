import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import ReactFlow, {
  Background,
  Controls,
  ReactFlowProvider,
  useReactFlow,
  Handle,
  Position,
  MiniMap
} from 'reactflow';
import dagre from 'dagre';
import 'reactflow/dist/style.css';
import rawTreeData from './treeData.json';

// --- CATEGORY HELPERS ---
const getCategoryFromOp = (operation) => {
  const op = (operation || '').toLowerCase();
  if (op.startsWith('reg')) return 'Registry';
  if (op.includes('file') || op.includes('dir') || op.includes('read') || op.includes('write') || op.includes('create') || op.includes('open')) return 'File I/O';
  if (op.includes('mem') || op.includes('alloc') || op.includes('mapview') || op.includes('virtual')) return 'Memory';
  return 'Kernel Core';
};

const CATEGORY_STYLES = {
  'File I/O':    { color: '#0284C7', bg: '#E0F2FE', border: '#BAE6FD' },
  'Registry':    { color: '#9333EA', bg: '#F3E8FF', border: '#E9D5FF' },
  'Memory':      { color: '#16A34A', bg: '#DCFCE7', border: '#BBF7D0' },
  'Kernel Core': { color: '#475569', bg: '#F1F5F9', border: '#E2E8F0' },
};

const ALL_CATEGORIES = ['All', 'File I/O', 'Registry', 'Memory', 'Kernel Core'];

// --- DAGRE LAYOUT ---
const getLayoutedElements = (nodes, edges) => {
  const dagreGraph = new dagre.graphlib.Graph();
  dagreGraph.setDefaultEdgeLabel(() => ({}));
  dagreGraph.setGraph({ rankdir: 'TB', nodesep: 90, ranksep: 100 });
  nodes.forEach((node) => {
    dagreGraph.setNode(node.id, { width: node.type === 'processRoot' ? 260 : 230, height: 90 });
  });
  edges.forEach((edge) => dagreGraph.setEdge(edge.source, edge.target));
  dagre.layout(dagreGraph);
  return {
    nodes: nodes.map((node) => {
      const p = dagreGraph.node(node.id);
      const w = node.type === 'processRoot' ? 260 : 230;
      return { ...node, position: { x: p.x - w / 2, y: p.y - 45 } };
    }),
    edges,
  };
};

// --- EDUCATIONAL DESCRIPTIONS ---
const explainSyscall = (operation) => {
  const op = operation?.toLowerCase() || '';
  if (op.includes('readfile')) return 'High-latency I/O operation. The kernel physically reads data from the storage drive into RAM.';
  if (op.includes('createfile') || op.includes('openfile')) return 'The process requests a handle to a file. If it fails, the OS is likely probing for alternative paths.';
  if (op.includes('reg')) return 'Querying the Windows Registry. The app is fetching configurations like UI scaling or system libraries.';
  if (op.includes('mapview') || op.includes('alloc')) return 'Memory Management. The OS is mapping DLLs directly into the process\'s virtual address space.';
  return 'Standard Kernel/User Space interaction for resource allocation.';
};

// --- NODE COMPONENTS ---
const ProcessRootNode = ({ data }) => (
  <div style={{
    background: '#FFFFFF', border: `1px solid #BAE6FD`, borderTop: `4px solid #7DD3FC`,
    borderRadius: '10px', padding: '10px', width: '260px', textAlign: 'center', boxSizing: 'border-box',
    boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
  }}>
    <div style={{ fontSize: '8px', color: '#64748B', fontWeight: '800', letterSpacing: '0.06em' }}>EXECUTION START</div>
    <div style={{ fontSize: '14px', color: '#1E293B', fontWeight: '800', fontFamily: '"JetBrains Mono", monospace', margin: '4px 0' }}>{data.operation}</div>
    <div style={{ fontSize: '9px', color: '#0284C7', background: '#E0F2FE', padding: '2px 8px', borderRadius: '12px', display: 'inline-block', fontWeight: '700' }}>PID: {data.pid || '—'}</div>
    <Handle type="source" position={Position.Bottom} style={{ opacity: 0 }} />
  </div>
);

const SyscallNode = ({ data }) => {
  const cat = CATEGORY_STYLES[data.category] || CATEGORY_STYLES['Kernel Core'];
  const isError = data.status?.toUpperCase().includes('ERROR') || data.status?.toUpperCase().includes('NOT FOUND');
  const statusColor = isError ? '#E11D48' : '#16A34A';
  const statusBg = isError ? '#FFE4E6' : '#DCFCE7';

  return (
    <div
      onClick={data.onToggle}
      style={{
        background: '#FFFFFF',
        border: `1px solid ${data.isExpanded ? cat.border : '#F1F5F9'}`,
        borderTop: `4px solid ${cat.color}`,
        borderRadius: '10px', padding: '10px 12px', width: '230px', boxSizing: 'border-box',
        boxShadow: data.isExpanded ? `0 6px 16px ${cat.color}20, 0 0 0 2px ${cat.bg}` : '0 2px 4px rgba(0,0,0,0.03)',
        transition: 'all 0.25s', cursor: 'pointer',
      }}
    >
      <Handle type="target" position={Position.Top} style={{ opacity: 0 }} />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '5px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: cat.color }} />
          <span style={{ fontSize: '8px', fontWeight: '800', color: cat.color, letterSpacing: '0.04em', textTransform: 'uppercase' }}>{data.category}</span>
        </div>
        <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
          <span style={{ fontSize: '8px', color: '#FFFFFF', fontWeight: '800', background: cat.color, padding: '2px 6px', borderRadius: '4px' }}>
            ×{data.totalCount}
          </span>
          <span style={{ fontSize: '9px', color: '#64748B' }}>{data.isExpanded ? '▲' : '▼'}</span>
        </div>
      </div>

      <div style={{ fontSize: '12px', fontWeight: '800', color: '#1E293B', fontFamily: '"JetBrains Mono", monospace', marginBottom: '4px' }}>{data.operation}</div>

      {/* Mini bar: success vs error ratio */}
      {(data.successCount + data.errorCount) > 0 && (
        <div style={{ height: '3px', background: '#F1F5F9', borderRadius: '2px', marginBottom: '5px', overflow: 'hidden' }}>
          <div style={{
            height: '100%',
            width: `${(data.successCount / (data.successCount + data.errorCount)) * 100}%`,
            background: '#16A34A', borderRadius: '2px',
          }} />
        </div>
      )}

      <div style={{ display: 'inline-block', fontSize: '8px', fontWeight: '800', color: statusColor, background: statusBg, padding: '2px 5px', borderRadius: '4px' }}>
        {data.status}
      </div>

      <Handle type="source" position={Position.Bottom} style={{ opacity: 0 }} />
    </div>
  );
};

const nodeTypes = { processRoot: ProcessRootNode, syscallNode: SyscallNode };

// --- PARSE TREE DATA: GROUP BY OPERATION TYPE ---
function parseTreeData(treeData) {
  if (!treeData.children) return [];

  // Flatten all events (parents + their children) into one list
  const allEvents = [];
  treeData.children.forEach((mainCall) => {
    const nameParts = mainCall.name ? mainCall.name.split('\n') : ['Unknown', ''];
    const operation = nameParts[0].trim();
    const target = nameParts[1] ? nameParts[1].trim() : mainCall.attributes?.Target || '';
    allEvents.push({
      operation,
      target,
      status: mainCall.attributes?.Status || mainCall.attributes?.Result || '',
      multiplier: mainCall.attributes?.Multiplier || 1,
    });
    (mainCall.children || []).forEach((sub) => {
      const subParts = sub.name ? sub.name.split('\n') : ['Unknown', ''];
      allEvents.push({
        operation: subParts[0].trim(),
        target: subParts[1] ? subParts[1].trim() : sub.attributes?.Target || '',
        status: sub.attributes?.Status || sub.attributes?.Result || '',
        multiplier: sub.attributes?.Multiplier || 1,
      });
    });
  });

  // Group by operation name
  const groupMap = new Map();
  allEvents.forEach((ev) => {
    const key = ev.operation;
    if (!groupMap.has(key)) {
      groupMap.set(key, {
        operation: ev.operation,
        category: getCategoryFromOp(ev.operation),
        totalCount: 0,
        successCount: 0,
        errorCount: 0,
        targets: new Set(),
        statuses: new Set(),
        examples: [],
      });
    }
    const g = groupMap.get(key);
    g.totalCount += ev.multiplier || 1;
    if (ev.status?.toUpperCase().includes('NOT FOUND') || ev.status?.toUpperCase().includes('FAIL')) {
      g.errorCount += 1;
    } else if (ev.status) {
      g.successCount += 1;
    }
    if (ev.target) g.targets.add(ev.target);
    if (ev.status) g.statuses.add(ev.status);
    if (g.examples.length < 5) g.examples.push(ev.target);
  });

  // Convert to array, sort by totalCount desc, assign ids
  return Array.from(groupMap.values())
    .sort((a, b) => b.totalCount - a.totalCount)
    .map((g, i) => ({
      id: `g-${i}`,
      ...g,
      targets: Array.from(g.targets).slice(0, 8),
      statuses: Array.from(g.statuses),
      // dominant status
      status: g.errorCount > g.successCount ? 'ERRORS PRESENT' : 'SUCCESS',
    }));
}

// --- MAIN FLOW COMPONENT ---
function KernelSightFlow() {
  const [allParents] = useState(() => parseTreeData(rawTreeData));
  const [expandedIds, setExpandedIds] = useState(new Set());
  const [activeFilter, setActiveFilter] = useState('All');
  const [nodes, setNodes] = useState([]);
  const [edges, setEdges] = useState([]);
  const [inspectedNode, setInspectedNode] = useState(null);

  // Playback state
  const [currentStep, setCurrentStep] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playSpeed, setPlaySpeed] = useState(1);
  const playingRef = useRef(false);

  const SPEEDS = [0.5, 1, 1.5, 2];

  const [leftWidth, setLeftWidth] = useState(230);
  const [rightWidth, setRightWidth] = useState(260);
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);

  const { fitView, setCenter } = useReactFlow();
  const nodePositionsRef = useRef({});

  // Stats for sidebar
  const stats = useMemo(() => {
    const counts = { 'File I/O': 0, 'Registry': 0, 'Memory': 0, 'Kernel Core': 0 };
    allParents.forEach(p => { counts[p.category] = (counts[p.category] || 0) + p.totalCount; });
    return counts;
  }, [allParents]);

  // Filtered parents
  const filteredParents = useMemo(() => {
    if (activeFilter === 'All') return allParents;
    return allParents.filter(p => p.category === activeFilter);
  }, [allParents, activeFilter]);

  const toggleExpand = useCallback((id) => {
    setExpandedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  // Build visible nodes/edges whenever filter or expanded state changes
  useEffect(() => {
    const rawNodes = [];
    const rawEdges = [];

    rawNodes.push({
      id: 'root',
      type: 'processRoot',
      data: { operation: rawTreeData.name || 'Process', pid: '8932' },
    });

    let prevId = 'root';

    filteredParents.forEach((group, idx) => {
      const isExpanded = expandedIds.has(group.id);
      const isActive = idx === currentStep - 1;

      rawNodes.push({
        id: group.id,
        type: 'syscallNode',
        data: {
          operation: group.operation,
          category: group.category,
          totalCount: group.totalCount,
          successCount: group.successCount,
          errorCount: group.errorCount,
          status: group.status,
          targets: group.targets,
          isExpanded,
          isActive,
          onToggle: () => toggleExpand(group.id),
        },
      });

      rawEdges.push({
        id: `e-root-${group.id}`,
        source: prevId,
        target: group.id,
        type: 'smoothstep',
        animated: isActive,
        style: { stroke: isActive ? '#0284C7' : '#CBD5E1', strokeWidth: isActive ? 2 : 1.5 },
      });

      prevId = group.id;

      if (isExpanded && group.targets.length > 0) {
        group.targets.forEach((target, ti) => {
          const childId = `${group.id}-t${ti}`;
          rawNodes.push({
            id: childId,
            type: 'syscallNode',
            data: {
              operation: target || '(unnamed)',
              category: group.category,
              totalCount: 1,
              successCount: 1,
              errorCount: 0,
              status: 'TARGET',
              isExpanded: false,
              isActive: false,
              onToggle: () => {},
            },
          });
          rawEdges.push({
            id: `e-${group.id}-${childId}`,
            source: group.id,
            target: childId,
            type: 'smoothstep',
            style: { stroke: '#E2E8F0', strokeWidth: 1 },
          });
        });
      }
    });

    const { nodes: ln, edges: le } = getLayoutedElements(rawNodes, rawEdges);

    // Store positions for camera tracking
    nodePositionsRef.current = {};
    ln.forEach(n => { nodePositionsRef.current[n.id] = n.position; });

    setNodes(ln);
    setEdges(le);
    if (ln.length > 0 && !inspectedNode) setInspectedNode(ln[1]?.data || ln[0].data);
    setTimeout(() => fitView({ padding: 0.12, duration: 600 }), 80);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredParents, expandedIds, toggleExpand, fitView, currentStep]);

  // Playback interval
  useEffect(() => {
    playingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    if (!isPlaying) return;
    const interval = setInterval(() => {
      setCurrentStep(s => {
        if (s >= filteredParents.length) { setIsPlaying(false); return s; }
        return s + 1;
      });
    }, Math.round(800 / playSpeed));
    return () => clearInterval(interval);
  }, [isPlaying, filteredParents.length, playSpeed]);

  // Camera follow active node
  useEffect(() => {
    if (currentStep === 0) return;
    const activeGroup = filteredParents[currentStep - 1];
    if (!activeGroup) return;
    const pos = nodePositionsRef.current[activeGroup.id];
    if (pos) setCenter(pos.x + 115, pos.y + 45, { zoom: 1.2, duration: 500 });
    setInspectedNode({ ...activeGroup, targets: activeGroup.targets });
  }, [currentStep, filteredParents, setCenter]);

  const startResizeLeft = useCallback((e) => {
    if (leftCollapsed) return;
    const startX = e.clientX; const startW = leftWidth;
    const move = (e) => setLeftWidth(Math.max(180, Math.min(320, startW + e.clientX - startX)));
    const up = () => { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); };
    document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
  }, [leftWidth, leftCollapsed]);

  const startResizeRight = useCallback((e) => {
    if (rightCollapsed) return;
    const startX = e.clientX; const startW = rightWidth;
    const move = (e) => setRightWidth(Math.max(200, Math.min(360, startW - (e.clientX - startX))));
    const up = () => { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); };
    document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
  }, [rightWidth, rightCollapsed]);

  const handleNodeClick = useCallback((_, node) => {
    // Inspect the node
    setInspectedNode(node.data);
    // Also toggle expand if it's a group node (has onToggle)
    if (node.data.onToggle && node.type === 'syscallNode' && node.data.totalCount > 1) {
      node.data.onToggle();
    }
  }, []);

  return (
    <div style={{ width: '100vw', height: '100vh', display: 'flex', flexDirection: 'column', backgroundColor: '#FDFCFB', color: '#1E293B', fontFamily: '"Inter", -apple-system, sans-serif', overflow: 'hidden' }}>

      {/* HEADER */}
      <div style={{ height: '40px', background: '#FFFFFF', borderBottom: '1px solid #F1F5F9', display: 'flex', alignItems: 'center', padding: '0 12px', zIndex: 50, flexShrink: 0, justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button onClick={() => setLeftCollapsed(!leftCollapsed)} style={toggleBtnStyle}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="9" y1="3" x2="9" y2="21"/></svg>
          </button>
          <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#0284C7' }} />
          <h1 style={{ fontSize: '13px', fontWeight: '800', letterSpacing: '0.02em', margin: 0, color: '#0F172A' }}>Kernel Sight</h1>
          <div style={{ width: '1px', height: '14px', backgroundColor: '#E2E8F0' }} />
          <span style={{ fontSize: '11px', color: '#64748B', fontWeight: '600' }}>OS Profiler</span>
        </div>

        {/* CATEGORY FILTER BAR */}
        <div style={{ display: 'flex', gap: '4px' }}>
          {ALL_CATEGORIES.map(cat => {
            const style = cat === 'All' ? { color: '#475569', bg: '#F1F5F9', border: '#E2E8F0' } : CATEGORY_STYLES[cat];
            const isActive = activeFilter === cat;
            return (
              <button key={cat} onClick={() => setActiveFilter(cat)} style={{
                fontSize: '9px', fontWeight: '800', padding: '3px 8px', borderRadius: '6px', cursor: 'pointer',
                border: `1px solid ${isActive ? style.color : '#E2E8F0'}`,
                background: isActive ? style.bg : '#FFFFFF',
                color: isActive ? style.color : '#94A3B8',
                transition: 'all 0.15s',
              }}>{cat}</button>
            );
          })}
        </div>

        <button onClick={() => setRightCollapsed(!rightCollapsed)} style={toggleBtnStyle}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="15" y1="3" x2="15" y2="21"/></svg>
        </button>
      </div>

      <div style={{ display: 'flex', flexGrow: 1, overflow: 'hidden', minHeight: 0 }}>

        {/* LEFT SIDEBAR */}
        <div style={{ width: leftCollapsed ? '0px' : `${leftWidth}px`, transition: 'width 0.3s', backgroundColor: '#FFFFFF', borderRight: leftCollapsed ? 'none' : '1px solid #F1F5F9', overflow: 'hidden', flexShrink: 0 }}>
          <div style={{ width: `${leftWidth}px`, padding: '12px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: '12px', opacity: leftCollapsed ? 0 : 1, transition: 'opacity 0.2s' }}>
            <div>
              <h3 style={{ fontSize: '9px', color: '#94A3B8', fontWeight: '800', letterSpacing: '0.06em', margin: '0 0 6px 0' }}>PROCESS TARGET</h3>
              <div style={{ background: '#F8FAFC', padding: '8px', borderRadius: '8px', border: '1px solid #F1F5F9' }}>
                <div style={{ color: '#1E293B', fontWeight: '800', fontSize: '11px', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#16A34A' }} />
                  {rawTreeData.name || 'Process'}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#64748B' }}><span>PID</span><span style={{ color: '#1E293B', fontWeight: '700' }}>8932</span></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#64748B' }}><span>Total Events</span><span style={{ color: '#1E293B', fontWeight: '700' }}>{allParents.reduce((s, g) => s + g.totalCount, 0)}</span></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#64748B' }}><span>Unique Ops</span><span style={{ color: '#1E293B', fontWeight: '700' }}>{allParents.length}</span></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#64748B' }}><span>Showing</span><span style={{ color: '#1E293B', fontWeight: '700' }}>{filteredParents.length}</span></div>
                </div>
              </div>
            </div>

            <div>
              <h3 style={{ fontSize: '9px', color: '#94A3B8', fontWeight: '800', letterSpacing: '0.06em', margin: '0 0 6px 0' }}>SUBSYSTEM BREAKDOWN</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                {Object.entries(CATEGORY_STYLES).map(([cat, style]) => (
                  <div key={cat} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#475569', fontWeight: '600' }}>
                      <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: style.color }} />
                      {cat}
                    </div>
                    <span style={{ fontSize: '9px', fontWeight: '800', color: style.color, background: style.bg, padding: '1px 5px', borderRadius: '4px' }}>{stats[cat] || 0}</span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 style={{ fontSize: '9px', color: '#94A3B8', fontWeight: '800', letterSpacing: '0.06em', margin: '0 0 4px 0' }}>HOW TO USE</h3>
              <div style={{ fontSize: '9px', color: '#64748B', lineHeight: '1.5' }}>
                Click a node with <span style={{ fontWeight: '800', color: '#1E293B' }}>▼</span> to expand its child calls.<br />
                Use filters above to isolate subsystems.
              </div>
            </div>
          </div>
        </div>

        {!leftCollapsed && <div onMouseDown={startResizeLeft} style={{ width: '4px', cursor: 'col-resize', zIndex: 20 }} />}

        {/* CENTER CANVAS */}
        <div style={{ flexGrow: 1, position: 'relative', background: '#FDFCFB' }}>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodeClick={handleNodeClick}
            nodeTypes={nodeTypes}
            minZoom={0.05}
            fitView
          >
            <Background color="#CBD5E1" gap={20} size={1} />
            <Controls style={{ backgroundColor: '#FFFFFF', border: '1px solid #F1F5F9', borderRadius: '6px', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }} />
            <MiniMap
              nodeColor={(n) => {
                if (n.type === 'processRoot') return '#E0F2FE';
                return CATEGORY_STYLES[n.data?.category]?.bg || '#F1F5F9';
              }}
              nodeBorderRadius={4}
              style={{ border: '1px solid #F1F5F9', borderRadius: '6px', background: '#FFFFFF', width: '110px', height: '80px' }}
            />
          </ReactFlow>

          {/* FILTER STATUS BADGE */}
          <div style={{ position: 'absolute', top: '10px', left: '10px', background: 'rgba(255,255,255,0.95)', border: '1px solid #F1F5F9', borderRadius: '8px', padding: '4px 10px', fontSize: '9px', fontWeight: '800', color: '#475569', zIndex: 10 }}>
            {filteredParents.length} operation types · {filteredParents.reduce((s, g) => s + g.totalCount, 0)} total calls · {activeFilter !== 'All' ? activeFilter : 'All categories'}
          </div>

          {/* PLAYBACK BAR */}
          <div style={{ position: 'absolute', bottom: '12px', left: '50%', transform: 'translateX(-50%)', width: '380px', background: 'rgba(255,255,255,0.97)', backdropFilter: 'blur(12px)', border: '1px solid #F1F5F9', borderRadius: '16px', padding: '8px 14px', display: 'flex', alignItems: 'center', gap: '10px', boxShadow: '0 4px 16px rgba(0,0,0,0.06)', zIndex: 50, boxSizing: 'border-box' }}>
            {/* Controls */}
            <div style={{ display: 'flex', gap: '2px', alignItems: 'center', flexShrink: 0 }}>
              <button onClick={() => { setIsPlaying(false); setCurrentStep(0); }} style={iconBtnStyle} title="Reset">⏮</button>
              <button onClick={() => { setIsPlaying(false); setCurrentStep(s => Math.max(0, s - 1)); }} style={iconBtnStyle} title="Step back">⏪</button>
              <button
                onClick={() => { if (currentStep >= filteredParents.length) setCurrentStep(0); setIsPlaying(p => !p); }}
                style={{ ...iconBtnStyle, background: '#E0F2FE', color: '#0284C7', width: '30px', height: '30px', borderRadius: '50%', fontSize: '12px' }}
                title={isPlaying ? 'Pause' : 'Play'}
              >{isPlaying ? '⏸' : '▶'}</button>
              <button onClick={() => { setIsPlaying(false); setCurrentStep(s => Math.min(filteredParents.length, s + 1)); }} style={iconBtnStyle} title="Step forward">⏩</button>
            </div>

            {/* Scrubber */}
            <div style={{ flexGrow: 1, display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '9px', color: '#94A3B8', fontWeight: '800', minWidth: '16px', textAlign: 'right' }}>{currentStep}</span>
              <div style={{ flexGrow: 1, height: '4px', background: '#F1F5F9', borderRadius: '2px', position: 'relative' }}>
                <div style={{ position: 'absolute', top: 0, left: 0, bottom: 0, width: `${(currentStep / filteredParents.length) * 100}%`, background: '#0284C7', borderRadius: '2px', transition: 'width 0.3s' }} />
                <input type="range" min="0" max={filteredParents.length} value={currentStep}
                  onChange={(e) => { setIsPlaying(false); setCurrentStep(parseInt(e.target.value)); }}
                  style={{ position: 'absolute', top: '-6px', left: 0, width: '100%', height: '16px', opacity: 0, cursor: 'pointer' }}
                />
              </div>
              <span style={{ fontSize: '9px', color: '#94A3B8', fontWeight: '800', minWidth: '16px' }}>{filteredParents.length}</span>
            </div>

            {/* Active op label */}
            {currentStep > 0 && filteredParents[currentStep - 1] && (
              <div style={{ fontSize: '8px', fontWeight: '800', color: CATEGORY_STYLES[filteredParents[currentStep - 1].category]?.color || '#475569', background: CATEGORY_STYLES[filteredParents[currentStep - 1].category]?.bg || '#F1F5F9', padding: '2px 6px', borderRadius: '4px', flexShrink: 0, maxWidth: '80px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {filteredParents[currentStep - 1].operation}
              </div>
            )}

            {/* Speed selector */}
            <div style={{ display: 'flex', gap: '2px', flexShrink: 0 }}>
              {SPEEDS.map(s => (
                <button key={s} onClick={() => setPlaySpeed(s)} style={{
                  fontSize: '8px', fontWeight: '800', padding: '2px 5px', borderRadius: '4px', cursor: 'pointer',
                  border: `1px solid ${playSpeed === s ? '#0284C7' : '#E2E8F0'}`,
                  background: playSpeed === s ? '#E0F2FE' : '#FFFFFF',
                  color: playSpeed === s ? '#0284C7' : '#94A3B8',
                  transition: 'all 0.15s',
                }}>{s}x</button>
              ))}
            </div>
          </div>
        </div>

        {!rightCollapsed && <div onMouseDown={startResizeRight} style={{ width: '4px', cursor: 'col-resize', zIndex: 20 }} />}

        {/* RIGHT SIDEBAR */}
        <div style={{ width: rightCollapsed ? '0px' : `${rightWidth}px`, transition: 'width 0.3s', backgroundColor: '#FFFFFF', borderLeft: rightCollapsed ? 'none' : '1px solid #F1F5F9', overflow: 'hidden', flexShrink: 0 }}>
          <div style={{ padding: '10px 12px', borderBottom: '1px solid #F1F5F9' }}>
            <h3 style={{ fontSize: '9px', color: '#94A3B8', fontWeight: '800', letterSpacing: '0.06em', margin: 0 }}>SYSCALL INSPECTOR</h3>
          </div>
          <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '12px', opacity: rightCollapsed ? 0 : 1, transition: 'opacity 0.2s' }}>
          {inspectedNode && inspectedNode.operation ? (
              <>
                <div>
                  {inspectedNode.category && (
                    <div style={{ display: 'inline-flex', alignItems: 'center', background: CATEGORY_STYLES[inspectedNode.category]?.bg, color: CATEGORY_STYLES[inspectedNode.category]?.color, padding: '2px 6px', borderRadius: '4px', fontSize: '8px', fontWeight: '800', textTransform: 'uppercase', marginBottom: '4px' }}>
                      {inspectedNode.category}
                    </div>
                  )}
                  <h2 style={{ fontSize: '14px', fontWeight: '800', fontFamily: '"JetBrains Mono", monospace', color: '#1E293B', margin: 0 }}>{inspectedNode.operation}</h2>
                </div>

                <div>
                  <h4 style={{ fontSize: '8px', color: '#94A3B8', fontWeight: '800', letterSpacing: '0.05em', margin: '0 0 3px 0' }}>EXECUTION CONTEXT</h4>
                  <div style={{ fontSize: '10px', color: '#475569', lineHeight: '1.4' }}>{explainSyscall(inspectedNode.operation)}</div>
                </div>

                <div style={{ height: '1px', background: '#F1F5F9' }} />

                {inspectedNode.totalCount && (
                  <div style={{ display: 'flex', gap: '10px' }}>
                    <div>
                      <h4 style={{ fontSize: '8px', color: '#94A3B8', fontWeight: '800', letterSpacing: '0.05em', margin: '0 0 3px 0' }}>TOTAL CALLS</h4>
                      <div style={{ fontSize: '16px', fontWeight: '800', color: '#1E293B', fontFamily: '"JetBrains Mono", monospace' }}>{inspectedNode.totalCount}</div>
                    </div>
                    <div>
                      <h4 style={{ fontSize: '8px', color: '#94A3B8', fontWeight: '800', letterSpacing: '0.05em', margin: '0 0 3px 0' }}>SUCCESS</h4>
                      <div style={{ fontSize: '16px', fontWeight: '800', color: '#16A34A', fontFamily: '"JetBrains Mono", monospace' }}>{inspectedNode.successCount}</div>
                    </div>
                    <div>
                      <h4 style={{ fontSize: '8px', color: '#94A3B8', fontWeight: '800', letterSpacing: '0.05em', margin: '0 0 3px 0' }}>ERRORS</h4>
                      <div style={{ fontSize: '16px', fontWeight: '800', color: inspectedNode.errorCount > 0 ? '#E11D48' : '#94A3B8', fontFamily: '"JetBrains Mono", monospace' }}>{inspectedNode.errorCount}</div>
                    </div>
                  </div>
                )}

                {inspectedNode.targets?.length > 0 && (
                  <div>
                    <h4 style={{ fontSize: '8px', color: '#94A3B8', fontWeight: '800', letterSpacing: '0.05em', margin: '0 0 4px 0' }}>SAMPLE TARGETS</h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                      {inspectedNode.targets.map((t, i) => (
                        <div key={i} style={{ fontSize: '9px', fontFamily: '"JetBrains Mono", monospace', color: '#1E293B', background: '#F8FAFC', padding: '3px 6px', borderRadius: '4px', border: '1px solid #F1F5F9', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {t}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div style={{ textAlign: 'center', marginTop: '10px', color: '#94A3B8', fontSize: '10px' }}>Click a node to inspect details.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

const toggleBtnStyle = { background: '#FFFFFF', color: '#475569', border: '1px solid #E2E8F0', borderRadius: '4px', width: '22px', height: '22px', display: 'flex', justifyContent: 'center', alignItems: 'center', cursor: 'pointer', transition: 'all 0.2s', padding: 0 };
const iconBtnStyle = { background: 'transparent', color: '#64748B', border: 'none', width: '22px', height: '22px', cursor: 'pointer', display: 'flex', justifyContent: 'center', alignItems: 'center', fontSize: '11px', borderRadius: '50%', transition: 'all 0.2s', padding: 0 };

export default function App() {
  return (
    <ReactFlowProvider>
      <KernelSightFlow />
    </ReactFlowProvider>
  );
}
