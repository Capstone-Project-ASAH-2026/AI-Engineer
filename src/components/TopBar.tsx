import type { WorkspaceTab } from '../types';

interface TopBarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onPrimaryAction: () => void;
}

const NAV_ITEMS: Array<{ id: WorkspaceTab; label: string }> = [
  { id: 'curator', label: 'Kurator Live' },
  { id: 'preprocessing', label: 'Data & RAG' },
  { id: 'evaluation', label: 'Evaluasi Model' },
  { id: 'docs', label: 'Kontrak API FS' },
];

export function TopBar({ activeTab, onSelectTab, onPrimaryAction }: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#E7E2D8] bg-[#FAF8F4]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
        <button
          type="button"
          onClick={() => onSelectTab('curator')}
          className="font-serif text-xl font-semibold tracking-tight text-[#1B4332] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1B4332]"
        >
          Gerai Muslim
        </button>

        <nav
          aria-label="Navigasi utama"
          className="hidden md:flex items-center gap-7 text-sm font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1B4332] ${
                  isActive
                    ? 'text-[#1C1917] font-semibold'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span className="absolute inset-x-0 -bottom-[17px] h-0.5 bg-[#1B4332]" />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onPrimaryAction}
            className="rounded-lg bg-[#1B4332] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#143326] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B4332]"
          >
            Salin Endpoint FS
          </button>
        </div>
      </div>

      <nav
        aria-label="Navigasi mobile"
        className="flex md:hidden items-center gap-4 overflow-x-auto border-t border-[#E7E2D8] px-6 py-2.5 text-xs font-medium"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`whitespace-nowrap shrink-0 cursor-pointer ${
                isActive ? 'font-semibold text-[#1B4332] underline underline-offset-4' : 'text-[#57534E]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
