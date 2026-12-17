import {
  Activity as ActivityGlyph,
  AlertCircle as AlertCircleGlyph,
  AlertTriangle as AlertTriangleGlyph,
  AlignCenter as AlignCenterGlyph,
  AlignLeft as AlignLeftGlyph,
  AlignRight as AlignRightGlyph,
  Archive as ArchiveGlyph,
  ArrowDown as ArrowDownGlyph,
  ArrowDownUp as ArrowDownUpGlyph,
  ArrowDownWideNarrow as ArrowDownWideNarrowGlyph,
  ArrowLeft as ArrowLeftGlyph,
  ArrowRight as ArrowRightGlyph,
  ArrowUp as ArrowUpGlyph,
  ArrowUpRight as ArrowUpRightGlyph,
  AudioLines as AudioLinesGlyph,
  Bell as BellGlyph,
  Bold as BoldGlyph,
  BookOpen as BookOpenGlyph,
  BookOpenCheck as BookOpenCheckGlyph,
  Boxes as BoxesGlyph,
  CalendarDays as CalendarDaysGlyph,
  Check as CheckGlyph,
  CheckCheck as CheckCheckGlyph,
  CheckCircle2 as CheckCircle2Glyph,
  ChevronDown as ChevronDownGlyph,
  ChevronLeft as ChevronLeftGlyph,
  ChevronRight as ChevronRightGlyph,
  ChevronUp as ChevronUpGlyph,
  Circle as CircleGlyph,
  CircleHelp as CircleHelpGlyph,
  ClipboardList as ClipboardListGlyph,
  Clock3 as Clock3Glyph,
  Code2 as Code2Glyph,
  Copy as CopyGlyph,
  Download as DownloadGlyph,
  Ellipsis as EllipsisGlyph,
  Eye as EyeGlyph,
  EyeOff as EyeOffGlyph,
  FileAudio as FileAudioGlyph,
  FileDown as FileDownGlyph,
  FileJson as FileJsonGlyph,
  FileQuestion as FileQuestionGlyph,
  FileText as FileTextGlyph,
  Filter as FilterGlyph,
  FolderOpen as FolderOpenGlyph,
  FolderTree as FolderTreeGlyph,
  Grid2X2 as Grid2X2Glyph,
  Heading2 as Heading2Glyph,
  Highlighter as HighlighterGlyph,
  History as HistoryGlyph,
  Image as ImageGlyph,
  ImagePlus as ImagePlusGlyph,
  Images as ImagesGlyph,
  Info as InfoGlyph,
  Italic as ItalicGlyph,
  KeyRound as KeyRoundGlyph,
  Layers3 as Layers3Glyph,
  LayoutDashboard as LayoutDashboardGlyph,
  LayoutGrid as LayoutGridGlyph,
  LayoutTemplate as LayoutTemplateGlyph,
  Link2 as Link2Glyph,
  List as ListGlyph,
  ListChecks as ListChecksGlyph,
  ListOrdered as ListOrderedGlyph,
  Loader2 as Loader2Glyph,
  LoaderCircle as LoaderCircleGlyph,
  Lock as LockGlyph,
  LockKeyhole as LockKeyholeGlyph,
  LogOut as LogOutGlyph,
  Mail as MailGlyph,
  Menu as MenuGlyph,
  Minus as MinusGlyph,
  MoreHorizontal as MoreHorizontalGlyph,
  Music2 as Music2Glyph,
  PanelLeftClose as PanelLeftCloseGlyph,
  PanelLeftOpen as PanelLeftOpenGlyph,
  PanelRightClose as PanelRightCloseGlyph,
  PanelRightOpen as PanelRightOpenGlyph,
  Pause as PauseGlyph,
  Pencil as PencilGlyph,
  Play as PlayGlyph,
  Plus as PlusGlyph,
  Power as PowerGlyph,
  Redo2 as Redo2Glyph,
  RefreshCw as RefreshCwGlyph,
  RemoveFormatting as RemoveFormattingGlyph,
  RotateCcw as RotateCcwGlyph,
  Save as SaveGlyph,
  Scale as ScaleGlyph,
  Search as SearchGlyph,
  Send as SendGlyph,
  Settings2 as Settings2Glyph,
  ShieldAlert as ShieldAlertGlyph,
  ShieldCheck as ShieldCheckGlyph,
  SlidersHorizontal as SlidersHorizontalGlyph,
  Sparkles as SparklesGlyph,
  Strikethrough as StrikethroughGlyph,
  Table2 as Table2Glyph,
  Tags as TagsGlyph,
  Target as TargetGlyph,
  Trash2 as Trash2Glyph,
  TriangleAlert as TriangleAlertGlyph,
  Underline as UnderlineGlyph,
  Undo2 as Undo2Glyph,
  UnlockKeyhole as UnlockKeyholeGlyph,
  Upload as UploadGlyph,
  UploadCloud as UploadCloudGlyph,
  UserRound as UserRoundGlyph,
  UserRoundX as UserRoundXGlyph,
  Users as UsersGlyph,
  UsersRound as UsersRoundGlyph,
  X as XGlyph,
  XCircle as XCircleGlyph,
  type LucideIcon,
  type LucideProps,
} from "lucide-react";
import { forwardRef } from "react";
import { cn } from "@/lib/utils";

