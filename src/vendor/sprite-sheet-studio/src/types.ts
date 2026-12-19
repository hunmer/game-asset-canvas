export type MediaRef = {
  mediaId: string;
  mimeType: string;
  name: string;
};
export type ActionItem = {
  id: string;
  prompt: string;
  columns: number;
  mediaId: string;
  createdAt: number;
};
export type LayerItem = {
  id: string;
  name: string;
  mediaId: string;
  visible: boolean;
};
export type SheetVersion = {
  id: string;
  label: string;
  mediaId: string | null;
  source: 'merged' | 'outfit';
  outfitPrompt: string | null;
  createdAt: number;
};
export type StudioState = {
  skeleton: MediaRef | null;
  actions: ActionItem[];
  selectedActionIds: string[];
  versions: SheetVersion[];
  activeVersionId: string | null;
  activeTab: 'original' | 'parts' | 'actions';
  partsBg: 'checker' | 'dark' | 'light' | 'green';
  actionAspectRatio: string;
  actionFitMode: 'contain' | 'cover' | 'fill';
  originalAspectRatio: string;
  originalFitMode: 'contain' | 'cover' | 'fill';
  layers: LayerItem[];
  layerCollectionId: string | null;
  columnsDefault: number;
};
export const DEFAULT_STUDIO_STATE: StudioState = {
  skeleton: null,
  actions: [],
  selectedActionIds: [],
  versions: [],
  activeVersionId: null,
  activeTab: 'original',
  partsBg: 'checker',
  actionAspectRatio: '16:9',
  actionFitMode: 'cover',
  originalAspectRatio: '16:9',
  originalFitMode: 'contain',
  layers: [],
  layerCollectionId: null,
  columnsDefault: 8,
};
export function isValidStudioState(raw: unknown): raw is StudioState {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.actions)) return false;
  if (!Array.isArray(obj.selectedActionIds)) return false;
  if (!Array.isArray(obj.versions)) return false;
  if (!Array.isArray(obj.layers)) return false;
  if (obj.activeTab !== 'original' && obj.activeTab !== 'parts' && obj.activeTab !== 'actions') return false;
  if (obj.partsBg !== 'checker' && obj.partsBg !== 'dark' && obj.partsBg !== 'light' && obj.partsBg !== 'green') return false;
  if (typeof obj.actionAspectRatio !== 'string') return false;
  if (obj.actionFitMode !== 'contain' && obj.actionFitMode !== 'cover' && obj.actionFitMode !== 'fill') return false;
  if (typeof obj.originalAspectRatio !== 'string') return false;
  if (obj.originalFitMode !== 'contain' && obj.originalFitMode !== 'cover' && obj.originalFitMode !== 'fill') return false;
  if (typeof obj.columnsDefault !== 'number') return false;
  return true;
}