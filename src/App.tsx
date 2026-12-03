import { useCallback, useEffect, useState } from 'react';
import { Download, LogOut, Menu, NotebookPen, Plus, Search } from 'lucide-react';
import { ConfirmModal } from './components/ConfirmModal';
import { ExportModal } from './components/ExportModal';
import { SyncStatusBadge } from './components/SyncStatusBadge';
import { ThemeToggle } from './components/ThemeToggle';
import { AuthProvider, useAuth } from './features/auth/AuthProvider';
import { AuthScreen } from './features/auth/AuthScreen';
import { EntryComposer } from './features/entries/EntryComposer';
import { EntryTimeline } from './features/entries/EntryTimeline';
import { useEntries } from './features/entries/useEntries';
import { SearchModal } from './features/search/SearchModal';
import { useSync } from './features/sync/useSync';
import { TabModal } from './features/tabs/TabModal';
import { MobileTabBar, TabSidebar } from './features/tabs/TabSidebar';
import { useTabs } from './features/tabs/useTabs';
import { useKeyboardShortcut } from './hooks/useKeyboardShortcut';
import { useTheme } from './hooks/useTheme';
import { DEFAULT_TAB_COLOR } from './lib/colors';
import type { EntryRecord, TabRecord } from './types/database';

const SELECTED_TAB_KEY = 'notelog-selected-tab';