type SharedIconProps = LucideProps & { size?: number | string };

function icon(Glyph: LucideIcon, name: string) {
  const Component = forwardRef<SVGSVGElement, SharedIconProps>(function SharedLucideIcon(
    { size = "var(--icon-size-sm)", strokeWidth, className, style, ...props },
    ref,
  ) {
    const measuredSize = typeof size === "number" ? `${size}px` : /^\d+(?:\.\d+)?$/.test(size) ? `${size}px` : size;
    return (
      <Glyph
        ref={ref}
        size={typeof size === "number" ? size : 16}
        strokeWidth={strokeWidth ?? 1.75}
        strokeLinecap={props.strokeLinecap ?? "round"}
        strokeLinejoin={props.strokeLinejoin ?? "round"}
        className={cn("lucide-icon", className)}
        style={{ width: measuredSize, height: measuredSize, strokeWidth: strokeWidth ?? "var(--icon-stroke-default)", ...style }}
        {...props}
      />
    );
  });
  Component.displayName = `Shared${name}Icon`;
  return Component;
}

export const Activity = icon(ActivityGlyph, "Activity");
export const AlertCircle = icon(AlertCircleGlyph, "AlertCircle");
export const AlertTriangle = icon(AlertTriangleGlyph, "AlertTriangle");
export const AlignCenter = icon(AlignCenterGlyph, "AlignCenter");
export const AlignLeft = icon(AlignLeftGlyph, "AlignLeft");
export const AlignRight = icon(AlignRightGlyph, "AlignRight");
export const Archive = icon(ArchiveGlyph, "Archive");
export const ArrowDown = icon(ArrowDownGlyph, "ArrowDown");
export const ArrowDownUp = icon(ArrowDownUpGlyph, "ArrowDownUp");
export const ArrowDownWideNarrow = icon(ArrowDownWideNarrowGlyph, "ArrowDownWideNarrow");
export const ArrowLeft = icon(ArrowLeftGlyph, "ArrowLeft");
export const ArrowRight = icon(ArrowRightGlyph, "ArrowRight");
export const ArrowUp = icon(ArrowUpGlyph, "ArrowUp");
export const ArrowUpRight = icon(ArrowUpRightGlyph, "ArrowUpRight");
export const AudioLines = icon(AudioLinesGlyph, "AudioLines");
export const Bell = icon(BellGlyph, "Bell");
export const Bold = icon(BoldGlyph, "Bold");
export const BookOpen = icon(BookOpenGlyph, "BookOpen");
export const BookOpenCheck = icon(BookOpenCheckGlyph, "BookOpenCheck");
export const Boxes = icon(BoxesGlyph, "Boxes");
export const CalendarDays = icon(CalendarDaysGlyph, "CalendarDays");
export const Check = icon(CheckGlyph, "Check");
export const CheckCheck = icon(CheckCheckGlyph, "CheckCheck");
export const CheckCircle2 = icon(CheckCircle2Glyph, "CheckCircle2");
export const CheckIcon = Check;
export const ChevronDown = icon(ChevronDownGlyph, "ChevronDown");
export const ChevronDownIcon = ChevronDown;
export const ChevronLeft = icon(ChevronLeftGlyph, "ChevronLeft");
export const ChevronRight = icon(ChevronRightGlyph, "ChevronRight");
export const ChevronUpIcon = icon(ChevronUpGlyph, "ChevronUp");
export const Circle = icon(CircleGlyph, "Circle");
export const CircleHelp = icon(CircleHelpGlyph, "CircleHelp");
export const ClipboardList = icon(ClipboardListGlyph, "ClipboardList");
export const Clock3 = icon(Clock3Glyph, "Clock3");
export const Code2 = icon(Code2Glyph, "Code2");
export const Copy = icon(CopyGlyph, "Copy");
export const Download = icon(DownloadGlyph, "Download");
export const Ellipsis = icon(EllipsisGlyph, "Ellipsis");
export const Eye = icon(EyeGlyph, "Eye");
export const EyeOff = icon(EyeOffGlyph, "EyeOff");
export const FileAudio = icon(FileAudioGlyph, "FileAudio");
export const FileDown = icon(FileDownGlyph, "FileDown");
export const FileJson = icon(FileJsonGlyph, "FileJson");
export const FileQuestion = icon(FileQuestionGlyph, "FileQuestion");
export const FileText = icon(FileTextGlyph, "FileText");
export const Filter = icon(FilterGlyph, "Filter");
export const FolderOpen = icon(FolderOpenGlyph, "FolderOpen");
export const FolderTree = icon(FolderTreeGlyph, "FolderTree");
export const Heading2 = icon(Heading2Glyph, "Heading2");
export const Highlighter = icon(HighlighterGlyph, "Highlighter");
export const History = icon(HistoryGlyph, "History");
export const Image = icon(ImageGlyph, "Image");
export const ImagePlus = icon(ImagePlusGlyph, "ImagePlus");
export const Images = icon(ImagesGlyph, "Images");
export const Info = icon(InfoGlyph, "Info");
export const Italic = icon(ItalicGlyph, "Italic");
export const KeyRound = icon(KeyRoundGlyph, "KeyRound");
export const Layers3 = icon(Layers3Glyph, "Layers3");
export const LayoutDashboard = icon(LayoutDashboardGlyph, "LayoutDashboard");
export const LayoutGrid = icon(LayoutGridGlyph, "LayoutGrid");
export const LayoutTemplate = icon(LayoutTemplateGlyph, "LayoutTemplate");
export const Link2 = icon(Link2Glyph, "Link2");
export const List = icon(ListGlyph, "List");
export const ListChecks = icon(ListChecksGlyph, "ListChecks");
export const ListOrdered = icon(ListOrderedGlyph, "ListOrdered");
export const Loader2 = icon(Loader2Glyph, "Loader2");
export const LoaderCircle = icon(LoaderCircleGlyph, "LoaderCircle");
export const Lock = icon(LockGlyph, "Lock");
export const LockKeyhole = icon(LockKeyholeGlyph, "LockKeyhole");
export const LogOut = icon(LogOutGlyph, "LogOut");
export const Mail = icon(MailGlyph, "Mail");
export const Menu = icon(MenuGlyph, "Menu");
export const Minus = icon(MinusGlyph, "Minus");
export const MoreHorizontal = icon(MoreHorizontalGlyph, "MoreHorizontal");
export const Music2 = icon(Music2Glyph, "Music2");
export const PanelLeftClose = icon(PanelLeftCloseGlyph, "PanelLeftClose");
export const PanelLeftOpen = icon(PanelLeftOpenGlyph, "PanelLeftOpen");
export const PanelRightClose = icon(PanelRightCloseGlyph, "PanelRightClose");
export const PanelRightOpen = icon(PanelRightOpenGlyph, "PanelRightOpen");
export const Pause = icon(PauseGlyph, "Pause");
export const Pencil = icon(PencilGlyph, "Pencil");
export const Play = icon(PlayGlyph, "Play");
export const Plus = icon(PlusGlyph, "Plus");
export const Power = icon(PowerGlyph, "Power");
export const Redo2 = icon(Redo2Glyph, "Redo2");
export const RefreshCw = icon(RefreshCwGlyph, "RefreshCw");
export const RemoveFormatting = icon(RemoveFormattingGlyph, "RemoveFormatting");
export const RotateCcw = icon(RotateCcwGlyph, "RotateCcw");
export const Save = icon(SaveGlyph, "Save");
export const Scale = icon(ScaleGlyph, "Scale");
export const Search = icon(SearchGlyph, "Search");
export const Send = icon(SendGlyph, "Send");
export const Settings2 = icon(Settings2Glyph, "Settings2");
export const ShieldAlert = icon(ShieldAlertGlyph, "ShieldAlert");
export const ShieldCheck = icon(ShieldCheckGlyph, "ShieldCheck");
export const SlidersHorizontal = icon(SlidersHorizontalGlyph, "SlidersHorizontal");
export const Sparkles = icon(SparklesGlyph, "Sparkles");
export const Strikethrough = icon(StrikethroughGlyph, "Strikethrough");
export const Table2 = icon(Table2Glyph, "Table2");
export const Tags = icon(TagsGlyph, "Tags");
export const Target = icon(TargetGlyph, "Target");
export const Trash2 = icon(Trash2Glyph, "Trash2");
export const TriangleAlert = icon(TriangleAlertGlyph, "TriangleAlert");
export const Underline = icon(UnderlineGlyph, "Underline");
export const Undo2 = icon(Undo2Glyph, "Undo2");
export const UnlockKeyhole = icon(UnlockKeyholeGlyph, "UnlockKeyhole");
export const Upload = icon(UploadGlyph, "Upload");
export const UploadCloud = icon(UploadCloudGlyph, "UploadCloud");
export const UserRound = icon(UserRoundGlyph, "UserRound");
export const UserRoundX = icon(UserRoundXGlyph, "UserRoundX");
export const Users = icon(UsersGlyph, "Users");
export const UsersRound = icon(UsersRoundGlyph, "UsersRound");
export const ViewGrid = icon(Grid2X2Glyph, "ViewGrid");
export const X = icon(XGlyph, "X");
export const XCircle = icon(XCircleGlyph, "XCircle");
export const XIcon = X;
