function recordTime(value) {
  const numeric = Number(value);
  if (Number.isFinite(numeric)) return numeric;
  return typeof value === 'string' ? Date.parse(value) || 0 : 0;
}

// History is workspace-wide and newest-first; display this page oldest-first.
export function conversationRecords(history, nodes) {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const records = [...history].reverse().flatMap((item) => {
    const node = byId.get(item.nodeId) || byId.get(item.templateNodeId);
    return node ? [{ ...item, editorNodeId: node.id }] : [];
  });
  // Editor exports and local tools can write outputs without adding generation history.
  // Read their persisted versions as well, without writing or duplicating canvas nodes.
  for (const node of nodes) {
    const data = node.data || {};
    const snapshots = data.versions?.length ? data.versions : [{ output: data.output, params: data.params }];
    snapshots.forEach((snapshot, index) => {
      const output = snapshot.output || {};
      const audios = output.audios?.length ? output.audios : output.audio ? [output.audio] : [];
      const videos = output.videos?.length ? output.videos : output.video ? [output.video] : [];
      const images = audios.length ? audios : videos.length ? videos : (output.images || []);
      const text = output.text || '';
      const mediaType = audios.length ? 'audio' : videos.length ? 'video' : undefined;
      if (!images.length && !text) return;
      const alreadyRecorded = records.some((record) => record.editorNodeId === node.id
        && (record.mediaType === 'audio' || record.mediaType === 'video' ? record.mediaType : undefined) === mediaType && (record.text || '') === text
        && JSON.stringify(record.images || []) === JSON.stringify(images));
      if (alreadyRecorded) return;
      records.push({
        id: `canvas:${node.id}:${snapshot.id || index}`, editorNodeId: node.id, nodeId: node.id,
        nodeType: node.type, nodeParams: snapshot.params || data.params || {},
        prompt: snapshot.params?.prompt || '', model: snapshot.params?.model || '',
        images, text, mediaType, resources: output.resources || [],
        createdAt: snapshot.createdAt || data.createdAt || 0,
      });
    });
  }
  // Stable sorting preserves chronological insertion order when timestamps tie.
  return records.sort((a, b) => recordTime(a.createdAt) - recordTime(b.createdAt));
}

export function recordParams(item, currentParams = {}) {
  if (item.nodeParams) return item.nodeParams;
  // Old records only stored the resolved prompt/model. Clear prompt-library state to
  // avoid appending today's picked prompt to the historical prompt on resubmission.
  return {
    ...currentParams,
    ...(item.input || {}),
    prompt: item.prompt || '', pickedPrompt: '', pickedItem: null, varValues: {},
    ...(item.model ? { model: item.model } : {}),
  };
}
