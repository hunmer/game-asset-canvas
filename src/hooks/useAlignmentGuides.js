import { useCallback, useEffect, useRef, useState } from 'react';
import { applyNodeChanges } from '@xyflow/react';
import { applyDragPosition, createAlignmentIndex } from '../utils/alignment-guides';

const EMPTY_GUIDES = { vertical: null, horizontal: null };

function sameGuides(a, b) {
  return a.vertical === b.vertical && a.horizontal === b.horizontal;
}

export default function useAlignmentGuides({ nodes, setNodes, enabled, getViewport }) {
  const indexRef = useRef(null);
  const nodesRef = useRef(nodes);
  const [guides, setGuides] = useState(EMPTY_GUIDES);
  nodesRef.current = nodes;

  const clearGuides = useCallback(() => {
    indexRef.current = null;
    setGuides((current) => (sameGuides(current, EMPTY_GUIDES) ? current : EMPTY_GUIDES));
  }, []);

  useEffect(() => {
    if (!enabled) clearGuides();
  }, [clearGuides, enabled]);

  const onNodesChange = useCallback((changes) => {
    let nextChanges = changes;
    const dragging = changes.filter((change) => (
      change.type === 'position' && change.dragging === true && change.position
    ));

    if (enabled && dragging.length === 1) {
      const moving = dragging[0];
      const current = nodesRef.current;
      if (!indexRef.current?.matches(current, moving.id)) {
        indexRef.current = createAlignmentIndex(current, moving.id);
      }
      const lookup = indexRef.current;
      if (!lookup) {
        clearGuides();
        setNodes((prev) => applyNodeChanges(changes, prev));
        return;
      }
      const aligned = lookup.align(current[lookup.index], moving.position, getViewport().zoom);
      nextChanges = changes.map((change) => (
        change === moving ? { ...change, position: aligned.position } : change
      ));
      const nextGuides = { vertical: aligned.vertical, horizontal: aligned.horizontal };
      setGuides((current) => (sameGuides(current, nextGuides) ? current : nextGuides));
    } else {
      clearGuides();
    }

    const first = nextChanges[0];
    if (nextChanges.length === 1 && first.type === 'position' && first.position && typeof first.dragging === 'boolean') {
      const index = indexRef.current?.index;
      setNodes((current) => applyDragPosition(current, first, index));
    } else {
      setNodes((current) => applyNodeChanges(nextChanges, current));
    }
  }, [clearGuides, enabled, getViewport, setNodes]);

  return { guides, onNodesChange, clearGuides };
}

