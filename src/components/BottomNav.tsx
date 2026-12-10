import { CalendarClock, Map as MapIcon, MapPin, SlidersHorizontal } from 'lucide-react';

export type TabId = 'map' | 'points' | 'schedule' | 'settings';

interface BottomNavProps {
  activeTab: TabId;
  onSelect: (tab: TabId) => void;
  activeStopCount: number;
  hasRoute: boolean;
}

export function BottomNav({
  activeTab,
  onSelect,
  activeStopCount,
  hasRoute,
}: BottomNavProps) {
  const items: Array<{
    id: TabId;
    label: string;
    icon: typeof MapIcon;
    badge?: string | number;
    dot?: boolean;
  }> = [
    { id: 'map', label: 'Peta', icon: MapIcon },
    {
      id: 'points',
      label: 'Titik',
      icon: MapPin,
      badge: activeStopCount > 0 ? activeStopCount : undefined,
    },
    { id: 'schedule', label: 'Jadwal', icon: CalendarClock, dot: hasRoute },
    { id: 'settings', label: 'Pengaturan', icon: SlidersHorizontal },
  ];

  return (
    <nav
      aria-label="Navigasi Utama"
      className="shrink-0 border-t border-slate-200/90 bg-white/95 backdrop-blur-md px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] z-30"
    >
      <div className="grid grid-cols-4 gap-1 max-w-lg mx-auto">
        {items.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-2xl transition-all ${
                active
                  ? 'text-blue-700 bg-blue-50/90'
                  : 'text-slate-500 hover:text-slate-800 active:bg-slate-100'
              }`}
            >
              <div className="relative">
                <Icon className="w-5 h-5" strokeWidth={active ? 2.3 : 1.9} />
                {item.badge !== undefined && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-blue-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {item.badge}
                  </span>
                )}
                {item.dot && activeTab !== item.id && (
                  <span className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white" />
                )}
              </div>
              <span className={`text-[11px] leading-tight ${active ? 'font-bold' : 'font-medium'}`}>
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

