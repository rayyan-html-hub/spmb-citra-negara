import {
  ConciergeBell,
  Eye,
  FileCode2,
  Folder,
  Globe,
  GraduationCap,
  Store,
  type LucideIcon,
} from "lucide-react";

const icons: Record<string, LucideIcon> = {
  "file-code": FileCode2,
  globe: Globe,
  eye: Eye,
  folder: Folder,
  "concierge-bell": ConciergeBell,
  store: Store,
};

export function MajorIcon({
  icon,
  className,
  size = 24,
}: {
  icon: string;
  className?: string;
  size?: number;
}) {
  const Icon = icons[icon] ?? GraduationCap;
  return <Icon aria-hidden="true" className={className} size={size} />;
}
