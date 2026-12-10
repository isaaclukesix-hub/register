import {
  Award,
  BookOpen,
  Compass,
  FileText,
  LayoutDashboard,
  LayoutTemplate,
  ScrollText,
  Settings,
  Sparkles,
  Users,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  shortcut?: string;
}

export const APP_NAV: NavItem[] = [
  { href: "/app", label: "Overview", icon: LayoutDashboard, shortcut: "G O" },
  { href: "/app/scholarships", label: "Scholarships", icon: Compass, shortcut: "G C" },
  { href: "/app/transcripts", label: "Transcripts", icon: ScrollText, shortcut: "G T" },
  { href: "/app/resumes", label: "Résumés", icon: FileText, shortcut: "G R" },
  { href: "/app/records", label: "Academic Records", icon: BookOpen, shortcut: "G G" },
  { href: "/app/activities", label: "Activities", icon: Users, shortcut: "G A" },
  { href: "/app/achievements", label: "Achievements", icon: Award, shortcut: "G H" },
  { href: "/app/assistant", label: "AI Assistant", icon: Sparkles, shortcut: "G I" },
  { href: "/app/templates", label: "Templates", icon: LayoutTemplate },
  { href: "/app/settings", label: "Settings", icon: Settings, shortcut: "G S" },
];
