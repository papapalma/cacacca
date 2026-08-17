/**
 * TraineeAttendancePage  —  /trainee/attendance
 *
 * REDESIGNED LAYOUT (Based on Figma reference):
 *   1. Header Section:
 *      - Greeting: "Good morning, [Name]" / "Good afternoon, [Name]"
 *      - Date display: Monday, August 17, 2026
 *      - Responsive layout for mobile/tablet/desktop
 *   
 *   2. Main Content Grid (Desktop Layout):
 *      - Left Sidebar (25-30%): Session punch status
 *        - MORNING session card with punch-in button
 *        - AFTERNOON session card with punch-in button
 *        - Quick stats: Sessions | Streak | Attendance %
 *        - Day details section showing today's details
 *      
 *      - Right Calendar (70-75%): Large calendar grid
 *        - Month header with navigation (prev/next)
 *        - Legend: Present • Late • Absent
 *        - Full-month calendar view (6 weeks)
 *        - Today highlighted with border
 *        - Today's date selected by default
 *
 *   3. Responsive Behavior:
 *      - Desktop (1024px+): Side-by-side layout
 *      - Tablet (768px): Stack vertically
 *      - Mobile (320px): Full-width, collapsible panels
 *
 * Data Management:
 *   - Loads calendarData + windowStatus in parallel on mount
 *   - Polls windowStatus every 30s; refetches calendar when open/closed flips
 *   - Countdown ticks every second; when it hits 0 refetches window
 *   - After submission: refetch both
 */
