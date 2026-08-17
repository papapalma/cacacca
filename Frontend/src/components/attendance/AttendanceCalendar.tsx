/**
 * AttendanceCalendar
 *
 * Custom 7-column monthly grid with:
 *   - 9 color-coded status types (all include icon + text, never color alone)
 *   - Today's cell highlighted with a ring; shows Take Attendance / Completed button
 *   - Past completed cells are clickable (onDateClick)
 *   - Future cells are non-interactive
 *   - Hover tooltip on completed cells (Time In, Time Out, Status, Late Duration)
 *   - Month navigation (next disabled at current month)
 *   - adminMode prop: shows completion ratio per cell instead of Take Attendance
 *   - Fully responsive: single-letter day headers on mobile
 */
import { useMemo } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '../ui/tooltip';
import { Button } from '../ui/button';
import { Badge } from '../ui/badge';
import type {
  CalendarDayData,
  CalendarDayStatus,
  AttendanceWindowStatus,
} from '../../services/attendanceService';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface AttendanceCalendarProps {
  calendarData: CalendarDayData[];
  windowStatus: AttendanceWindowStatus | null;
  onTakeAttendance: () => void;
  onDateClick: (date: string) => void;
  month: Date;
  onMonthChange: (month: Date) => void;
  /** Admin mode: show completion ratio per cell, hide Take Attendance button */
  adminMode?: boolean;
  /** For adminMode: total enrolled trainees per day to show X/total */
  totalEnrolled?: number;
}

// ---------------------------------------------------------------------------
// Status configuration
// ---------------------------------------------------------------------------

interface StatusConfig {
  bg: string;
  text: string;
  border: string;
  icon: string;
  label: string;
}

const STATUS_CONFIG: Record<CalendarDayStatus, StatusConfig> = {
  present: {
    bg:     'bg-green-100 dark:bg-green-900/30',
    text:   'text-green-800 dark:text-green-300',
    border: 'border-green-200 dark:border-green-800',
    icon:   '✔',
    label:  'Present',
  },
  late: {
    bg:     'bg-orange-100 dark:bg-orange-900/30',
    text:   'text-orange-800 dark:text-orange-300',
    border: 'border-orange-200 dark:border-orange-800',
    icon:   '⏰',
    label:  'Late',
  },
  absent: {
    bg:     'bg-red-100 dark:bg-red-900/30',
    text:   'text-red-800 dark:text-red-300',
    border: 'border-red-200 dark:border-red-800',
    icon:   '✖',
    label:  'Absent',
  },
  pending: {
    bg:     'bg-blue-100 dark:bg-blue-900/30',
    text:   'text-blue-800 dark:text-blue-300',
    border: 'border-blue-200 dark:border-blue-800',
    icon:   '⏳',
    label:  'Pending',
  },
  excused: {
    bg:     'bg-purple-100 dark:bg-purple-900/30',
    text:   'text-purple-800 dark:text-purple-300',
    border: 'border-purple-200 dark:border-purple-800',
    icon:   '📄',
    label:  'Excused',
  },
  holiday: {
    bg:     'bg-yellow-100 dark:bg-yellow-900/30',
    text:   'text-yellow-800 dark:text-yellow-300',
    border: 'border-yellow-200 dark:border-yellow-800',
    icon:   '★',
    label:  'Holiday',
  },
  weekend: {
    bg:     'bg-gray-100 dark:bg-gray-800/50',
    text:   'text-gray-500 dark:text-gray-400',
    border: 'border-gray-200 dark:border-gray-700',
    icon:   '📅',
    label:  'Weekend',
  },
  future: {
    bg:     'bg-muted/40',
    text:   'text-muted-foreground/50',
    border: 'border-transparent',
    icon:   '',
    label:  '',
  },
  no_session: {
    bg:     'bg-muted/20',
    text:   'text-muted-foreground/40',
    border: 'border-transparent',
    icon:   '',
    label:  '',
  },
};

const CLICKABLE_STATUSES: CalendarDayStatus[] = [
  'present', 'late', 'absent', 'excused', 'pending',
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatTime(iso?: string): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString([], {
    hour:   '2-digit',
    minute: '2-digit',
  });
}

function formatDuration(minutes?: number): string {
  if (!minutes || minutes <= 0) return '—';
  return `${minutes} min`;
}

const DAY_HEADERS_FULL = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_HEADERS_SHORT = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** Returns YYYY-MM-DD for a given Date object */
function toDateString(d: Date): string {
  return d.toISOString().split('T')[0];
}

