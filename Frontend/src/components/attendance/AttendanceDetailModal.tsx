/**
 * AttendanceDetailModal
 *
 * Admin modal showing full attendance data for a single trainee + date.
 * - Morning + afternoon selfies via getFileUrl
 * - GPS mini-map (Google Maps iframe)
 * - Device info, metadata
 * - Admin override section: status dropdown + notes + save
 */
import { useState } from 'react';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from '../ui/dialog';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Textarea } from '../ui/textarea';
import { Separator } from '../ui/separator';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '../ui/select';
import { MapPin, Camera, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { getFileUrl } from '../../services/api';
import attendanceService from '../../services/attendanceService';
import type { AttendanceRecord } from '../../services/attendanceService';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface TraineeSummary {
  id: string;
  first_name: string;
  last_name: string;
  middle_name?: string;
  photo_path?: string;
}

export interface AttendanceDetailModalProps {
  record: AttendanceRecord | null;
  trainee: TraineeSummary | null;
  programName?: string;
  isOpen: boolean;
  onClose: () => void;
  onStatusUpdated: () => void;
  canOverride?: boolean;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const STATUS_BADGE: Record<string, string> = {
  present: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300',
  late:    'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300',
  absent:  'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300',
  excused: 'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300',
  pending: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300',
};

function formatTime(iso?: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function SelfieImg({ path, label }: { path?: string | null; label: string }) {
  if (!path) {
    return (
      <div className="flex flex-col items-center justify-center gap-1 rounded-lg border border-dashed bg-muted/30 aspect-square p-4">
        <Camera className="size-6 text-muted-foreground/50" />
        <span className="text-xs text-muted-foreground">{label}: Not submitted</span>
      </div>
    );
  }
  const url = getFileUrl(path);
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <a href={url} target="_blank" rel="noopener noreferrer">
        <img
          src={url}
          alt={`${label} selfie`}
          className="w-full aspect-square object-cover rounded-lg border hover:opacity-90 transition-opacity"
        />
      </a>
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="text-xs text-primary underline underline-offset-2 block"
      >
        View full size
      </a>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function AttendanceDetailModal({
  record,
  trainee,
  programName,
  isOpen,
  onClose,
  onStatusUpdated,
  canOverride = false,
}: AttendanceDetailModalProps) {
  const [overrideStatus, setOverrideStatus] = useState<string>('');
  const [overrideNote,   setOverrideNote]   = useState('');
  const [saving,         setSaving]         = useState(false);

  const hasGps = record?.gps_lat != null && record?.gps_lng != null;
  const effectiveTrainee = trainee || (record?.trainee as any);

  async function handleSaveOverride() {
    if (!record || !overrideStatus) return;
    setSaving(true);
    try {
      await attendanceService.markAttendance({
        session_id: record.session_id,
        trainee_id: record.trainee_id,
        status:     overrideStatus as 'present' | 'absent' | 'late' | 'excused',
        notes:      overrideNote || undefined,
      });
      toast.success('Status updated');
      onStatusUpdated();
      setOverrideStatus('');
      setOverrideNote('');
      onClose();
    } catch (err: any) {
      toast.error(err?.message ?? 'Failed to update status');
    } finally {
      setSaving(false);
    }
  }

  if (!isOpen) return null;

  const traineeName = effectiveTrainee
    ? `${effectiveTrainee.first_name} ${effectiveTrainee.last_name}`
    : 'Unknown Trainee';

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        {/* ── Header with Photo ── */}
        <div className="flex gap-4 items-start pb-4 border-b">
          <div className="flex-shrink-0">
            {effectiveTrainee?.photo_path ? (
              <img 
                src={getFileUrl(effectiveTrainee.photo_path)} 
                alt={traineeName}
                className="size-20 rounded-lg object-cover"
              />
            ) : (
              <div className="size-20 rounded-lg bg-primary/10 flex items-center justify-center">
                <span className="text-3xl font-bold text-primary">
                  {effectiveTrainee?.first_name?.[0]}{effectiveTrainee?.last_name?.[0]}
                </span>
              </div>
            )}
          </div>
          <div className="flex-1">
            <DialogTitle className="text-xl">{traineeName}</DialogTitle>
            {programName && (
              <Badge variant="outline" className="mt-2 mr-2">{programName}</Badge>
            )}
            {record?.status && (
              <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium mt-2 ${STATUS_BADGE[record.status] ?? ''}`}>
                {record.status.charAt(0).toUpperCase() + record.status.slice(1)}
              </span>
            )}
            {!record && (
              <p className="text-sm text-red-600 mt-2 font-medium">No attendance record today</p>
            )}
          </div>
        </div>

        {!record ? (
          <div className="py-8 text-center text-muted-foreground">
            <p className="text-sm mb-2">This trainee has not submitted any attendance record for today.</p>
            <p className="text-xs text-muted-foreground">You can manually mark their attendance using the override section below.</p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* ── Selfies Section ── */}
            <div>
              <h3 className="text-sm font-semibold mb-3">Selfies</h3>
              <div className="grid grid-cols-2 gap-4">
                <SelfieImg path={record.selfie_morning_path}   label="🌅 Morning Check-In" />
                <SelfieImg path={record.selfie_afternoon_path} label="🌆 Afternoon Check-Out" />
              </div>
            </div>

            <Separator />

            {/* ── Attendance Times ── */}
            <div>
              <h3 className="text-sm font-semibold mb-3">Check Times</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-lg border p-3 bg-amber-50/50 dark:bg-amber-950/10">
                  <p className="text-xs text-muted-foreground mb-1">🌅 Morning Check-In</p>
                  <p className="text-lg font-semibold">{formatTime(record.morning_time_in ?? record.check_in_time)}</p>
                </div>
                <div className="rounded-lg border p-3 bg-indigo-50/50 dark:bg-indigo-950/10">
                  <p className="text-xs text-muted-foreground mb-1">🌆 Afternoon Check-Out</p>
                  <p className="text-lg font-semibold">{formatTime(record.afternoon_time_out ?? record.check_out_time)}</p>
                </div>
              </div>
            </div>

            <Separator />

            {/* ── Metadata Grid ── */}
            <div>
              <h3 className="text-sm font-semibold mb-3">Attendance Details</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="rounded-lg border p-3 bg-muted/30">
                  <p className="text-xs text-muted-foreground mb-1">Status</p>
                  <p className="text-sm font-medium capitalize">{record.status}</p>
                </div>
                {record.late_duration_minutes && record.late_duration_minutes > 0 && (
                  <div className="rounded-lg border p-3 bg-orange-50/50 dark:bg-orange-950/10">
                    <p className="text-xs text-muted-foreground mb-1">Late Duration</p>
                    <p className="text-sm font-medium text-orange-600">{record.late_duration_minutes} minutes</p>
                  </div>
                )}
                <div className="rounded-lg border p-3 bg-muted/30">
                  <p className="text-xs text-muted-foreground mb-1">Attempt #</p>
                  <p className="text-sm font-medium">{record.attempt_number ?? 1}</p>
                </div>
                <div className="rounded-lg border p-3 bg-muted/30">
                  <p className="text-xs text-muted-foreground mb-1">Submission Method</p>
                  <p className="text-sm font-medium capitalize">{record.submission_method?.replace('_', ' ') ?? '—'}</p>
                </div>
                <div className="rounded-lg border p-3 bg-muted/30">
                  <p className="text-xs text-muted-foreground mb-1">Selfie - Morning</p>
                  <p className="text-sm font-medium">{record.selfie_morning_path ? '✓ Submitted' : '✗ Missing'}</p>
                </div>
                <div className="rounded-lg border p-3 bg-muted/30">
                  <p className="text-xs text-muted-foreground mb-1">Selfie - Afternoon</p>
                  <p className="text-sm font-medium">{record.selfie_afternoon_path ? '✓ Submitted' : '✗ Missing'}</p>
                </div>
              </div>
            </div>

            {/* ── GPS Location ── */}
            {hasGps && (
              <>
                <Separator />
                <div>
                  <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                    <MapPin className="size-4" /> GPS Location
                  </h3>
                  <iframe
                    title="Attendance location"
                    src={`https://maps.google.com/maps?q=${record.gps_lat},${record.gps_lng}&z=16&output=embed`}
                    className="w-full h-48 rounded-lg border"
                    loading="lazy"
                  />
                  <div className="mt-3 space-y-1 text-sm">
                    <p className="text-muted-foreground">
                      <strong>Coordinates:</strong> {record.gps_lat?.toFixed(5)}, {record.gps_lng?.toFixed(5)}
                    </p>
                    {record.gps_accuracy != null && (
                      <p className="text-muted-foreground">
                        <strong>Accuracy:</strong> ±{record.gps_accuracy.toFixed(0)} meters
                      </p>
                    )}
                    {record.gps_address && (
                      <p className="text-muted-foreground">
                        <strong>Address:</strong> {record.gps_address}
                      </p>
                    )}
                  </div>
                </div>
              </>
            )}

            {/* ── Device Info ── */}
            {record.device_info && (
              <>
                <Separator />
                <div>
                  <h3 className="text-sm font-semibold mb-3">Device Information</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-2 gap-3">
                    {[
                      ['Timezone', record.device_info.timezone],
                      ['Network Type', record.device_info.networkType],
                      ['IP Address', record.device_info.ip],
                      ['Battery Level', record.device_info.batteryLevel != null ? `${record.device_info.batteryLevel}%` : null],
                    ].filter(([, v]) => v).map(([label, value]) => (
                      <div key={label as string} className="rounded-lg border p-3 bg-muted/30">
                        <p className="text-xs text-muted-foreground mb-1">{label}</p>
                        <p className="text-sm font-medium truncate">{value as string}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* ── Admin Override ── */}
            {canOverride && (
              <>
                <Separator />
                <div>
                  <h3 className="text-sm font-semibold mb-3">Override Attendance Status</h3>
                  <div className="space-y-3 bg-blue-50 dark:bg-blue-950/20 rounded-lg p-4 border border-blue-200 dark:border-blue-900/50">
                    <div className="flex gap-2 flex-wrap">
                      <Select value={overrideStatus} onValueChange={setOverrideStatus}>
                        <SelectTrigger className="w-40" aria-label="Override status">
                          <SelectValue placeholder="Select new status" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="present">Present</SelectItem>
                          <SelectItem value="late">Late</SelectItem>
                          <SelectItem value="absent">Absent</SelectItem>
                          <SelectItem value="excused">Excused</SelectItem>
                        </SelectContent>
                      </Select>
                      <Button
                        disabled={!overrideStatus || saving}
                        onClick={handleSaveOverride}
                        className="gap-1"
                      >
                        {saving && <Loader2 className="size-4 animate-spin" />}
                        {saving ? 'Saving...' : 'Apply Override'}
                      </Button>
                    </div>
                    <Textarea
                      placeholder="Reason for override (optional)"
                      value={overrideNote}
                      onChange={(e) => setOverrideNote(e.target.value)}
                      className="h-20 text-sm"
                      aria-label="Override reason"
                    />
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
