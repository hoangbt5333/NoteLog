import { useState } from 'react';
import {
  DndContext,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Archive,
  ArchiveRestore,
  GripVertical,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { DEFAULT_TAB_COLOR } from '../../lib/colors';
import { cn } from '../../lib/utils';
import type { TabRecord } from '../../types/database';

interface SortableTabItemProps {
  tab: TabRecord;
  selected: boolean;
  onSelect: () => void;
  onEdit: () => void;
  onToggleArchive: () => void;
  onDelete: () => void;
}

function SortableTabItem({
  tab,
  selected,
  onSelect,
  onEdit,
  onToggleArchive,
  onDelete,
}: SortableTabItemProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: tab.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        'group flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-sm transition',
        selected
          ? 'bg-indigo-50 font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
          : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70',
        isDragging && 'z-20 bg-white shadow-lg ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700',
      )}
    >
      <button
        type="button"
        aria-label={`Kéo để sắp xếp ${tab.name}`}
        className="cursor-grab touch-none rounded p-1 text-slate-400 opacity-60 hover:text-slate-600 active:cursor-grabbing group-hover:opacity-100 dark:hover:text-slate-200"
        {...attributes}
        {...listeners}
      >
        <GripVertical className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        onClick={onSelect}
        className="flex min-w-0 flex-1 items-center gap-2 py-0.5 text-left"
      >
        <span
          className="h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: tab.color ?? DEFAULT_TAB_COLOR }}
        />
        <span className="truncate">{tab.name}</span>
      </button>

      <div className="flex shrink-0 items-center gap-0.5 opacity-100 transition md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100">
        <button
          type="button"
          onClick={onEdit}
          title="Đổi tên / màu"
          aria-label={`Chỉnh sửa ${tab.name}`}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-100"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onToggleArchive}
          title={tab.archived ? 'Khôi phục tab' : 'Lưu trữ tab'}
          aria-label={tab.archived ? `Khôi phục ${tab.name}` : `Lưu trữ ${tab.name}`}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-100"
        >
          {tab.archived ? (
            <ArchiveRestore className="h-3.5 w-3.5" />
          ) : (
            <Archive className="h-3.5 w-3.5" />
          )}
        </button>
        <button
          type="button"
          onClick={onDelete}
          title="Xoá tab"
          aria-label={`Xoá ${tab.name}`}
          className="rounded-lg p-1 text-slate-400 hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

interface TabSidebarProps {
  activeTabs: TabRecord[];
  archivedTabs: TabRecord[];
  selectedTabId: string | null;
  mobileDrawerOpen: boolean;
  onCloseMobileDrawer: () => void;
  onSelectTab: (tabId: string) => void;
  onCreateClick: () => void;
  onEditTab: (tab: TabRecord) => void;
  onToggleArchive: (tab: TabRecord) => void;
  onDeleteTab: (tab: TabRecord) => void;
  onReorderTabs: (orderedIds: string[], movedId: string) => void;
}

export function TabSidebar({
  activeTabs,
  archivedTabs,
  selectedTabId,
  mobileDrawerOpen,
  onCloseMobileDrawer,
  onSelectTab,
  onCreateClick,
  onEditTab,
  onToggleArchive,
  onDeleteTab,
  onReorderTabs,
}: TabSidebarProps) {
  const [showArchived, setShowArchived] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const list = showArchived ? archivedTabs : activeTabs;
    const oldIndex = list.findIndex((t) => t.id === active.id);
    const newIndex = list.findIndex((t) => t.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const reordered = arrayMove(list, oldIndex, newIndex);
    onReorderTabs(
      reordered.map((t) => t.id),
      String(active.id),
    );
  };

  const renderList = (tabs: TabRecord[], isMobile = false) => (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={tabs.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <div className="space-y-1">
          {tabs.map((tab) => (
            <SortableTabItem
              key={tab.id}
              tab={tab}
              selected={tab.id === selectedTabId}
              onSelect={() => {
                onSelectTab(tab.id);
                if (isMobile) onCloseMobileDrawer();
              }}
              onEdit={() => onEditTab(tab)}
              onToggleArchive={() => onToggleArchive(tab)}
              onDelete={() => onDeleteTab(tab)}
            />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );

  const sidebarContent = (isMobile: boolean) => (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-slate-200 px-3 py-3 dark:border-slate-800">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Các tab ({activeTabs.length})
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onCreateClick}
            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-indigo-500"
          >
            <Plus className="h-3.5 w-3.5" />
            Mới
          </button>
          {isMobile && (
            <button
              type="button"
              onClick={onCloseMobileDrawer}
              aria-label="Đóng danh sách tab"
              className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2">
        {activeTabs.length === 0 ? (
          <div className="px-2 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
            Chưa có tab nào. Bấm <strong>Mới</strong> để bắt đầu.
          </div>
        ) : (
          renderList(activeTabs, isMobile)
        )}

        {archivedTabs.length > 0 && (
          <div className="mt-4 border-t border-slate-200 pt-3 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setShowArchived((v) => !v)}
              className="mb-2 flex w-full items-center justify-between px-2 text-xs font-medium text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
            >
              <span>Đã lưu trữ ({archivedTabs.length})</span>
              <span>{showArchived ? 'Ẩn' : 'Hiện'}</span>
            </button>
            {showArchived && renderList(archivedTabs, isMobile)}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 md:block">
        {sidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-40 flex bg-slate-950/50 backdrop-blur-[2px] md:hidden"
          onClick={onCloseMobileDrawer}
        >
          <aside
            className="h-full w-72 max-w-[82vw] border-r border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}

interface MobileTabBarProps {
  tabs: TabRecord[];
  selectedTabId: string | null;
  onSelectTab: (tabId: string) => void;
  onCreateClick: () => void;
}

export function MobileTabBar({
  tabs,
  selectedTabId,
  onSelectTab,
  onCreateClick,
}: MobileTabBarProps) {
  return (
    <div className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900 md:hidden">
      {tabs.map((tab) => {
        const selected = tab.id === selectedTabId;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onSelectTab(tab.id)}
            className={cn(
              'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition',
              selected
                ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-500/70 dark:bg-indigo-950/60 dark:text-indigo-300'
                : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300',
            )}
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: tab.color ?? DEFAULT_TAB_COLOR }}
            />
            <span className="max-w-[140px] truncate">{tab.name}</span>
          </button>
        );
      })}
      <button
        type="button"
        onClick={onCreateClick}
        aria-label="Tạo tab mới"
        className="inline-flex shrink-0 items-center gap-1 rounded-full border border-dashed border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300"
      >
        <Plus className="h-3.5 w-3.5" />
        Tab
      </button>
    </div>
  );
}
