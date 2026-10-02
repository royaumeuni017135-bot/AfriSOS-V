import React, { useState, useMemo } from 'react';
import { 
  ChevronLeft, 
  ChevronRight, 
  Calendar as CalendarIcon, 
  RotateCcw,
  Sparkles
} from 'lucide-react';

export interface DatePickerCalendarProps {
  selectedDate: string | null; // format YYYY-MM-DD
  onSelectDate: (dateStr: string | null) => void;
  highlightedDates?: Record<string, number> | string[]; // dates 'YYYY-MM-DD' ayant des éléments
  title?: string;
  subtitle?: string;
  className?: string;
  collapsible?: boolean;
  defaultExpanded?: boolean;
}

const DAYS_OF_WEEK = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

const MONTHS_FR = [
  'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
  'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'
];

/**
 * Convertit une date Date en chaîne YYYY-MM-DD (fuseau local)
 */
export function formatDateToKey(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Formate une chaîne YYYY-MM-DD en date lisible en français (ex: "Mardi 29 septembre 2026")
 */
export function formatKeyToHuman(dateKey: string): string {
  try {
    const [y, m, d] = dateKey.split('-').map(Number);
    const dateObj = new Date(y, m - 1, d);
    return dateObj.toLocaleDateString('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
  } catch {
    return dateKey;
  }
}

export const DatePickerCalendar: React.FC<DatePickerCalendarProps> = ({
  selectedDate,
  onSelectDate,
  highlightedDates = {},
  title = 'Navigation par calendrier',
  subtitle,
  className = '',
  collapsible = false,
  defaultExpanded = true
}) => {
  // Détermine le mois/année actuellement affiché (initialisé sur la date sélectionnée ou aujourd'hui)
  const [currentMonthDate, setCurrentMonthDate] = useState<Date>(() => {
    if (selectedDate) {
      const [y, m] = selectedDate.split('-').map(Number);
      return new Date(y, m - 1, 1);
    }
    return new Date();
  });

  const [isExpanded, setIsExpanded] = useState(defaultExpanded);

  // Normalisation des dates mises en avant (Map date -> count)
  const highlightsMap = useMemo<Map<string, number>>(() => {
    const map = new Map<string, number>();
    if (Array.isArray(highlightedDates)) {
      highlightedDates.forEach(dateStr => {
        map.set(dateStr, (map.get(dateStr) || 0) + 1);
      });
    } else if (typeof highlightedDates === 'object' && highlightedDates !== null) {
      Object.entries(highlightedDates).forEach(([dateStr, count]) => {
        if (count > 0) {
          map.set(dateStr, count);
        }
      });
    }
    return map;
  }, [highlightedDates]);

  const year = currentMonthDate.getFullYear();
  const month = currentMonthDate.getMonth();

  const handlePrevMonth = () => {
    setCurrentMonthDate(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentMonthDate(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  const handleToday = () => {
    const today = new Date();
    setCurrentMonthDate(new Date(today.getFullYear(), today.getMonth(), 1));
    onSelectDate(formatDateToKey(today));
  };

  const handleClearSelection = () => {
    onSelectDate(null);
  };

  // Construction de la grille du mois (Lundi premier jour de la semaine)
  const calendarCells = useMemo(() => {
    const firstDayOfMonth = new Date(year, month, 1);
    const lastDayOfMonth = new Date(year, month + 1, 0);
    const totalDays = lastDayOfMonth.getDate();

    // Jour de la semaine du 1er du mois (0 = Dimanche, 1 = Lundi, ...)
    let startDayOfWeek = firstDayOfMonth.getDay();
    // Convertir pour que Lundi = 0, ..., Dimanche = 6
    startDayOfWeek = startDayOfWeek === 0 ? 6 : startDayOfWeek - 1;

    const cells: Array<{
      dateKey: string;
      dayNumber: number;
      isCurrentMonth: boolean;
      isToday: boolean;
      hasItems: boolean;
      itemCount: number;
    }> = [];

    // Jours du mois précédent pour combler la première semaine
    const prevMonthLastDay = new Date(year, month, 0).getDate();
    for (let i = startDayOfWeek - 1; i >= 0; i--) {
      const dayNum = prevMonthLastDay - i;
      const prevDate = new Date(year, month - 1, dayNum);
      const key = formatDateToKey(prevDate);
      const count = highlightsMap.get(key) || 0;
      cells.push({
        dateKey: key,
        dayNumber: dayNum,
        isCurrentMonth: false,
        isToday: false,
        hasItems: count > 0,
        itemCount: count
      });
    }

    // Jours du mois courant
    const todayKey = formatDateToKey(new Date());
    for (let day = 1; day <= totalDays; day++) {
      const curDate = new Date(year, month, day);
      const key = formatDateToKey(curDate);
      const count = highlightsMap.get(key) || 0;
      cells.push({
        dateKey: key,
        dayNumber: day,
        isCurrentMonth: true,
        isToday: key === todayKey,
        hasItems: count > 0,
        itemCount: count
      });
    }

    // Jours du mois suivant pour compléter la dernière semaine
    const remaining = 7 - (cells.length % 7);
    if (remaining < 7) {
      for (let day = 1; day <= remaining; day++) {
        const nextDate = new Date(year, month + 1, day);
        const key = formatDateToKey(nextDate);
        const count = highlightsMap.get(key) || 0;
        cells.push({
          dateKey: key,
          dayNumber: day,
          isCurrentMonth: false,
          isToday: false,
          hasItems: count > 0,
          itemCount: count
        });
      }
    }

    return cells;
  }, [year, month, highlightsMap]);

  // Nombre de jours avec publications ce mois-ci
  const activeDaysThisMonthCount = useMemo(() => {
    let count = 0;
    calendarCells.forEach(c => {
      if (c.isCurrentMonth && c.hasItems) count++;
    });
    return count;
  }, [calendarCells]);

  return (
    <div className={`p-2 rounded-xl bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800/80 shadow-xs space-y-2 ${className}`}>
      
      {/* En-tête du composant */}
      <div className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="w-6 h-6 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center justify-center shrink-0">
            <CalendarIcon className="w-3 h-3 text-[#D4AF37]" />
          </div>
          <div className="min-w-0">
            <h3 className="text-[10px] font-black text-[#171513] dark:text-white uppercase tracking-wider truncate font-serif">
              {title}
            </h3>
            {subtitle ? (
              <p className="text-[8px] text-gray-500 dark:text-gray-400 truncate">
                {subtitle}
              </p>
            ) : (
              <span className="text-[8px] text-[#A98720] dark:text-[#D4AF37] font-bold block">
                {activeDaysThisMonthCount} jour{activeDaysThisMonthCount > 1 ? 's' : ''} d'activité
              </span>
            )}
          </div>
        </div>

        {/* Boutons d'action rapides */}
        <div className="flex items-center gap-1 shrink-0">
          {selectedDate && (
            <button
              onClick={handleClearSelection}
              className="px-1.5 py-0.5 rounded-md bg-amber-500/10 hover:bg-amber-500/20 text-[#A98720] dark:text-[#D4AF37] border border-amber-500/30 text-[8px] font-black flex items-center gap-0.5 transition-all active:scale-95 cursor-pointer min-h-[24px]"
              title="Afficher tous les jours"
            >
              <RotateCcw className="w-2 h-2" />
              <span>Réinitialiser</span>
            </button>
          )}

          {collapsible && (
            <button
              onClick={() => setIsExpanded(prev => !prev)}
              className="px-1.5 py-0.5 rounded-md bg-gray-100 dark:bg-white/5 hover:bg-gray-200 dark:hover:bg-white/10 text-gray-700 dark:text-gray-300 text-[8px] font-bold transition-all min-h-[24px]"
            >
              {isExpanded ? 'Réduire' : 'Calendrier'}
            </button>
          )}
        </div>
      </div>

      {isExpanded && (
        <div className="space-y-1 pt-0.5 animate-in fade-in duration-200">
          
          {/* Navigation Mensuelle : Précédent / Mois Année / Suivant */}
          <div className="flex items-center justify-between bg-[#FAF7F0] dark:bg-black/50 p-0.5 rounded-lg border border-[#E5E0D5] dark:border-gray-800">
            <button
              onClick={handlePrevMonth}
              className="p-1 rounded-md hover:bg-white dark:hover:bg-gray-800 text-gray-700 dark:text-gray-300 transition-colors active:scale-95 cursor-pointer min-h-[24px] min-w-[24px] flex items-center justify-center"
              aria-label="Mois précédent"
            >
              <ChevronLeft className="w-3 h-3" />
            </button>

            <div className="text-center flex items-center gap-1">
              <span className="text-[9px] font-black text-[#171513] dark:text-white uppercase tracking-wider">
                {MONTHS_FR[month]} {year}
              </span>
            </div>

            <button
              onClick={handleNextMonth}
              className="p-1 rounded-md hover:bg-white dark:hover:bg-gray-800 text-gray-700 dark:text-gray-300 transition-colors active:scale-95 cursor-pointer min-h-[24px] min-w-[24px] flex items-center justify-center"
              aria-label="Mois suivant"
            >
              <ChevronRight className="w-3 h-3" />
            </button>
          </div>

          {/* Grille des jours de la semaine */}
          <div className="grid grid-cols-7 gap-0.5 text-center">
            {DAYS_OF_WEEK.map((d) => (
              <span 
                key={d} 
                className="text-[8px] font-black uppercase text-gray-400 dark:text-gray-500 py-0.5"
              >
                {d}
              </span>
            ))}
          </div>

          {/* Grille des cellules de dates */}
          <div className="grid grid-cols-7 gap-0.5">
            {calendarCells.map((cell) => {
              const isSelected = selectedDate === cell.dateKey;

              return (
                <button
                  key={cell.dateKey}
                  onClick={() => {
                    if (isSelected) {
                      onSelectDate(null);
                    } else {
                      onSelectDate(cell.dateKey);
                    }
                  }}
                  className={`relative flex flex-col items-center justify-center py-1 px-0.5 rounded-md text-[9px] transition-all active:scale-95 min-h-[28px] cursor-pointer ${
                    isSelected
                      ? 'bg-[#D4AF37] text-stone-950 font-black shadow-sm ring-1 ring-[#D4AF37]/50 scale-102 z-10'
                      : cell.isToday
                      ? 'bg-amber-500/10 text-[#A98720] dark:text-[#D4AF37] font-bold border border-amber-500/30'
                      : cell.isCurrentMonth
                      ? 'text-[#171513] dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-white/5 font-medium'
                      : 'text-gray-300 dark:text-gray-700 hover:bg-gray-50 dark:hover:bg-white/5'
                  }`}
                  aria-label={`${cell.dayNumber} ${MONTHS_FR[month]} ${year}${cell.hasItems ? `, ${cell.itemCount} élément(s)` : ''}`}
                  aria-pressed={isSelected}
                >
                  <span className="leading-none">
                    {cell.dayNumber}
                  </span>

                  {/* Indicateur visuel de présence d'éléments (pastille dorée ou verte) */}
                  {cell.hasItems && (
                    <div className="mt-0.5 flex items-center justify-center">
                      <span 
                        className={`w-0.5 h-0.5 rounded-full ${
                          isSelected 
                            ? 'bg-black' 
                            : 'bg-[#D4AF37]'
                        }`} 
                      />
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Bannière de confirmation du filtre sélectionné */}
          {selectedDate && (
            <div className="pt-0.5">
              <div className="p-1.5 rounded-lg bg-amber-500/5 dark:bg-[#D4AF37]/5 border border-amber-500/20 flex items-center justify-between gap-1 text-[9px]">
                <div className="flex items-center gap-1 min-w-0">
                  <span className="text-[10px]">🗓️</span>
                  <div className="min-w-0">
                    <span className="text-[8px] uppercase font-bold text-gray-500 dark:text-gray-400 block leading-tight">
                      Date active
                    </span>
                    <strong className="text-[9px] text-[#171513] dark:text-white capitalize truncate block">
                      {formatKeyToHuman(selectedDate)}
                    </strong>
                  </div>
                </div>

                <button
                  onClick={handleClearSelection}
                  className="px-1.5 py-0.5 rounded-md bg-white dark:bg-black/60 hover:bg-gray-100 dark:hover:bg-white/10 text-gray-700 dark:text-gray-200 text-[8px] font-bold border border-gray-200 dark:border-gray-800 transition-colors shrink-0 min-h-[20px] cursor-pointer"
                >
                  Effacer
                </button>
              </div>
            </div>
          )}

        </div>
      )}

    </div>
  );
};
