export function getInputName(url) {
  const name = String(url).split('?')[0].split('/').pop() || 'upstream-input';
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}

// 旧快照没有来源字段。视频保留原始 URL，图片只能用导入时记录的文件名和分组顺序匹配。
function withUpstreamOrigins(assets, importedInputs) {
  const inputs = importedInputs.map((url) => ({ url, name: getInputName(url) }));
  const assetsWithOrigins = assets.map((asset) => {
    if (asset.upstreamUrl !== undefined) return asset;
    const sourceUrl = asset.source?.httpUrl;
    if (sourceUrl && importedInputs.includes(sourceUrl)) return { ...asset, upstreamUrl: sourceUrl };
    if (asset.kind === 'video') return asset;
    const matching = inputs.filter((input) => input.name === asset.name);
    return matching.length === 1 && assets.filter(({ name }) => name === asset.name).length === 1
      ? { ...asset, upstreamUrl: matching[0].url }
      : asset;
  });
  const claimed = new Set(assetsWithOrigins.flatMap((asset) => [
    asset.upstreamUrl,
    ...asset.frames.map((frame) => frame.upstreamUrl),
  ]));
  const candidates = inputs.filter(({ url }) => !claimed.has(url));
  return assetsWithOrigins.map((asset) => {
    if (asset.upstreamUrl !== undefined || asset.kind !== 'images') return asset;
    const group = /^(.*) \(\+(\d+)\)$/.exec(asset.name);
    if (!group) return asset;
    const start = candidates.findIndex(({ name }) => name === group[1]);
    const count = Number(group[2]) + 1;
    if (start < 0 || candidates.filter(({ name }) => name === group[1]).length !== 1
      || assets.filter(({ name }) => name === asset.name).length !== 1) return asset;
    const files = candidates.slice(start, start + count);
    if (files.length !== count || asset.frames.some((frame) => !files[frame.originalIndex])) return asset;
    files.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    return {
      ...asset,
      upstreamUrl: null,
      frames: asset.frames.map((frame) => ({ ...frame, upstreamUrl: files[frame.originalIndex].url })),
    };
  });
}

export function projectFrameEditorState(snapshot, inputUrls) {
  if (!Array.isArray(snapshot?.assets)) return { snapshot, hiddenAssets: [] };
  const connected = new Set(inputUrls);
  const imported = Array.isArray(snapshot.importedInputs) ? snapshot.importedInputs : [];
  const hiddenAssets = [];
  const visibleAssets = [];
  const assets = withUpstreamOrigins(snapshot.assets, imported);
  assets.forEach((asset, index) => {
    if (asset.upstreamUrl && !connected.has(asset.upstreamUrl)) {
      hiddenAssets.push({ asset, index });
      return;
    }
    const frames = asset.frames.filter((frame) => !frame.upstreamUrl || connected.has(frame.upstreamUrl));
    if (frames.length !== asset.frames.length) {
      if (!frames.length) {
        hiddenAssets.push({ asset, index });
        return;
      }
      const hiddenFrames = asset.frames.flatMap((frame, frameIndex) =>
        frame.upstreamUrl && !connected.has(frame.upstreamUrl) ? [{ frame, frameIndex }] : []
      );
      hiddenAssets.push({ asset, index, hiddenFrames });
      const firstName = getInputName(frames[0].upstreamUrl);
      const name = frames.length > 1 ? `${firstName} (+${frames.length - 1})` : firstName;
      visibleAssets.push({ ...asset, name, frames });
      return;
    }
    visibleAssets.push(asset);
  });
  return { snapshot: { ...snapshot, assets: visibleAssets }, hiddenAssets };
}

export function retainHiddenFrameEditorAssets(snapshot, hiddenAssets) {
  const assets = [...snapshot.assets];
  for (const { asset, index, hiddenFrames } of hiddenAssets) {
    if (!hiddenFrames) {
      assets.splice(index, 0, asset);
      continue;
    }
    const visibleIndex = assets.findIndex(({ id }) => id === asset.id);
    const visible = assets[visibleIndex];
    const frames = [...(visible?.frames ?? [])];
    for (const { frame, frameIndex } of hiddenFrames) frames.splice(frameIndex, 0, frame);
    const restored = { ...(visible ?? asset), name: asset.name, frames };
    if (visible) assets[visibleIndex] = restored;
    else assets.splice(index, 0, restored);
  }
  return { ...snapshot, assets };
}
