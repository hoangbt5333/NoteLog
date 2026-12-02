export interface TabColorOption {
  id: string;
  label: string;
  hex: string;
}

export const TAB_COLORS: TabColorOption[] = [
  { id: 'indigo', label: 'Chàm', hex: '#4f46e5' },
  { id: 'sky', label: 'Xanh dương', hex: '#0284c7' },
  { id: 'emerald', label: 'Xanh lá', hex: '#059669' },
  { id: 'amber', label: 'Hổ phách', hex: '#d97706' },
  { id: 'rose', label: 'Hồng đỏ', hex: '#e11d48' },
  { id: 'violet', label: 'Tím', hex: '#7c3aed' },
  { id: 'orange', label: 'Cam', hex: '#ea580c' },
  { id: 'slate', label: 'Xám', hex: '#475569' },
];

export const DEFAULT_TAB_COLOR = TAB_COLORS[0]!.hex;
