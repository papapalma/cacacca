import React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Badge } from '../ui/badge';
import { Progress } from '../ui/progress';
import { TrendingUp, CheckCircle2, AlertCircle, XCircle } from 'lucide-react';

interface AttendanceStats {
  total_sessions: number;
  present_count: number;
  late_count: number;
  absent_count: number;
  attendance_rate: number;
}

interface ProgramSession {
  id: string;
  [key: string]: any;
}

interface ProgressSummaryCardProps {
  attendanceStats?: AttendanceStats | null;
  upcomingSessions?: ProgramSession[];
}

export default function ProgressSummaryCard({
  attendanceStats,
  upcomingSessions = [],
}: ProgressSummaryCardProps) {
  const present = attendanceStats?.present_count || 0;
  const late = attendanceStats?.late_count || 0;
  const absent = attendanceStats?.absent_count || 0;
  const total = attendanceStats?.total_sessions || 0;
  const attendanceRate = attendanceStats?.attendance_rate || 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Progress Summary</CardTitle>
        <CardDescription>Overall training metrics and attendance</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-6">
          {/* Attendance Rate */}
          <div className="rounded-lg border p-4 bg-accent/50">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium">Attendance Rate</span>
              <span className="text-2xl font-bold text-green-600">{attendanceRate}%</span>
            </div>
            <Progress value={attendanceRate} className="h-2" />
          </div>

          {/* Attendance Metrics Grid */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border p-3">
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs text-muted-foreground">Present</p>
                <CheckCircle2 className="h-4 w-4 text-green-500" />
              </div>
              <p className="text-2xl font-bold text-green-600">{present}</p>
              <p className="text-xs text-muted-foreground mt-1">of {total}</p>
            </div>

            <div className="rounded-lg border p-3">
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs text-muted-foreground">Late</p>
                <AlertCircle className="h-4 w-4 text-yellow-500" />
              </div>
              <p className="text-2xl font-bold text-yellow-600">{late}</p>
              <p className="text-xs text-muted-foreground mt-1">times</p>
            </div>

            <div className="rounded-lg border p-3">
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs text-muted-foreground">Absent</p>
                <XCircle className="h-4 w-4 text-red-500" />
              </div>
              <p className="text-2xl font-bold text-red-600">{absent}</p>
              <p className="text-xs text-muted-foreground mt-1">times</p>
            </div>

            <div className="rounded-lg border p-3">
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs text-muted-foreground">Upcoming</p>
                <TrendingUp className="h-4 w-4 text-blue-500" />
              </div>
              <p className="text-2xl font-bold text-blue-600">{upcomingSessions.length}</p>
              <p className="text-xs text-muted-foreground mt-1">sessions</p>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