import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import DashboardLayout from '../components/DashboardLayout';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Progress } from '../components/ui/progress';
import { Skeleton } from '../components/ui/skeleton';
import { Button } from '../components/ui/button';
import {
  CheckCircle2, Clock, XCircle, TrendingUp, AlertCircle, ChevronLeft, ChevronRight,
} from 'lucide-react';
import { toast } from 'sonner';
import attendanceService from '../services/attendanceService';
import type {
  CalendarDayData,
  AttendanceWindowStatus,
  CalendarDayStatus,
} from '../services/attendanceService';
import AttendanceCalendar from '../components/attendance/AttendanceCalendar';
import AttendanceSubmitFlow from '../components/attendance/AttendanceSubmitFlow';
import { AttendanceStatusDot } from '../components/attendance/AttendanceStatusBadge';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatCountdown(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

function currentYearMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function computeStats(data: CalendarDayData[]) {
  const trackable: CalendarDayStatus[] = ['present', 'late', 'absent', 'excused', 'pending'];
  const tracked = data.filter((d) => trackable.includes(d.status));
  const present = data.filter((d) => d.status === 'present').length;
  const late    = data.filter((d) => d.status === 'late').length;
  const absent  = data.filter((d) => d.status === 'absent').length;
  const total   = tracked.length;
  const rate    = total > 0 ? Math.round(((present + late) / total) * 100) : 0;
  return { present, late, absent, rate, total };
}

function getStatusColor(status: CalendarDayStatus): string {
  switch (status) {
    case 'present':
      return 'text-green-700 dark:text-green-400';
    case 'late':
      return 'text-yellow-700 dark:text-yellow-400';
    case 'absent':
      return 'text-red-700 dark:text-red-400';
    case 'excused':
      return 'text-blue-700 dark:text-blue-400';
    case 'pending':
      return 'text-gray-700 dark:text-gray-400';
    default:
      return 'text-muted-foreground';
  }
}

function getStatusBgColor(status: CalendarDayStatus): string {
  switch (status) {
    case 'present':
      return 'bg-green-50 dark:bg-green-950/30';
    case 'late':
      return 'bg-yellow-50 dark:bg-yellow-950/30';
    case 'absent':
      return 'bg-red-50 dark:bg-red-950/30';
    case 'excused':
      return 'bg-blue-50 dark:bg-blue-950/30';
    case 'pending':
      return 'bg-gray-50 dark:bg-gray-950/30';
    default:
      return 'bg-muted/30';
  }
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function TraineeAttendancePage() {
  const navigate = useNavigate();

  const [loading,       setLoading]       = useState(true);
  const [calendarData,  setCalendarData]  = useState<CalendarDayData[]>([]);
  const [windowStatus,  setWindowStatus]  = useState<AttendanceWindowStatus | null>(null);
  const [displayMonth,  setDisplayMonth]  = useState<Date>(new Date());
  const [countdown,     setCountdown]     = useState<number>(0);

  // Track whether window was open on last poll to detect flip
  const prevIsOpen = useRef<boolean | null>(null);
  const yearMonth  = useRef<string>(currentYearMonth());
  // Track notification: fire once per window-open event, 15 min before
  const notifiedRef = useRef<boolean>(false);

  // ── Fetch helpers ─────────────────────────────────────────────────────────
  const fetchCalendar = useCallback(async (ym: string) => {
    try {
      const res = await attendanceService.getCalendarMonth(ym);
      setCalendarData(res.data ?? []);
    } catch {
      // silent — don't toast on background refresh
    }
  }, []);

  const fetchWindow = useCallback(async () => {
    try {
      const res = await attendanceService.getWindowStatus();
      const ws = res.data ?? null;

      // If open/closed state flipped → refetch calendar
      if (prevIsOpen.current !== null && prevIsOpen.current !== ws?.isOpen) {
        fetchCalendar(yearMonth.current);
      }
      prevIsOpen.current = ws?.isOpen ?? false;
      setWindowStatus(ws);

      // Seed countdown
      const secs = ws?.isOpen
        ? (ws.seconds_until_close ?? 0)
        : (ws?.seconds_until_open ?? 0);
      setCountdown(Math.max(0, secs));
    } catch {
      // silent
    }
  }, [fetchCalendar]);

  // ── Initial load ──────────────────────────────────────────────────────────
  useEffect(() => {
    const ym = currentYearMonth();
    yearMonth.current = ym;
    setLoading(true);

    Promise.all([
      attendanceService.getCalendarMonth(ym),
      attendanceService.getWindowStatus(),
    ])
      .then(([calRes, winRes]) => {
        const ws = winRes.data ?? null;
        setCalendarData(calRes.data ?? []);
        setWindowStatus(ws);
        prevIsOpen.current = ws?.isOpen ?? false;
        const secs = ws?.isOpen
          ? (ws.seconds_until_close ?? 0)
          : (ws?.seconds_until_open ?? 0);
        setCountdown(Math.max(0, secs));
      })
      .catch(() => toast.error('Failed to load attendance data'))
      .finally(() => setLoading(false));
  }, []);

  // ── 30-second poll for window status ─────────────────────────────────────
  useEffect(() => {
    const interval = setInterval(fetchWindow, 30_000);
    return () => clearInterval(interval);
  }, [fetchWindow]);

  // ── 1-second countdown ticker ─────────────────────────────────────────────
  useEffect(() => {
    const tick = setInterval(() => {
      setCountdown((prev) => {
        const next = prev <= 1 ? 0 : prev - 1;

        // Fire a browser notification once when ~15 min before window opens
        if (
          next > 0 &&
          next <= 900 &&
          !notifiedRef.current &&
          !windowStatus?.isOpen &&
          'Notification' in window &&
          Notification.permission === 'granted'
        ) {
          notifiedRef.current = true;
          const mins = Math.ceil(next / 60);
          new Notification('Attendance opens soon', {
            body:  `Your attendance window opens in ${mins} minute${mins !== 1 ? 's' : ''}.`,
            icon:  '/icons/icon-192x192.png',
            tag:   'attendance-reminder',
          });
        }

        // Reset notified flag when a new window cycle starts
        if (next === 0) {
          notifiedRef.current = false;
          fetchWindow();
        }

        return next;
      });
    }, 1000);
    return () => clearInterval(tick);
  }, [fetchWindow, windowStatus?.isOpen]);

  // ── Month navigation ──────────────────────────────────────────────────────
  const handleMonthChange = useCallback((newMonth: Date) => {
    setDisplayMonth(newMonth);
    const ym = `${newMonth.getFullYear()}-${String(newMonth.getMonth() + 1).padStart(2, '0')}`;
    yearMonth.current = ym;
    fetchCalendar(ym);
  }, [fetchCalendar]);

  // ── After submission complete ─────────────────────────────────────────────
  const handleSubmitComplete = useCallback(() => {
    fetchCalendar(yearMonth.current);
    fetchWindow();
  }, [fetchCalendar, fetchWindow]);

  // ── Navigate to date details ──────────────────────────────────────────────
  const handleDateClick = useCallback((date: string) => {
    navigate(`/trainee/attendance/${date}`);
  }, [navigate]);

  // ── Derived stats ─────────────────────────────────────────────────────────
  const stats = computeStats(calendarData);

  // ── Today's status (for status card) ─────────────────────────────────────
  const todayStr = new Date().toISOString().split('T')[0];
  const todayData = calendarData.find((d) => d.date === todayStr);

  const countdownLabel = (() => {
    if (!windowStatus) return 'No attendance window today';
    if (windowStatus.isOpen) {
      return countdown > 0
        ? `Closes in ${formatCountdown(countdown)}`
        : 'Window closing…';
    }
    return countdown > 0
      ? `Opens in ${formatCountdown(countdown)}`
      : 'Window opening…';
  })();

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  if (loading) {
    return (
      <DashboardLayout title="Attendance">
        <div className="space-y-6">
          {/* Header skeleton */}
          <div className="space-y-2 mb-6">
            <Skeleton className="h-8 w-64" />
            <Skeleton className="h-5 w-48" />
          </div>

          {/* Main content skeleton */}
          <div className="grid gap-6 lg:grid-cols-4">
            {/* Left sidebar skeleton */}
            <div className="lg:col-span-1 space-y-4">
              <Card>
                <CardContent className="pt-6 space-y-4">
                  <Skeleton className="h-20 w-full" />
                  <Skeleton className="h-20 w-full" />
                </CardContent>
              </Card>
              <Card>
                <CardContent className="pt-6 space-y-3">
                  <Skeleton className="h-6 w-20" />
                  <Skeleton className="h-6 w-20" />
                  <Skeleton className="h-6 w-20" />
                </CardContent>
              </Card>
            </div>

            {/* Calendar skeleton (spans 3 cols on desktop) */}
            <div className="lg:col-span-3">
              <Card>
                <CardHeader>
                  <Skeleton className="h-6 w-40" />
                </CardHeader>
                <CardContent>
                  <Skeleton className="h-96 w-full rounded-lg" />
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  // Get recent records (last 5-7 sorted by date descending)
  const recentRecords = [...calendarData]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 7);

  // ── Format greeting based on time of day ──────────────────────────────────
  const currentHour = new Date().getHours();
  const greeting = currentHour < 12 ? 'Good morning' : currentHour < 18 ? 'Good afternoon' : 'Good evening';
  
  // Get trainee name from localStorage or show generic name
  const traineeNameFromStorage = (() => {
    try {
      const profile = localStorage.getItem('traineeProfile');
      if (profile) {
        const parsed = JSON.parse(profile);
        return parsed.firstName || 'Trainee';
      }
    } catch {
      // silent
    }
    return 'Trainee';
  })();

  // ── Format current date ───────────────────────────────────────────────────
  const today = new Date();
  const dateString = today.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <DashboardLayout title="Attendance">
      <div className="space-y-6">

        {/* ── Header Section with Greeting ── */}
        <div className="space-y-1">
          <h1 className="text-3xl font-bold">
            {greeting}, <span className="text-amber-500">{traineeNameFromStorage}</span>
          </h1>
          <p className="text-sm text-muted-foreground">
            Punch in for each session, then browse your month on the right.
          </p>
          <p className="text-xs text-muted-foreground mt-2">{dateString}</p>
        </div>

        {/* ── Main Grid Layout: Left Sidebar + Right Calendar ── */}
        <div className="grid gap-6 lg:grid-cols-4">

          {/* ── Left Sidebar: Session Punch Status + Stats ── */}
          <div className="lg:col-span-1 space-y-4">

            {/* MORNING Session Card */}
            <Card className="overflow-hidden border-l-4 border-l-teal-500 dark:border-l-teal-400">
              <CardContent className="p-4">
                <div className="flex items-start gap-3">
                  <div className="flex-shrink-0 mt-1">
                    {windowStatus?.session_label === 'morning' && windowStatus?.isOpen ? (
                      <Button
                        size="lg"
                        variant="ghost"
                        className="h-14 w-14 rounded-full p-0 border-2 border-teal-500 hover:bg-teal-50 dark:hover:bg-teal-950/30"
                        onClick={() => {
                          const flow = document.querySelector('[data-attendance-flow]') as HTMLElement;
                          if (flow) flow.click();
                        }}
                      >
                        <span className="text-2xl font-bold text-teal-600">+</span>
                      </Button>
                    ) : (
                      <div className="h-14 w-14 rounded-full border-2 border-teal-300 dark:border-teal-700 flex items-center justify-center opacity-40">
                        <span className="text-xl text-teal-600">☀</span>
                      </div>
                    )}
                  </div>
                  <div className="flex-1">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Morning</p>
                    <p className="text-sm font-medium mt-1">
                      {windowStatus?.session_label === 'morning' && windowStatus?.isOpen
                        ? 'Punch in'
                        : todayData?.status === 'present' || todayData?.status === 'late' 
                          ? 'Done'
                          : 'Not punched'}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* AFTERNOON Session Card */}
            <Card className="overflow-hidden border-l-4 border-l-teal-500 dark:border-l-teal-400">
              <CardContent className="p-4">
                <div className="flex items-start gap-3">
                  <div className="flex-shrink-0 mt-1">
                    {windowStatus?.session_label === 'afternoon' && windowStatus?.isOpen ? (
                      <Button
                        size="lg"
                        variant="ghost"
                        className="h-14 w-14 rounded-full p-0 border-2 border-teal-500 hover:bg-teal-50 dark:hover:bg-teal-950/30"
                        onClick={() => {
                          const flow = document.querySelector('[data-attendance-flow]') as HTMLElement;
                          if (flow) flow.click();
                        }}
                      >
                        <span className="text-2xl font-bold text-teal-600">+</span>
                      </Button>
                    ) : (
                      <div className="h-14 w-14 rounded-full border-2 border-teal-300 dark:border-teal-700 flex items-center justify-center opacity-40">
                        <span className="text-xl text-teal-600">🌙</span>
                      </div>
                    )}
                  </div>
                  <div className="flex-1">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Afternoon</p>
                    <p className="text-sm font-medium mt-1">
                      {windowStatus?.session_label === 'afternoon' && windowStatus?.isOpen
                        ? 'Punch in'
                        : 'Not punched'}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Quick Stats */}
            <Card>
              <CardContent className="p-4 space-y-3">
                <div>
                  <p className="text-xs font-semibold text-muted-foreground uppercase">Sessions</p>
                  <p className="text-2xl font-bold text-orange-600">{stats.present + stats.late}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-muted-foreground uppercase">Streak</p>
                  <p className="text-2xl font-bold text-green-600">{Math.floor(stats.total / 4)}d</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-muted-foreground uppercase">Attendance</p>
                  <div className="flex items-baseline gap-2">
                    <p className="text-2xl font-bold text-blue-600">{stats.rate}%</p>
                  </div>
                  <Progress value={stats.rate} className="h-1.5 mt-1" />
                </div>
              </CardContent>
            </Card>

            {/* Day Detail Card */}
            {todayData && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Day Detail</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <div className="text-sm">
                    <p className="font-medium">Today</p>
                    {todayData.timeIn && (
                      <p className="text-xs text-muted-foreground">
                        Check-in: {new Date(todayData.timeIn).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    )}
                    {todayData.timeOut && (
                      <p className="text-xs text-muted-foreground">
                        Check-out: {new Date(todayData.timeOut).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}

          </div>

          {/* ── Right Calendar: Large Month View ── */}
          <div className="lg:col-span-3">
            <Card className="shadow-lg">
              <CardHeader className="pb-4 border-b">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-lg font-semibold">
                      {displayMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                    </h2>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleMonthChange(new Date(displayMonth.getFullYear(), displayMonth.getMonth() - 1))}
                      className="h-8 w-8 p-0"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleMonthChange(new Date(displayMonth.getFullYear(), displayMonth.getMonth() + 1))}
                      className="h-8 w-8 p-0"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>

                {/* Legend */}
                <div className="flex items-center gap-4 mt-4 text-xs">
                  <div className="flex items-center gap-2">
                    <div className="h-2 w-2 rounded-full bg-teal-500" />
                    <span>Present</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="h-2 w-2 rounded-full bg-amber-500" />
                    <span>Late</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="h-2 w-2 rounded-full bg-neutral-500" />
                    <span>Absent</span>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="p-4">
                <AttendanceSubmitFlow
                  windowStatus={windowStatus}
                  onComplete={handleSubmitComplete}
                >
                  {(triggerAttendance) => (
                    <AttendanceCalendar
                      calendarData={calendarData}
                      windowStatus={windowStatus ?? {
                        isOpen: false,
                        session_label: null,
                        window_open: null,
                        window_close: null,
                        seconds_until_open: null,
                        seconds_until_close: null,
                      }}
                      onTakeAttendance={triggerAttendance}
                      onDateClick={handleDateClick}
                      month={displayMonth}
                      onMonthChange={handleMonthChange}
                    />
                  )}
                </AttendanceSubmitFlow>
              </CardContent>
            </Card>
          </div>

        </div>
      </div>

      {/* Hidden flow trigger for accessibility */}
      <div data-attendance-flow style={{ display: 'none' }} />
    </DashboardLayout>
  );
}
