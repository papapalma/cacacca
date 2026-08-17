import React, { useState, useRef } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Badge } from '../ui/badge';
import { Calendar, Clock, User, Users } from 'lucide-react';
import { EnrollmentButton, EnrollmentStatus, getEnrollmentButtonState } from './EnrollmentButton';
import { useMediaQuery } from '../../hooks/useMediaQuery';

interface Program {
  id: string;
  name: string;
  description?: string;
  start_date: string;
  end_date: string;
  status: string;
  instructor?: string | null;
  duration_weeks?: number;
  max_trainees?: number;
  thumbnail_path?: string;
  image_path?: string;
  icon?: React.ReactNode;
}

interface ProgramCardProps {
  program: Program;
  photoUrl?: string;
  isEnrolled?: boolean;
  enrollmentStatus?: 'accepting' | 'in-progress' | 'completed';
  enrollmentDate?: Date;
  graduatedDate?: Date;
  onEnroll?: () => void;
  isEnrolling?: boolean;
}

export function ProgramCard({
  program,
  photoUrl,
  isEnrolled = false,
  enrollmentStatus = 'accepting',
  enrollmentDate,
  graduatedDate,
  onEnroll,
  isEnrolling = false,
}: ProgramCardProps) {
  const [showButton, setShowButton] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  // Use media query hook to detect desktop viewport (1024px+)
  const isDesktop = useMediaQuery('(min-width: 1024px)');

  const handleMouseEnter = () => {
    if (isDesktop) {
      setShowButton(true);
    }
  };

  const handleMouseLeave = () => {
    if (isDesktop) {
      setShowButton(false);
    }
  };

  const handleTouchStart = () => {
    if (!isDesktop) {
      setShowButton(true);
    }
  };

  const handleTouchEnd = () => {
    if (!isDesktop) {
      setShowButton(false);
    }
  };

  const handleCardFocus = () => {
    setShowButton(true);
  };

  const handleCardBlur = () => {
    setShowButton(false);
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  const buttonState = getEnrollmentButtonState(
    isEnrolled,
    enrollmentStatus,
    enrollmentDate,
    graduatedDate
  );

  return (
    <Card
      ref={cardRef}
      className="group hover:shadow-lg transition-all overflow-hidden flex flex-col relative"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onFocus={handleCardFocus}
      onBlur={handleCardBlur}
      tabIndex={0}
    >
      {/* Program Image */}
      {photoUrl && (
        <div className="w-full h-48 rounded-t-lg overflow-hidden border-b border-gray-200 dark:border-gray-700 bg-gray-100 dark:bg-gray-800">
          <img
            src={photoUrl}
            alt={program.name}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
        </div>
      )}

      {/* Program Header */}
      <CardHeader>
        <div className="flex items-start justify-between gap-2">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 group-hover:bg-primary/20 transition-colors">
            {program.icon}
          </div>
          <Badge variant={program.status === 'active' ? 'default' : 'secondary'}>
            {program.status}
          </Badge>
        </div>
        <CardTitle className="mt-2 text-base leading-snug">{program.name}</CardTitle>
        {program.description && (
          <CardDescription className="line-clamp-2">{program.description}</CardDescription>
        )}
      </CardHeader>

      {/* Program Content */}
      <CardContent className="flex flex-col flex-1 gap-3">
        <div className="space-y-1.5 text-sm text-muted-foreground">
          <div className="flex items-center gap-2">
            <Calendar className="size-3.5 shrink-0" />
            <span>
              {formatDate(program.start_date)} – {formatDate(program.end_date)}
            </span>
          </div>
          {program.duration_weeks && (
            <div className="flex items-center gap-2">
              <Clock className="size-3.5 shrink-0" />
              <span>{program.duration_weeks} week{program.duration_weeks !== 1 ? 's' : ''}</span>
            </div>
          )}
          {program.instructor && (
            <div className="flex items-center gap-2">
              <User className="size-3.5 shrink-0" />
              <span>{program.instructor}</span>
            </div>
          )}
          {program.max_trainees && (
            <div className="flex items-center gap-2">
              <Users className="size-3.5 shrink-0" />
              <span>Max {program.max_trainees} trainees</span>
            </div>
          )}
        </div>

        {/* Enrollment Button - Always at bottom */}
        <div className="mt-auto pt-2">
          <EnrollmentButton
            state={buttonState}
            onClick={onEnroll}
            isLoading={isEnrolling}
            hidden={!showButton}
            className="w-full"
          />
        </div>
      </CardContent>
    </Card>
  );
}
