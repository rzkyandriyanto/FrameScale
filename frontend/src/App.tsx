import { useEffect, useRef, useState } from 'react';
import {
  decodeImageFile,
  enhancePhoto,
  sessionStore,
  type AppStage,
} from '@framescale/photo-backend';
import { Navbar } from './components/Navbar';
import { useSession } from './hooks/useSession';
import { DashboardScreen } from './screens/DashboardScreen';
import { ProcessingScreen } from './screens/ProcessingScreen';
import { CompareScreen } from './screens/CompareScreen';
import { EditorScreen } from './screens/EditorScreen';

export function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const abortRef = useRef<AbortController | null>(null);

  const stage = useSession((s) => s.stage);
  const original = useSession((s) => s.original);
  const enhanced = useSession((s) => s.enhanced);
  const enhanceMeta = useSession((s) => s.enhanceMeta);
  const config = useSession((s) => s.config);
  const progress = useSession((s) => s.progress);
  const error = useSession((s) => s.error);
  const recipe = useSession((s) => s.recipe);
  const canUndo = useSession((s) => s.historyPast.length > 0);
  const canRedo = useSession((s) => s.historyFuture.length > 0);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const handleSelectFile = async (file: File) => {
    try {
      const asset = await decodeImageFile(file);
      sessionStore.getState().setOriginal(asset);
    } catch (err) {
      sessionStore
        .getState()
        .failProcessing(err instanceof Error ? err.message : 'Gagal membaca file gambar');
    }
  };

  const handleStartEnhance = async () => {
    const state = sessionStore.getState();
    if (!state.original) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    state.startProcessing();

    try {
      const result = await enhancePhoto(
        state.original,
        state.config,
        (prog) => sessionStore.getState().setProgress(prog),
        controller.signal,
      );
      sessionStore.getState().completeProcessing(result);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        sessionStore.getState().goToStage('dashboard');
        return;
      }
      sessionStore
        .getState()
        .failProcessing(err instanceof Error ? err.message : 'Proses enhance gagal');
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
    }
  };

  const handleCancelEnhance = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    sessionStore.getState().goToStage('dashboard');
  };

  const handleDownloadEnhanced = () => {
    const enh = sessionStore.getState().enhanced;
    if (!enh) return;
    const a = document.createElement('a');
    a.href = enh.url;
    a.download = enh.fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleNavigate = (nextStage: AppStage) => {
    if (stage === 'processing' && nextStage !== 'processing') {
      abortRef.current?.abort();
      abortRef.current = null;
    }
    sessionStore.getState().goToStage(nextStage);
  };

  const handleReturnDashboard = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    sessionStore.getState().returnToDashboard();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--ink)]">
      <Navbar
        stage={stage}
        hasEnhanced={Boolean(enhanced)}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onNavigate={handleNavigate}
        onNewPhoto={handleReturnDashboard}
      />

      <main>
        {stage === 'dashboard' && (
          <DashboardScreen
            theme={theme}
            original={original}
            config={config}
            error={error}
            onSelectFile={handleSelectFile}
            onClearFile={() => sessionStore.getState().returnToDashboard()}
            onUpdateConfig={(patch) => sessionStore.getState().updateConfig(patch)}
            onStartEnhance={handleStartEnhance}
          />
        )}

        {stage === 'processing' && (
          <ProcessingScreen
            original={original}
            progress={progress}
            scale={config.scale}
            onCancel={handleCancelEnhance}
          />
        )}

        {stage === 'compare' && original && enhanced && (
          <CompareScreen
            original={original}
            enhanced={enhanced}
            meta={enhanceMeta}
            onDownloadEnhanced={handleDownloadEnhanced}
            onContinueToEditor={() => sessionStore.getState().goToStage('editor')}
            onReturnDashboard={handleReturnDashboard}
          />
        )}

        {stage === 'editor' && enhanced && (
          <EditorScreen
            enhanced={enhanced}
            recipe={recipe}
            canUndo={canUndo}
            canRedo={canRedo}
            onUpdateRecipe={(patch, record) =>
              sessionStore.getState().updateRecipe(patch, record)
            }
            onCommitSnapshot={(prev) => sessionStore.getState().commitRecipeSnapshot(prev)}
            onUndo={() => sessionStore.getState().undoRecipe()}
            onRedo={() => sessionStore.getState().redoRecipe()}
            onReset={() => sessionStore.getState().resetRecipe()}
            onBackToCompare={() => sessionStore.getState().goToStage('compare')}
            onReturnDashboard={handleReturnDashboard}
          />
        )}
      </main>
    </div>
  );
}
