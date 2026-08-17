# Visual Comparison: Attendance Page Redesign

## Layout Comparison

### BEFORE (Original Design)
```
┌─────────────────────────────────────────────────────┐
│ "Attendance"              [◄] August 2026 [►]       │
│ ─────────────────────────────────────────────────── │
│ Present: 20  Late: 5  Absent: 2  Rate: 91%        │
└─────────────────────────────────────────────────────┘

┌──────────────────────────┐  ┌──────────┐
│   CALENDAR (70%)         │  │ SIDEBAR  │
│                          │  │ (30%)    │
│  Full month grid         │  │          │
│  with all details        │  │ Today    │
│  Calendar View           │  │ Status   │
│  ─────────────────       │  │          │
│  ☀ Mon Tue Wed...       │  │ Window   │
│                          │  │ Status   │
│  [Calendar dates]        │  │          │
│                          │  │ Recent   │
│                          │  │ Records  │
│                          │  │          │
└──────────────────────────┘  └──────────┘
```

### AFTER (New Design)
```
┌─────────────────────────────────────────────────────┐
│ Good morning, Aiah                                  │
│ Punch in for each session, then browse your month  │
│ Monday, August 17, 2026                            │
└─────────────────────────────────────────────────────┘

┌──────────────┐  ┌────────────────────────────────────┐
│   SIDEBAR    │  │        CALENDAR (70-75%)           │
│   (25-30%)   │  │                                    │
├──────────────┤  ├────────────────────────────────────┤
│ ☀ MORNING    │  │  August 2026  [◄]  [►]            │
│  [+] button  │  │  ● Present • Late ● Absent        │
│  or ☀ icon   │  │                                    │
│              │  │  Sun Mon Tue Wed Thu Fri Sat      │
│ 🌙 AFTERNOON │  │   2   3   4   5   6   7   8       │
│  [+] button  │  │   ●   ●●  ●●  ●   ●●  ●          │
│  or 🌙 icon  │  │                                    │
│              │  │   9  10  11  12  13  14  15      │
│ ┌──────────┐ │  │   ●   ●●  ●●  ●   ●   ●  ●       │
│ │ Sessions │ │  │                                    │
│ │ Streak   │ │  │  16  17  18  19  20  21  22      │
│ │Attendance│ │  │  ┌───┐  ●           ●   ●   ●     │
│ │   %      │ │  │  │17 │  (today highlighted)       │
│ └──────────┘ │  │                                    │
│              │  │  23  24  25  26  27  28  29      │
│ ┌──────────┐ │  │   ●   ●●  ●●  ●   ●   ●          │
│ │Today's   │ │  │                                    │
│ │ Check-in │ │  │  30  31                           │
│ │ Check-out│ │  │                                    │
│ └──────────┘ │  │                                    │
└──────────────┘  └────────────────────────────────────┘
```

## Component Breakdown

### Session Punch Card (Morning Example)
```
┌─────────────────────────┐
│ ◐ │ MORNING             │
│   │ Punch in            │
│ + │ (or "Done")         │
│   │                     │
└─────────────────────────┘
  Teal border
  Active: [+] button visible + clickable
  Inactive: Faded circle
```

### Session Punch Card (Afternoon Example)
```
┌─────────────────────────┐
│ ◐ │ AFTERNOON           │
│    │ Punch in            │
│ +  │ (or "Not punched")  │
│    │                     │
└─────────────────────────┘
  Teal border
  Active: [+] button visible + clickable
  Inactive: Faded circle
```

### Stats Card
```
┌──────────────────┐
│ Sessions    20   │
│ Streak       4d  │
│ Attendance   91% │
│ ▰▰▰▰▰▰▰▰░░░░░   │ (progress bar)
└──────────────────┘
```

### Calendar Grid (Simplified)
```
August 2026

Sun  Mon  Tue  Wed  Thu  Fri  Sat
                            1 ●
 2    3●   4●●  5●   6●●  7●   8
      ●    ●    ●    ●    ●    
 9   10●  11●● 12●  13●  14●  15
      ●    ●    ●    ●    ●
16  17●   18   19   20   21●  22
   ┌───┐       ●    ●
23  24●  25●● 26●  27●  28●  29
     ●    ●    ●    ●    ●
30  31

● Green = Present
● Yellow = Late
● Red = Absent
┌───┐ = Today (border highlight)
```

## User Flow

### Punch-In Flow
1. User sees greeting + current date
2. Scans left sidebar for session card with [+] button
3. Clicks [+] to trigger punch-in modal
4. Modal captures attendance
5. Card updates to show "Done"
6. Stats update in real-time

### Calendar Browse
1. User scans calendar for pattern
2. Clicks arrows to navigate months
3. Clicks specific dates for details
4. Legend shows color meanings at top

## Color Palette (Original Design)

| Element        | Color       | Use Case                    |
|---|---|---|
| Session Border | Teal        | Both morning & afternoon    |
| Punch Button   | Teal        | Interactive session action  |
| Present Status | Teal        | Successful attendance       |
| Late Status    | Amber       | Tardy attendance            |
| Absent Status  | Neutral     | Missed session              |
| Text (Active)  | Foreground  | Interactive elements        |
| Text (Inactive)| Muted       | Disabled/unavailable states |

## Responsive Breakpoints

### Desktop (1024px+)
- Sidebar: Fixed left column (25-30%)
- Calendar: Right column (70-75%)
- Both visible simultaneously

### Tablet (768px - 1023px)
- Sidebar: Full width (stacked)
- Calendar: Full width (stacked below sidebar)
- Collapsible sections

### Mobile (320px - 767px)
- Sidebar: Stacked, touch-optimized buttons
- Calendar: Full width, scaled for small screens
- Simplified layout with focus on punch-in
- Expandable/collapsible sections

## Interaction States

### Session Button States
```
INACTIVE (Window Closed)
┌──────────┐
│   ☀ │ ☀  │ 40% opacity
└──────────┘

ACTIVE (Window Open)
┌──────────┐
│ [+] │ + │ Full opacity, clickable
└──────────┘ Hover: highlight + bg

COMPLETED (After Punch)
☑ MORNING
  Done
```

### Stats Card States
```
LOADING: Skeleton bars

LOADED:
Sessions    20 ← live count
Streak       4d ← calculated
Attendance  91% ← with bar
            ▰▰▰▰▰▰▰░░░
```

## Data Flow

```
Mount
├─ Fetch calendar data
└─ Fetch window status
   ├─ Detect session (morning/afternoon)
   └─ Start countdown

Every 30s
└─ Poll window status
   ├─ If state changed → Refetch calendar
   └─ Update countdown seed

Every 1s
├─ Tick countdown
└─ When hits 0 → Refetch window

After Punch
├─ Close modal
├─ Refetch calendar
└─ Refetch window status
```

## Accessibility Features

✓ Semantic HTML headings
✓ Clear button states (enabled/disabled)
✓ Sufficient color contrast
✓ Focus indicators for keyboard navigation
✓ Screen reader friendly labels
✓ Responsive touch targets (48px minimum)
✓ Progressive enhancement (works without JS)

## Performance Optimizations

- Calendar only refetches on month change
- Window status polled every 30s (not too aggressive)
- Countdown uses efficient single interval
- Stats computed once on data change
- Memoized callbacks for handlers
