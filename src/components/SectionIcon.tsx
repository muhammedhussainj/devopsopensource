import {
  BookOpen,
  Box,
  Cloud,
  GitBranch,
  Layers,
  Repeat,
  Server,
  Settings,
  Shield,
  Ship,
  Terminal,
  Workflow,
} from 'lucide-react';
import type { IconKey } from '../types/devops';

interface SectionIconProps {
  iconKey: IconKey;
  className?: string;
}

export function SectionIcon({ iconKey, className = 'w-4 h-4' }: SectionIconProps) {
  switch (iconKey) {
    case 'terminal':
      return <Terminal className={className} />;
    case 'git':
      return <GitBranch className={className} />;
    case 'box':
      return <Box className={className} />;
    case 'ship':
      return <Ship className={className} />;
    case 'workflow':
      return <Workflow className={className} />;
    case 'cloud':
      return <Cloud className={className} />;
    case 'repeat':
      return <Repeat className={className} />;
    case 'layers':
      return <Layers className={className} />;
    case 'settings':
      return <Settings className={className} />;
    case 'server':
      return <Server className={className} />;
    case 'shield':
      return <Shield className={className} />;
    case 'book':
    default:
      return <BookOpen className={className} />;
  }
}