function MainWorkspace({ userId, userEmail }: { userId: string; userEmail?: string }) {
  const { signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { online, status: syncStatus, pendingCount, lastError, syncNow } = useSync(userId);
  const { allTabs, activeTabs, archivedTabs, createTab, updateTab, reorderTab, deleteTab } =
    useTabs(userId);

  const [selectedTabId, setSelectedTabId] = useState<string | null>(() =>
    window.localStorage.getItem(SELECTED_TAB_KEY),
  );
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [highlightedEntryId, setHighlightedEntryId] = useState<string | null>(null);

  const toggleSearch = useCallback(() => {
    setSearchOpen((prev) => !prev);
  }, []);
  useKeyboardShortcut('k', toggleSearch, { metaOrCtrl: true });

  useEffect(() => {
    if (!highlightedEntryId) return;
    const timer = window.setTimeout(() => setHighlightedEntryId(null), 3000);
    return () => window.clearTimeout(timer);
  }, [highlightedEntryId]);

  const [tabModalState, setTabModalState] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    tab?: TabRecord;
  }>({ open: false, mode: 'create' });

  const [confirmDeleteTab, setConfirmDeleteTab] = useState<TabRecord | null>(null);
  const [confirmDeleteEntry, setConfirmDeleteEntry] = useState<EntryRecord | null>(null);

  // Keep selectedTabId valid when tabs load or change
  useEffect(() => {
    if (allTabs.length === 0) {
      if (selectedTabId !== null) setSelectedTabId(null);
      return;
    }
    const exists = selectedTabId && allTabs.some((t) => t.id === selectedTabId);
    if (!exists) {
      const fallback = activeTabs[0] ?? allTabs[0];
      if (fallback) {
        setSelectedTabId(fallback.id);
      }
    }
  }, [allTabs, activeTabs, selectedTabId]);

  useEffect(() => {
    if (selectedTabId) {
      window.localStorage.setItem(SELECTED_TAB_KEY, selectedTabId);
    }
  }, [selectedTabId]);

  const currentTab = allTabs.find((t) => t.id === selectedTabId) ?? null;
  const { entries, createEntry, updateEntry, togglePinEntry, deleteEntry } = useEntries(
    userId,
    currentTab?.id ?? null,
  );

  const handleSaveTabModal = async (name: string, color: string) => {
    if (tabModalState.mode === 'create') {
      const created = await createTab(name, color);
      if (created) {
        setSelectedTabId(created.id);
      }
    } else if (tabModalState.tab) {
      await updateTab(tabModalState.tab.id, { name, color });
    }
  };

  return (
    <div className="flex h-full flex-col bg-slate-50 dark:bg-slate-950">
      <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900 sm:px-4">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            aria-label="Mở danh sách tab"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 md:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="flex shrink-0 items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <NotebookPen className="h-4 w-4" />
            </div>
            <span className="font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              NoteLog
            </span>
          </div>

          {currentTab && (
            <div className="hidden min-w-0 items-center gap-2 border-l border-slate-200 pl-3 dark:border-slate-800 sm:flex">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: currentTab.color ?? DEFAULT_TAB_COLOR }}
              />
              <span className="truncate text-sm font-medium text-slate-700 dark:text-slate-200">
                {currentTab.name}
              </span>
              {currentTab.archived && (
                <span className="shrink-0 whitespace-nowrap rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                  Đã lưu trữ
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <SyncStatusBadge
            online={online}
            status={syncStatus}
            pendingCount={pendingCount}
            lastError={lastError}
            onRetry={() => void syncNow()}
          />
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            title="Tìm kiếm (Ctrl/Cmd + K)"
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-sm text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200 sm:px-3"
          >
            <Search className="h-4 w-4" />
            <span className="hidden sm:inline">Tìm kiếm...</span>
            <kbd className="hidden rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 md:inline">
              Ctrl K
            </kbd>
          </button>
          {userEmail && (
            <span className="hidden text-xs text-slate-500 dark:text-slate-400 lg:inline">
              {userEmail}
            </span>
          )}
          <button
            type="button"
            onClick={() => setExportOpen(true)}
            title="Xuất dữ liệu (Markdown / JSON)"
            aria-label="Xuất dữ liệu"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Download className="h-4 w-4" />
          </button>
          <ThemeToggle theme={theme} onToggle={toggleTheme} />
          <button
            type="button"
            onClick={() => void signOut()}
            title="Đăng xuất"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 sm:px-3"
          >
            <LogOut className="h-4 w-4" />
            <span className="hidden sm:inline">Đăng xuất</span>
          </button>
        </div>
      </header>

      <MobileTabBar
        tabs={activeTabs}
        selectedTabId={selectedTabId}
        onSelectTab={setSelectedTabId}
        onCreateClick={() => setTabModalState({ open: true, mode: 'create' })}
      />

      <div className="flex min-h-0 flex-1">
        <TabSidebar
          activeTabs={activeTabs}
          archivedTabs={archivedTabs}
          selectedTabId={selectedTabId}
          mobileDrawerOpen={mobileDrawerOpen}
          onCloseMobileDrawer={() => setMobileDrawerOpen(false)}
          onSelectTab={setSelectedTabId}
          onCreateClick={() => setTabModalState({ open: true, mode: 'create' })}
          onEditTab={(tab) => setTabModalState({ open: true, mode: 'edit', tab })}
          onToggleArchive={(tab) => void updateTab(tab.id, { archived: !tab.archived })}
          onDeleteTab={(tab) => setConfirmDeleteTab(tab)}
          onReorderTabs={(orderedIds, movedId) => void reorderTab(orderedIds, movedId)}
        />

        <main className="flex min-w-0 flex-1 flex-col">
          {currentTab ? (
            <>
              <EntryTimeline
                tabId={currentTab.id}
                entries={entries}
                highlightedEntryId={highlightedEntryId}
                onUpdateEntry={updateEntry}
                onTogglePinEntry={togglePinEntry}
                onDeleteEntry={(entry) => setConfirmDeleteEntry(entry)}
              />
              <EntryComposer
                tabName={currentTab.name}
                disabled={currentTab.archived}
                onSubmit={createEntry}
              />
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center p-6">
              <div className="max-w-sm rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Chào mừng đến với NoteLog
                </h2>
                <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                  Tạo một tab cho mỗi dự án hoặc công việc để bắt đầu ghi nhật ký.
                </p>
                <button
                  type="button"
                  onClick={() => setTabModalState({ open: true, mode: 'create' })}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500"
                >
                  <Plus className="h-4 w-4" />
                  Tạo tab đầu tiên
                </button>
              </div>
            </div>
          )}
        </main>
      </div>

      <TabModal
        open={tabModalState.open}
        mode={tabModalState.mode}
        initialName={tabModalState.tab?.name ?? ''}
        initialColor={tabModalState.tab?.color ?? DEFAULT_TAB_COLOR}
        onSave={(name, color) => void handleSaveTabModal(name, color)}
        onClose={() => setTabModalState((prev) => ({ ...prev, open: false }))}
      />

      <SearchModal
        open={searchOpen}
        userId={userId}
        tabs={allTabs}
        onClose={() => setSearchOpen(false)}
        onSelectResult={(tabId, entryId) => {
          setSelectedTabId(tabId);
          setHighlightedEntryId(entryId);
        }}
      />

      <ExportModal
        open={exportOpen}
        userId={userId}
        currentTab={currentTab}
        currentTabEntries={entries}
        allTabs={allTabs}
        onClose={() => setExportOpen(false)}
      />

      <ConfirmModal
        open={Boolean(confirmDeleteTab)}
        title="Xoá tab này?"
        description={`Tab "${confirmDeleteTab?.name ?? ''}" và toàn bộ ghi chú bên trong sẽ bị xoá.`}
        confirmLabel="Xoá tab"
        danger
        onConfirm={() => {
          if (confirmDeleteTab) {
            void deleteTab(confirmDeleteTab.id);
          }
          setConfirmDeleteTab(null);
        }}
        onCancel={() => setConfirmDeleteTab(null)}
      />

      <ConfirmModal
        open={Boolean(confirmDeleteEntry)}
        title="Xoá ghi chú này?"
        description="Ghi chú sẽ bị xoá khỏi nhật ký trên tất cả thiết bị sau khi đồng bộ."
        confirmLabel="Xoá ghi chú"
        danger
        onConfirm={() => {
          if (confirmDeleteEntry) {
            void deleteEntry(confirmDeleteEntry.id);
          }
          setConfirmDeleteEntry(null);
        }}
        onCancel={() => setConfirmDeleteEntry(null)}
      />
    </div>
  );
}

function AppShell() {
  const { user, loading, configured } = useAuth();
  const { theme, toggleTheme } = useTheme();

  if (!configured) {
    return (
      <div className="flex min-h-full items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
          <h1 className="mb-2 text-base font-semibold">Thiếu cấu hình Supabase</h1>
          <p>
            Vui lòng kiểm tra file <code>.env.local</code> có đầy đủ{' '}
            <code>VITE_SUPABASE_URL</code> và <code>VITE_SUPABASE_ANON_KEY</code>.
          </p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex min-h-full items-center justify-center text-sm text-slate-500 dark:text-slate-400">
        Đang kiểm tra phiên đăng nhập...
      </div>
    );
  }

  if (!user) {
    return <AuthScreen theme={theme} onToggleTheme={toggleTheme} />;
  }

  return <MainWorkspace userId={user.id} userEmail={user.email} />;
}

export function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  );
}

export default App;
