import { createStore } from 'zustand/vanilla';
import {
  DEFAULT_EDITOR_RECIPE,
  type AppStage,
  type EditorRecipe,
  type EnhanceConfig,
  type EnhanceProgress,
  type EnhanceResult,
  type ImageAsset,
} from '../types';

const MAX_HISTORY = 30;

export interface SessionState {
  stage: AppStage;
  original: ImageAsset | null;
  enhanced: ImageAsset | null;
  enhanceMeta: Omit<EnhanceResult, 'asset'> | null;
  config: EnhanceConfig;
  progress: EnhanceProgress | null;
  error: string | null;

  // Non-destructive VSCO-style editor state
  recipe: EditorRecipe;
  historyPast: EditorRecipe[];
  historyFuture: EditorRecipe[];

  // Actions
  setOriginal: (asset: ImageAsset) => void;
  updateConfig: (patch: Partial<EnhanceConfig>) => void;
  startProcessing: () => void;
  setProgress: (progress: EnhanceProgress) => void;
  completeProcessing: (result: EnhanceResult) => void;
  failProcessing: (message: string) => void;
  goToStage: (stage: AppStage) => void;
  returnToDashboard: () => void;

  // Editor actions
  updateRecipe: (patch: Partial<EditorRecipe>, recordHistory?: boolean) => void;
  commitRecipeSnapshot: (prev: EditorRecipe) => void;
  resetRecipe: () => void;
  undoRecipe: () => void;
  redoRecipe: () => void;
}

function revokeAssetUrl(asset: ImageAsset | null): void {
  if (asset?.url && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
    try {
      URL.revokeObjectURL(asset.url);
    } catch {
      // Ignore non-object URLs in tests
    }
  }
}

export const DEFAULT_ENHANCE_CONFIG: EnhanceConfig = {
  modelId: 'realesr-general-x4v3',
  scale: 2,
  autoPolish: true,
  faceEnhance: false,
};

export const sessionStore = createStore<SessionState>((set, get) => ({
  stage: 'dashboard',
  original: null,
  enhanced: null,
  enhanceMeta: null,
  config: { ...DEFAULT_ENHANCE_CONFIG },
  progress: null,
  error: null,

  recipe: { ...DEFAULT_EDITOR_RECIPE },
  historyPast: [],
  historyFuture: [],

  setOriginal: (asset) => {
    const prev = get();
    revokeAssetUrl(prev.original);
    revokeAssetUrl(prev.enhanced);
    set({
      original: asset,
      enhanced: null,
      enhanceMeta: null,
      progress: null,
      error: null,
      recipe: { ...DEFAULT_EDITOR_RECIPE },
      historyPast: [],
      historyFuture: [],
    });
  },

  updateConfig: (patch) =>
    set((s) => ({
      config: { ...s.config, ...patch },
    })),

  startProcessing: () =>
    set({
      stage: 'processing',
      error: null,
      progress: {
        phase: 'initializing',
        percent: 0,
        currentTile: 0,
        totalTiles: 1,
        tileSize: 192,
        backend: 'wasm',
        elapsedMs: 0,
        etaMs: null,
        message: 'Preparing image...',
      },
    }),

  setProgress: (progress) => set({ progress }),

  completeProcessing: (result) => {
    const prev = get();
    revokeAssetUrl(prev.enhanced);
    set({
      stage: 'compare',
      enhanced: result.asset,
      enhanceMeta: {
        backend: result.backend,
        durationMs: result.durationMs,
        usedFallbackEnhancer: result.usedFallbackEnhancer,
        tileSizeUsed: result.tileSizeUsed,
      },
      progress: null,
      error: null,
      recipe: { ...DEFAULT_EDITOR_RECIPE },
      historyPast: [],
      historyFuture: [],
    });
  },

  failProcessing: (message) =>
    set({
      stage: 'dashboard',
      progress: null,
      error: message,
    }),

  goToStage: (stage) => set({ stage }),

  returnToDashboard: () => {
    const prev = get();
    revokeAssetUrl(prev.original);
    revokeAssetUrl(prev.enhanced);
    set({
      stage: 'dashboard',
      original: null,
      enhanced: null,
      enhanceMeta: null,
      progress: null,
      error: null,
      recipe: { ...DEFAULT_EDITOR_RECIPE },
      historyPast: [],
      historyFuture: [],
    });
  },

  updateRecipe: (patch, recordHistory = false) =>
    set((s) => {
      const next = { ...s.recipe, ...patch };
      if (!recordHistory) {
        return { recipe: next };
      }
      const past = [...s.historyPast, s.recipe].slice(-MAX_HISTORY);
      return {
        recipe: next,
        historyPast: past,
        historyFuture: [],
      };
    }),

  commitRecipeSnapshot: (prev) =>
    set((s) => ({
      historyPast: [...s.historyPast, prev].slice(-MAX_HISTORY),
      historyFuture: [],
    })),

  resetRecipe: () =>
    set((s) => ({
      recipe: { ...DEFAULT_EDITOR_RECIPE },
      historyPast: [...s.historyPast, s.recipe].slice(-MAX_HISTORY),
      historyFuture: [],
    })),

  undoRecipe: () =>
    set((s) => {
      if (s.historyPast.length === 0) return s;
      const previous = s.historyPast[s.historyPast.length - 1];
      return {
        recipe: previous,
        historyPast: s.historyPast.slice(0, -1),
        historyFuture: [s.recipe, ...s.historyFuture].slice(0, MAX_HISTORY),
      };
    }),

  redoRecipe: () =>
    set((s) => {
      if (s.historyFuture.length === 0) return s;
      const [next, ...rest] = s.historyFuture;
      return {
        recipe: next,
        historyPast: [...s.historyPast, s.recipe].slice(-MAX_HISTORY),
        historyFuture: rest,
      };
    }),
}));
