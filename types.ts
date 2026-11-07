export interface CharacterVariation {
  id: string;
  name: string;
  visualPrompt: string;
  negativePrompt?: string;
  referenceImage?: string;
  status?: 'pending' | 'generating' | 'completed' | 'failed';
}

export interface Character {
  id: string;
  name: string;
  gender: string;
  age: string;
  personality: string;
  visualPrompt?: string;
  negativePrompt?: string;
  coreFeatures?: string;
  referenceImage?: string;
  primaryVariationId?: string;
  voiceProfile?: { name: string; sampleUrl?: string; gender?: string; tone?: string; id?: string };
  props?: string[];
  variations: CharacterVariation[];
  status?: 'pending' | 'generating' | 'completed' | 'failed';
}

export interface Scene {
  id: string;
  location: string;
  time: string;
  atmosphere: string;
  visualPrompt?: string;
  negativePrompt?: string;
  referenceImage?: string;
  status?: 'pending' | 'generating' | 'completed' | 'failed';
}

export type AssetLibraryItemType = 'character' | 'scene';

export interface AssetLibraryItem {
  id: string;
  type: AssetLibraryItemType;
  name: string;
  createdAt: number;
  updatedAt: number;
  data: Character | Scene;
}

export interface Keyframe {
  id: string;
  type: 'start' | 'end';
  visualPrompt: string;
  imageUrl?: string;
  status: 'pending' | 'generating' | 'completed' | 'failed';
}

export interface VideoInterval {
  id: string;
  startKeyframeId: string;
  endKeyframeId: string;
  duration: number;
  motionStrength: number;
  videoUrl?: string;
  videoPrompt?: string;
  aspectRatio?: import('./types/model').AspectRatio;
  jobId?: string;
  submissionKey?: string;
  submissionUncertain?: boolean;
  pendingVideo?: { duration: number; aspectRatio: import('./types/model').AspectRatio; startKeyframeId: string; endKeyframeId: string };
  status: 'pending' | 'generating' | 'completed' | 'failed';
}

export type ShotVersionKind = 'start' | 'end' | 'video';
export interface ShotInputs {
  text?: { actionSummary: string; dialogue?: string; cameraMovement: string; continuity?: Shot['continuity'] };
  sceneId: string;
  sceneName?: string;
  characters: { id: string; name?: string; variationId?: string }[];
  references: { label: string; url: string }[];
}
export interface ShotVersion {
  id: string;
  kind: ShotVersionKind;
  url: string;
  createdAt?: number;
  prompt: string;
  model?: string;
  inputs?: ShotInputs;
  keyframe?: Keyframe;
  interval?: VideoInterval;
}

export interface Shot {
  id: string;
  sceneId: string;
  actionSummary: string;
  dialogue?: string; 
  cameraMovement: string;
  shotSize?: string; 
  characters: string[];
  characterVariations?: { [characterId: string]: string };
  keyframes: Keyframe[];
  interval?: VideoInterval;
  versions?: ShotVersion[];
  generationInputs?: Partial<Record<ShotVersionKind, ShotInputs>>;
  videoModel?: string; // 统一使用字符串，具体模型 ID 由网关解析
  continuity?: {
    constraints?: string;
    startState?: string;
    endState?: string;
    propsInUse?: string[];
    staging?: string;
    mood?: string;
  };
  mediaNeedsReview?: boolean;
  reviewNotes?: string;
}

export interface WorkspaceScope { kind: 'character' | 'scene' | 'shot'; id: string }
export interface WorkspaceActivity {
  id: string;
  instruction: string;
  scope: WorkspaceScope;
  createdAt: number;
  status: 'pending' | 'proposed' | 'applied' | 'discarded' | 'failed';
  message: string;
  model?: string;
}

export interface ScriptData {
  title: string;
  genre: string;
  logline: string;
  targetDuration?: string;
  language?: string;
  visualStyle?: string;
  shotGenerationModel?: string;
  characters: Character[];
  scenes: Scene[];
  storyParagraphs: { id: number; text: string; sceneRefId: string }[];
}

export interface RenderLog {
  id: string;
  timestamp: number;
  type: 'character' | 'character-variation' | 'scene' | 'keyframe' | 'video' | 'script-parsing';
  resourceId: string;
  resourceName: string;
  status: 'success' | 'failed';
  model: string;
  prompt?: string;
  error?: string;
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  duration?: number;
}

export interface AgentPlanStep {
  title: string;
  description: string;
  /** 执行该步骤前必须满足的条件 */
  prerequisites?: string[];
  /** 该步骤预期写入的项目范围（只描述，不代表已执行） */
  writeScope?: string;
}

