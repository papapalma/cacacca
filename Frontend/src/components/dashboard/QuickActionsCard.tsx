import React from 'react';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Button } from '../ui/button';
import {
  LayoutDashboard,
  Calendar,
  User,
  GraduationCap,
  ClipboardList,
} from 'lucide-react';

interface QuickActionItem {
  label: string;
  href: string;
  icon: React.ReactNode;
  description?: string;
}

interface TraineeProfile {
  id: string;
  first_name: string;
  last_name: string;
  [key: string]: any;
}

const quickActions: QuickActionItem[] = [
  {
    label: 'Attendance',
    href: '/trainee/attendance',
    icon: <Calendar className="h-5 w-5" />,
    description: 'Check attendance',
  },
  {
    label: 'Profile',
    href: '/trainee/profile',
    icon: <User className="h-5 w-5" />,
    description: 'Edit profile',
  },
  {
    label: 'Programs',
    href: '/trainee/programs',
    icon: <GraduationCap className="h-5 w-5" />,
    description: 'Browse programs',
  },
  {
    label: 'Applications',
    href: '/trainee/applications',
    icon: <ClipboardList className="h-5 w-5" />,
    description: 'View applications',
  },
];

interface QuickActionsCardProps {
  traineeProfile?: TraineeProfile | null;
}

export default function QuickActionsCard({ traineeProfile }: QuickActionsCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Quick Actions</CardTitle>
        <CardDescription>Shortcuts to key pages</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:gap-2">
          {quickActions.map((action) => (
            <Link key={action.href} to={action.href}>
              <Button
                variant="ghost"
                className="h-full w-full flex-col gap-2 p-3 hover:bg-accent"
              >
                {action.icon}
                <span className="text-xs font-medium text-center line-clamp-2">
                  {action.label}
                </span>
              </Button>
            </Link>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
