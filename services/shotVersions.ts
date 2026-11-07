import type { Shot, ShotInputs, ShotVersion, ShotVersionKind, ProjectState } from '../types';

export function captureShotInputs(shot: Shot, data?: ProjectState['scriptData']): ShotInputs {
  const scene = data?.scenes.find(s => String(s.id) === String(shot.sceneId));
  const characters = (Array.isArray(shot.characters) ? shot.characters : []).map(id => {
    const character = data?.characters.find(c => String(c.id) === String(id));
    return { id, name: character?.name, variationId: shot.characterVariations?.[id] || character?.primaryVariationId };
  });
  const references: ShotInputs['references'] = [];
  if (scene?.referenceImage) references.push({label: scene.location, url: scene.referenceImage});
  for (const c of characters) {
    const char = data?.characters.find(item => String(item.id) === String(c.id));
    const variant = char?.variations?.find(v => v.id === c.variationId);
    const url = variant?.referenceImage || char?.referenceImage;
    if (url) references.push({ label: variant ? `${char?.name} · ${variant.name}` : char?.name || c.id, url });
  }
  return { sceneId: shot.sceneId, sceneName: scene?.location, characters, references, text: { actionSummary: shot.actionSummary, dialogue: shot.dialogue, cameraMovement: shot.cameraMovement, ...(shot.continuity ? { continuity: { ...shot.continuity } } : {}) } };
}

export function shotStatus(shot: Shot): 'generating' | 'failed' | 'ready' | 'pending' {
  const states = [...(shot.keyframes || []).map(k => k.status), shot.interval?.status];
  if (states.includes('generating')) return 'generating';
  if (states.includes('failed')) return 'failed';
  return shot.interval?.videoUrl ? 'ready' : 'pending';
}

// Called at the project update boundary, including uploads and adjacent-frame copies.
// Existing media remains usable while a replacement is running or has failed.
export function reconcileShot(previous: Shot, next: Shot, data?: ProjectState['scriptData'], now = Date.now()): Shot {
  if (previous.id !== next.id) return next;
  let result: Shot = { ...next, keyframes: [...(next.keyframes || [])], generationInputs: {...previous.generationInputs, ...next.generationInputs} };
  const versions = [...(next.versions || previous.versions || [])];
  const add = (shot: Shot, kind: ShotVersionKind, fresh: boolean) => {
    const kf = kind === 'video' ? undefined : shot.keyframes?.find(k => k.type === kind);
    const interval = kind === 'video' ? shot.interval : undefined;
    const url = kf?.imageUrl || interval?.videoUrl;
    if (!url || versions.some(v => v.kind === kind && v.url === url)) return;
    versions.push({ id: `${shot.id}-${kind}-${fresh ? now : "legacy"}-${versions.length}`, kind, url,
      createdAt: fresh ? now : undefined, prompt: kf?.visualPrompt || interval?.videoPrompt || '',
      model: kind === 'video' ? shot.videoModel : undefined,
      inputs: fresh ? previous.generationInputs?.[kind] || captureShotInputs(shot, data) : undefined,
      keyframe: kf ? {...kf, status:'completed'} : undefined,
      interval: interval ? {...interval, status:'completed'} : undefined });
  };
  for (const kind of ['start','end','video'] as const) {
    add(previous, kind, false);
    const old = kind === 'video' ? previous.interval : previous.keyframes?.find(k => k.type === kind);
    const current = kind === 'video' ? next.interval : next.keyframes?.find(k => k.type === kind);
    if (current?.status === 'generating' && old?.status !== 'generating') {
      const inputs = captureShotInputs(previous, data);
      if (kind === 'video') inputs.references = (previous.keyframes || []).filter(k => k.imageUrl).map(k => ({ label: k.type === 'start' ? '起始帧' : '结束帧', url: k.imageUrl! }));
      result.generationInputs![kind] = inputs;
    }
    if (kind !== 'video' && current && current.status !== 'completed' && old && 'imageUrl' in old && old.imageUrl) {
      result.keyframes = result.keyframes.map(k => k.type === kind ? {...k, imageUrl: old.imageUrl, visualPrompt: old.visualPrompt} : k);
    }
    if (current?.status === 'completed') add(result, kind, true);
  }
  if (next.interval?.status === 'completed' && next.interval.videoUrl && next.interval.videoUrl !== previous.interval?.videoUrl && previous.generationInputs?.video?.text && JSON.stringify(previous.generationInputs.video.text) === JSON.stringify(captureShotInputs(next, data).text)) result.mediaNeedsReview = false;
  return {...result, versions};
}

export function selectShotVersion(shot: Shot, id: string): Shot {
  if (shotStatus(shot) === 'generating') return shot;
  const version = shot.versions?.find(v => v.id === id);
  if (!version) return shot;
  if (version.kind === 'video' && version.interval) return {...shot, videoModel:version.model || shot.videoModel, interval:{...version.interval, status:'completed'}};
  if (!version.keyframe) return shot;
  return {...shot, keyframes:[...(shot.keyframes || []).filter(k => k.type !== version.kind), {...version.keyframe, status:'completed'}]};
}
