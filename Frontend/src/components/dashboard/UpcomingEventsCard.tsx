import React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Badge } from '../ui/badge';
import { Calendar, Clock, MapPin, CalendarX } from 'lucide-react';

interface ProgramSession {
  id: string;
  program_id: string;
  session_number: number;
  date: string;
  session_date?: string;
  start_time: string;
  end_time: string;
  topic?: string;
  title?: string;
  description?: string;
  location?: string;
  session_type?: string;
  is_excluded_date?: boolean;
}

interface ExcludedDate {
  id: string;
  date: string;
  reason: string;
  description?: string;
}

interface UpcomingEventsCardProps {
  upcomingSessions?: ProgramSession[];
  excludedDates?: ExcludedDate[];
}

export default function UpcomingEventsCard({
  upcomingSessions = [],
  excludedDates = [],
}: UpcomingEventsCardProps) {
  const sessionTypeConfig: Record<string, { label: string; color: string }> = {
    lecture: { label: 'Lecture', color: 'bg-blue-50 text-blue-700 border-blue-200' },
    lab: { label: 'Lab', color: 'bg-purple-50 text-purple-700 border-purple-200' },
    workshop: { label: 'Workshop', color: 'bg-green-50 text-green-700 border-green-200' },
    exam: { label: 'Exam', color: 'bg-red-50 text-red-700 border-red-200' },
    seminar: { label: 'Seminar', color: 'bg-orange-50 text-orange-700 border-orange-200' },
    field_trip: { label: 'Field Trip', color: 'bg-teal-50 text-teal-700 border-teal-200' },
  };

  const formatTime = (timeString: string) => {
    const [hours, minutes] = timeString.split(':');
    const hour = parseInt(hours);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const hour12 = hour % 12 || 12;
    return `${hour12}:${minutes} ${ampm}`;
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
  };

  const allEvents = [
    ...upcomingSessions.map(session => ({
      id: session.id,
      title: session.title || session.topic || 'Session',
      type: session.session_type || 'session',
      date: session.session_date || session.date,
      startTime: session.start_time,
      endTime: session.end_time,
      location: session.location,
      isExcluded: session.is_excluded_date,
    })),
    ...excludedDates.map(excluded => ({
      id: excluded.id,
      title: excluded.reason,
      type: 'excluded',
      date: excluded.date,
      description: excluded.description,
    })),
  ].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()).slice(0, 5);

  if (allEvents.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Upcoming Events</CardTitle>
          <CardDescription>Next scheduled sessions or deadlines</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <Calendar className="h-12 w-12 text-muted-foreground mb-4" />
            <p className="text-sm text-muted-foreground">No upcoming events scheduled.</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Upcoming Events</CardTitle>
        <CardDescription>Next scheduled sessions or events</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {allEvents.map((event) => {
            const config = sessionTypeConfig[event.type] || { label: event.type, color: 'bg-gray-50 text-gray-700 border-gray-200' };
            const isExcluded = event.type === 'excluded';

            return (
              <div key={event.id} className={`flex items-start gap-3 rounded-lg border p-3 ${isExcluded ? 'bg-orange-50 border-orange-200' : ''}`}>
                <Badge variant="outline" className={`text-xs font-medium whitespace-nowrap ${config.color}`}>
                  {isExcluded ? (
                    <><CalendarX className="w-3 h-3 mr-1" /> No Session</>
                  ) : (
                    config.label
                  )}
                </Badge>
                <div className="flex-1 min-w-0">
                  <h4 className="font-semibold text-sm line-clamp-1">{event.title}</h4>
                  <div className="mt-2 flex flex-col gap-1 text-xs text-muted-foreground">
                    <div className="flex items-center gap-1">
                      <Calendar className="h-3 w-3 shrink-0" />
                      <span>{formatDate(event.date)}</span>
                    </div>
                    {!isExcluded && event.startTime && (
                      <div className="flex items-center gap-1">
                        <Clock className="h-3 w-3 shrink-0" />
                        <span>{formatTime(event.startTime)} - {formatTime(event.endTime)}</span>
                      </div>
                    )}
                    {event.location && (
                      <div className="flex items-center gap-1">
                        <MapPin className="h-3 w-3 shrink-0" />
                        <span>{event.location}</span>
                      </div>
                    )}
                    {event.description && (
                      <div className="text-xs text-muted-foreground mt-1">{event.description}</div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