export interface AgentPlan {
  id: string;
  projectId: string;
  sourceSnapshot: string;
  summary: string;
  steps: AgentPlanStep[];
  /** 模型基于当前项目识别出的阻塞项；仅作提示，不自动执行 */
  blockers?: string[];
  status: 'proposed' | 'approved' | 'rejected';
  createdAt: number;
  model?: string;
}

/** 已有项目的增量修改候选。省略 id 表示新增；带 id 表示更新现有对象。 */
export interface AgentRevisionCharacter {
  id?: string;
  name: string;
  gender?: string;
  age?: string;
  personality?: string;
  visualPrompt?: string;
  props?: string[];
  voiceProfile?: { name: string; sampleUrl?: string; gender?: string; tone?: string; id?: string };
}

export interface AgentRevisionScene {
  id?: string;
  location: string;
  time?: string;
  atmosphere?: string;
  visualPrompt?: string;
}

export interface AgentRevisionShot {
  id?: string;
  /** 引用现有场景 */
  sceneId?: string;
  /** 引用合并后的场景数组（现有场景在前，本候选新增场景在后） */
  sceneIndex?: number;
  characterIds?: string[];
  /** 引用合并后的角色数组（现有角色在前，本候选新增角色在后） */
  characterIndexes?: number[];
  actionSummary: string;
  dialogue?: string;
  cameraMovement?: string;
  shotSize?: string;
  continuity?: Shot['continuity'];
}

export interface AgentRevisionProposal {
  scope?: WorkspaceScope;
  activityId?: string;
  planId?: string;
  projectId: string;
  sourceSnapshot: string;
  model: string;
  createdAt: number;
  characters: AgentRevisionCharacter[];
  scenes: AgentRevisionScene[];
  shots: AgentRevisionShot[];
}

export interface AgentBreakdownProposal {
  planId?: string;
  projectId: string;
  sourceSnapshot: string;
  model: string;
  createdAt: number;
  scriptData: ScriptData;
  shots: Shot[];
}

export interface SeriesProfile {
  id: string;
  title: string;
  visualStyle?: string;
  language?: string;
  targetDuration?: string;
  characters: Character[];
  scenes: Scene[];
  exportedAt: number;
}

export interface ProjectState {
  id: string;
  title: string;
  createdAt: number;
  lastModified: number;
  stage: 'script' | 'assets' | 'director' | 'export' | 'prompts' | 'canvas';
  canvasLayout?: Record<string, { x: number; y: number }>;
  agentPlan?: AgentPlan;
  agentBreakdown?: AgentBreakdownProposal;
  agentRevision?: AgentRevisionProposal;
  workspaceActivities?: WorkspaceActivity[];
  seriesProfileId?: string;
  directorSkillId?: string;
  exportSettings?: {
    bgmVolume?: number;
    dubbingVolume?: number;
    subtitleEnabled?: boolean;
  };
  /** 列表封面（人物/场景参考图或关键帧），仅服务端列表接口返回 */
  cover?: string;
  /** 一句话梗概，仅服务端列表接口返回 */
  logline?: string;
  
  rawScript: string;
  targetDuration: string;
  language: string;
  visualStyle: string;
  shotGenerationModel: string;
  
  scriptData: ScriptData | null;
  shots: Shot[];
  isParsingScript: boolean;
  /** 任务进行中的步骤描述(持久化到项目,切页/刷新后恢复显示) */
  taskStep?: string;
  /** 任务失败信息(持久化,切页后恢复显示) */
  taskError?: string;
  renderLogs: RenderLog[];
}

// Re-export model-related types from types/model.ts (single source of truth)
export type {
  AspectRatio,
  VideoDuration,
  ModelProvider,
  ModelDefinition,
  ModelDefinitionBase,
  ChatModelDefinition,
  ImageModelDefinition,
  VideoModelDefinition,
  ModelParams,
  ChatModelParams,
  ImageModelParams,
  VideoModelParams,
  ModelType,
  ActiveModels,
  ModelRegistryState,
  ChatOptions,
  ImageGenerateOptions,
  VideoGenerateOptions,
  VideoMode,
} from './types/model';

// Re-export constants
export {
  DEFAULT_CHAT_PARAMS,
  DEFAULT_IMAGE_PARAMS,
  DEFAULT_VIDEO_PARAMS_VEO,
  DEFAULT_VIDEO_PARAMS_SORA,
  DEFAULT_VIDEO_PARAMS_DOUBAO,
  BUILTIN_CHAT_MODELS,
  BUILTIN_IMAGE_MODELS,
  BUILTIN_VIDEO_MODELS,
  BUILTIN_PROVIDERS,
  ALL_BUILTIN_MODELS,
  DEFAULT_CHAT_MODEL,
  DEFAULT_ACTIVE_MODELS,
} from './types/model';