/** Today as YYYY-MM-DD */
function todayStr(): string {
  return toDateString(new Date());
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function AttendanceCalendar({
  calendarData,
  windowStatus,
  onTakeAttendance,
  onDateClick,
  month,
  onMonthChange,
  adminMode = false,
  totalEnrolled,
}: AttendanceCalendarProps) {
  const today = todayStr();
  const currentMonthDate = new Date();
  currentMonthDate.setDate(1);
  currentMonthDate.setHours(0, 0, 0, 0);

  const displayMonthDate = new Date(month);
  displayMonthDate.setDate(1);
  displayMonthDate.setHours(0, 0, 0, 0);

  const isCurrentMonth =
    displayMonthDate.getFullYear() === currentMonthDate.getFullYear() &&
    displayMonthDate.getMonth() === currentMonthDate.getMonth();

  // Build a map of date → CalendarDayData for fast lookup
  const dataMap = useMemo(() => {
    const m = new Map<string, CalendarDayData>();
    for (const d of calendarData) m.set(d.date, d);
    return m;
  }, [calendarData]);

  // Build the full calendar grid (including padding days from prev/next month)
  const { gridDays, monthLabel } = useMemo(() => {
    const year  = month.getFullYear();
    const mon   = month.getMonth();
    const label = month.toLocaleString('default', { month: 'long', year: 'numeric' });

    const firstDay  = new Date(year, mon, 1).getDay();  // 0=Sun
    const daysInMon = new Date(year, mon + 1, 0).getDate();

    const days: Array<{ date: string | null; day: number | null }> = [];

    // Padding before first day
    for (let i = 0; i < firstDay; i++) {
      days.push({ date: null, day: null });
    }
    // Actual days
    for (let d = 1; d <= daysInMon; d++) {
      const dateStr = `${year}-${String(mon + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      days.push({ date: dateStr, day: d });
    }
    // Padding after last day to complete last row
    while (days.length % 7 !== 0) {
      days.push({ date: null, day: null });
    }

    return { gridDays: days, monthLabel: label };
  }, [month]);

  // Check today's submission state for the Take Attendance / Completed logic
  const todayData = dataMap.get(today);
  const morningDone    = todayData?.record?.morning_status === 'present' ||
                         todayData?.record?.morning_status === 'late';
  const afternoonDone  = todayData?.record?.afternoon_status === 'present' ||
                         todayData?.record?.afternoon_status === 'late';
  const bothDone       = morningDone && afternoonDone;
  const currentSession = windowStatus?.session_label;

  const sessionDone =
    (currentSession === 'morning' && morningDone) ||
    (currentSession === 'afternoon' && afternoonDone);

  function handlePrevMonth() {
    const d = new Date(month);
    d.setMonth(d.getMonth() - 1);
    onMonthChange(d);
  }

  function handleNextMonth() {
    if (isCurrentMonth) return;
    const d = new Date(month);
    d.setMonth(d.getMonth() + 1);
    onMonthChange(d);
  }

  return (
    <TooltipProvider delayDuration={300}>
      <div className="select-none">

        {/* ── Month navigation header ── */}
        <div className="flex items-center justify-between mb-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={handlePrevMonth}
            aria-label="Previous month"
          >
            <ChevronLeft className="size-4" />
          </Button>

          <span className="text-sm font-semibold">{monthLabel}</span>

          <Button
            variant="ghost"
            size="icon"
            onClick={handleNextMonth}
            disabled={isCurrentMonth}
            aria-label="Next month"
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>

        {/* ── Day-of-week headers ── */}
        <div className="grid grid-cols-7 mb-1">
          {DAY_HEADERS_FULL.map((day, i) => (
            <div
              key={day}
              className="text-center text-xs font-medium text-muted-foreground py-1"
            >
              <span className="hidden sm:inline">{day}</span>
              <span className="sm:hidden">{DAY_HEADERS_SHORT[i]}</span>
            </div>
          ))}
        </div>

        {/* ── Calendar grid ── */}
        <div className="grid grid-cols-7 gap-0.5">
          {gridDays.map((cell, idx) => {
            if (!cell.date || cell.day === null) {
              return <div key={`pad-${idx}`} className="h-14 sm:h-16" />;
            }

            const dateStr  = cell.date;
            const dayData  = dataMap.get(dateStr);
            const status   = dayData?.status ?? 'no_session';
            const cfg      = STATUS_CONFIG[status];
            const isToday  = dateStr === today;
            const isFuture = status === 'future';
            const isClickable = CLICKABLE_STATUSES.includes(status) && dateStr <= today && !isToday;

            // Admin mode: completion ratio
            const recordCount = (status !== 'future' && status !== 'weekend' &&
                                 status !== 'holiday' && status !== 'no_session')
              ? 1 : 0;

            return (
              <Tooltip key={dateStr}>
                <TooltipTrigger asChild>
                  <div
                    role={isClickable || isToday ? 'button' : undefined}
                    tabIndex={isClickable ? 0 : undefined}
                    aria-label={`${dateStr}${cfg.label ? `: ${cfg.label}` : ''}`}
                    onClick={() => {
                      if (isClickable) onDateClick(dateStr);
                    }}
                    onKeyDown={(e) => {
                      if ((e.key === 'Enter' || e.key === ' ') && isClickable) {
                        onDateClick(dateStr);
                      }
                    }}
                    className={[
                      'relative flex flex-col items-center justify-start rounded-lg border p-1 transition-all',
                      'h-14 sm:h-16 overflow-hidden',
                      cfg.bg,
                      cfg.border,
                      cfg.text,
                      isToday
                        ? 'ring-2 ring-primary ring-offset-1'
                        : '',
                      isClickable
                        ? 'cursor-pointer hover:ring-1 hover:ring-muted-foreground hover:shadow-sm'
                        : '',
                      isFuture
                        ? 'pointer-events-none opacity-40'
                        : '',
                    ].join(' ')}
                  >
                    {/* Day number */}
                    <span className={`text-xs font-semibold leading-tight ${isToday ? 'text-primary' : ''}`}>
                      {cell.day}
                    </span>

                    {/* Status icon + label (non-today, non-future, non-empty) */}
                    {!isToday && cfg.icon && (
                      <span className="text-xs mt-0.5 leading-none" aria-hidden="true">
                        {cfg.icon}
                      </span>
                    )}
                    {!isToday && cfg.label && (
                      <span className="text-[9px] sm:text-[10px] leading-none hidden sm:block">
                        {cfg.label}
                      </span>
                    )}

                    {/* Admin mode: completion ratio dot */}
                    {adminMode && recordCount > 0 && totalEnrolled && totalEnrolled > 0 && (
                      <span className="text-[9px] leading-none mt-0.5">
                        {recordCount}/{totalEnrolled}
                      </span>
                    )}

                    {/* Today — Take Attendance or Completed */}
                    {isToday && !adminMode && (
                      <div className="w-full mt-0.5 px-0.5">
                        {bothDone ? (
                          <Badge
                            variant="outline"
                            className="w-full justify-center text-[8px] sm:text-[9px] px-0.5 py-0 border-green-400 text-green-600 dark:text-green-400 truncate"
                          >
                            ✔ Done
                          </Badge>
                        ) : windowStatus?.isOpen && !sessionDone ? (
                          <button
                            onClick={(e) => { e.stopPropagation(); onTakeAttendance(); }}
                            aria-label={`Take attendance — ${currentSession === 'morning' ? 'Morning Time In' : 'Afternoon Time Out'}`}
                            className={[
                              'w-full rounded text-[8px] sm:text-[9px] font-medium px-0.5 py-0.5',
                              'bg-primary text-primary-foreground hover:bg-primary/90',
                              'transition-colors leading-tight truncate',
                            ].join(' ')}
                          >
                            {currentSession === 'morning' ? '☀ AM In' : '🌙 PM Out'}
                          </button>
                        ) : (
                          <span className="text-[8px] text-muted-foreground block text-center truncate">
                            {todayData?.record?.morning_status ? '☀✔' : ''}
                            {todayData?.record?.afternoon_status ? ' 🌙✔' : ''}
                            {!todayData?.record ? 'No window' : ''}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </TooltipTrigger>

                {/* Hover tooltip for completed cells */}
                {dayData?.record && CLICKABLE_STATUSES.includes(status) && (
                  <TooltipContent side="top" className="text-xs space-y-0.5">
                    <p className="font-semibold">{cfg.icon} {cfg.label}</p>
                    <p>Time In: {formatTime(dayData.record.morning_time_in ?? dayData.record.check_in_time)}</p>
                    <p>Time Out: {formatTime(dayData.record.afternoon_time_out ?? dayData.record.check_out_time)}</p>
                    {dayData.record.late_duration_minutes != null &&
                     dayData.record.late_duration_minutes > 0 && (
                      <p className="text-orange-500">
                        Late by: {formatDuration(dayData.record.late_duration_minutes)}
                      </p>
                    )}
                    <p className="text-muted-foreground text-[10px]">{dateStr}</p>
                  </TooltipContent>
                )}
              </Tooltip>
            );
          })}
        </div>

        {/* ── Legend ── */}
        <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1">
          {(Object.entries(STATUS_CONFIG) as [CalendarDayStatus, StatusConfig][])
            .filter(([s]) => s !== 'future' && s !== 'no_session')
            .map(([status, cfg]) => (
              <span key={status} className={`flex items-center gap-1 text-[10px] ${cfg.text}`}>
                <span
                  className={`inline-flex size-3 rounded-sm border ${cfg.bg} ${cfg.border}`}
                  aria-hidden="true"
                />
                {cfg.icon && <span aria-hidden="true">{cfg.icon}</span>}
                {cfg.label}
              </span>
            ))}
        </div>
      </div>
    </TooltipProvider>
  );
}
