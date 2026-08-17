import React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Badge } from '../ui/badge';
import { Progress } from '../ui/progress';
import { Link } from 'react-router-dom';
import { Button } from '../ui/button';
import { ChevronRight, GraduationCap } from 'lucide-react';

interface TraineeProfile {
  id: string;
  first_name: string;
  last_name: string;
  program?: {
    id: string;
    name: string;
    description: string;
    start_date: string;
    end_date: string;
    status: string;
    instructor?: string | null;
    duration_weeks?: number;
    max_trainees?: number;
  };
  [key: string]: any;
}

interface ActiveProgramsCardProps {
  traineeProfile?: TraineeProfile | null;
}

export default function ActiveProgramsCard({ traineeProfile }: ActiveProgramsCardProps) {
  if (!traineeProfile?.program) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Active Programs</CardTitle>
          <CardDescription>Currently enrolled programs</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <GraduationCap className="h-12 w-12 text-muted-foreground mb-4" />
            <p className="mb-4 text-sm text-muted-foreground">
              No active programs yet. Start by enrolling in a program.
            </p>
            <Link to="/trainee/programs">
              <Button variant="outline" size="sm">
                Browse Programs
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    );
  }

  const program = traineeProfile.program;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Active Programs</CardTitle>
        <CardDescription>Currently enrolled programs</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          <div className="space-y-2 rounded-lg border p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex-1 min-w-0">
                <h4 className="font-semibold text-sm line-clamp-1">{program.name}</h4>
                {program.instructor && (
                  <p className="text-xs text-muted-foreground">Instructor: {program.instructor}</p>
                )}
              </div>
              <Badge
                variant={program.status === 'completed' ? 'secondary' : 'default'}
                className="capitalize text-xs whitespace-nowrap"
              >
                {program.status === 'active' ? 'In Progress' : program.status}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {program.start_date} - {program.end_date}
            </p>
          </div>
          <Link to="/trainee/programs" className="block">
            <Button variant="ghost" className="w-full" size="sm">
              View All Programs
              <ChevronRight className="ml-2 h-4 w-4" />
            </Button>
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
