import {
  Award,
  Box,
  Code,
  Database,
  FileText,
  Film,
  HardDrive,
  LayoutGrid,
  Link as LinkIcon,
  Monitor,
  PenTool,
  type LucideIcon,
} from "lucide-react";
import type { VaultCategoryId } from "../types";

export const CATEGORY_ICONS: Record<VaultCategoryId, LucideIcon> = {
  documents: FileText,
  certificates: Award,
  spreadsheets: LayoutGrid,
  presentations: Monitor,
  code: Code,
  design: PenTool,
  database: Database,
  media: Film,
  links: LinkIcon,
  autocad: Box,
  storage: HardDrive,
};
