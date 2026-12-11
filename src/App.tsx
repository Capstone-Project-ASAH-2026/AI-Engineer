import { useEffect, useState } from 'react';
import { CuratorDemoView } from './components/CuratorDemoView';
import { EvaluationView } from './components/EvaluationView';
import { FsDocsView } from './components/FsDocsView';
import { PreprocessingView } from './components/PreprocessingView';
import { TopBar } from './components/TopBar';
import type { HealthResponse, ModelConfigId, ModelConfigSpec, WorkspaceTab } from './types';

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('curator');
  const [configs, setConfigs] = useState<ModelConfigSpec[]>([]);
  const [defaultConfigId, setDefaultConfigId] = useState<ModelConfigId>('flash-lite-hybrid');
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([fetch('/api/assistant/configs'), fetch('/api/assistant/health')])
      .then(async ([cfgRes, healthRes]) => {
        if (cfgRes.ok) {
          const cfgData = await cfgRes.json();
          setConfigs(cfgData.configs || []);
          if (cfgData.default_config_id) setDefaultConfigId(cfgData.default_config_id);
        }
        if (healthRes.ok) {
          const hData = await healthRes.json();
          setHealth(hData);
        }
      })
      .catch(() => {});
  }, []);

  function handleCopyEndpoint() {
    const endpoint = `${window.location.origin}/api/assistant/chat`;
    navigator.clipboard.writeText(endpoint);
    setActiveTab('docs');
    setToast(`Endpoint disalin: ${endpoint}`);
    setTimeout(() => setToast(null), 2600);
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF8F4] text-[#1C1917]">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onPrimaryAction={handleCopyEndpoint}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-10">
        {activeTab === 'curator' && (
          <CuratorDemoView configs={configs} defaultConfigId={defaultConfigId} />
        )}
        {activeTab === 'preprocessing' && <PreprocessingView />}
        {activeTab === 'evaluation' && <EvaluationView />}
        {activeTab === 'docs' && <FsDocsView health={health} />}
      </main>

      <footer className="border-t border-[#E7E2D8] bg-[#FAF8F4] py-6">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-6 text-xs text-[#78716C] sm:flex-row sm:items-center sm:justify-between">
          <span>
            Gerai Muslim · Layanan AI Kurator Buku &amp; Asisten Belanja
          </span>
          <span>
            Salsa Meizira Putri &amp; Abdurrahman Abdul Hamid (Gen AI)
          </span>
        </div>
      </footer>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 rounded-lg border border-[#1B4332] bg-[#1B4332] px-4 py-2.5 text-xs font-semibold text-white shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
