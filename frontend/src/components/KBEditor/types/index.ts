import { Editor } from "@tiptap/react";
import type { JobKind } from "../hooks/useResearchJobs"; // type-only: no runtime cycle

export type AgentContentFormat = "html" | "markdown" | "text" | "json";

export interface AgentContent {
  content: string;
  format: AgentContentFormat;
  metadata?: Record<string, unknown> | null;
}

export interface KBEditorProps {
  isAmbient?: boolean;
  showHelp?: boolean;
  onHelpClose?: () => void;
  onSetSnippetsOpen?: (open: boolean) => void;
  onSetShortcutsOpen?: (open: boolean) => void;
  onSetSettingsOpen?: (open: boolean) => void;
}

export interface Source {
  title: string;
  url: string;
  snippet?: string;
}

export interface ImprovementVersion {
  version_id: string;
  description: string;
  improved_text: AgentContent;
}

export interface DualImproveResponse {
  original_text: string;
  versions: ImprovementVersion[];
}

export interface SearchQueryStatus {
  query: string;
  status: "pending" | "in_progress" | "completed" | "failed" | "synthesizing";
  index: number;
  total: number;
  characters?: number; // Number of characters in the result
  visibleSince?: number; // When this status became visible to the user
}

export interface QueryUpdateInfo extends SearchQueryStatus {
  // Additional fields might be added by backend
  [key: string]: any;
}

export interface ResearchJob {
  job_id: string;
  status:
    | "queued"
    | "connected"
    | "connecting"
    | "disconnected"
    | "initiating"
    | "pending_initiation"
    | "planning"
    | "searching"
    | "synthesizing"
    | "completed"
    | "failed"
    | "error"
    | "cancelled"
    | "interrupted";
  progress: string;
  created_at?: number;
  updated_at?: number;
  query?: string;
  result?: {
    research_summary?: AgentContent;
    analysis_summary?: AgentContent;
    possible_causes?: Array<string | AgentContent>;
    solution_steps?: AgentContent;
    sources: Array<{ title: string; url: string }>;
    [key: string]: any; // For other fields that might be in the response
  };
  error?: string;
  search_queries?: SearchQueryStatus[]; // Track individual search queries

  // Fields added for query update tracking
  all_search_queries?: SearchQueryStatus[]; // Initial list of search queries
  query_update?: QueryUpdateInfo; // Single query update (for backward compatibility)
  query_updates?: QueryUpdateInfo[]; // List of all query updates
  completionNotified?: boolean; // Flag to ensure completion actions run only once
  jobType?: string; // Added to explicitly store the job type
}

// API call interfaces
export interface ImproveRequest {
  selected_text: string;
  prompt: string;
}

export interface ResearchRequest {
  query: string;
  context_text: string;
  research_type: "standard" | "deep";
}

export interface AsyncResearchResponse {
  job_id: string;
  status: ResearchJob["status"];
}

export interface DocumentReviewRequest {
  full_content: string;
}

export interface AnalyzeLogRequest {
  log_text: string;
  prompt: string;
}

export interface AgentActionRequest {
  action: string;
  selected_text: string;
  prompt?: string;
  full_content?: string;
  [key: string]: any; // For additional options
}

// Component props types
export interface AIInputPanelProps {
  userPrompt: string;
  setUserPrompt: (prompt: string) => void;
  isLoading: boolean;
  error: string | null;
  setError: (error: string | null) => void;
  showAiPanel: boolean;
  setShowAiPanel: (show: boolean) => void;
  editorRef: React.RefObject<Editor | null>;
  isAmbient?: boolean;
  onResearch: () => void;
  onFullDocumentReview: () => void;
  onAnalyzeLogs: () => void;
  submitting: ReadonlySet<JobKind>; // Job kinds with a launch in flight (WP-4.1)
  // Incident mode controls
  isIncidentMode: boolean;
  toggleIncidentMode: () => void;
}

export interface ResearchJobItemProps {
  job: ResearchJob;
  onViewResults: (job: ResearchJob) => void;
  onJobsPanelClose: () => void;
  /** Cancel this job while it is still running (WP-4.2). */
  onCancel?: () => void;
  /** Remove this terminal job from the panel (WP-4.2). */
  onDismiss?: () => void;
}

export interface ResultsModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Whether the modal content is still loading */
  isLoading?: boolean;
  modalTitle: string;
  modalContent: AgentContent | null;
  modalSources: Source[];
  improvementVersions?: ImprovementVersion[];
  selectedVersionId?: string;
  onVersionSelect?: (versionId: string) => void;
  originalText?: string;
  reviewedContent: AgentContent | null;
  editorRef: React.RefObject<Editor | null>;
  includeSourcesInInsertion: boolean;
  setIncludeSourcesInInsertion: (include: boolean) => void;
  onModalEditor: Editor | null;
  onRegenerate?: () => void | Promise<void>;
  onRegenerateWithQuery?: (query: string) => void | Promise<void>;
  initialQuery?: string;
}

export interface SourceCardProps {
  source: Source;
  cardHoverBg: string;
  flexBg: string;
  validIconColor: string;
  invalidIconColor: string;
  subtleTextColor: string;
}
// Floating toolbar action handlers
export interface ToolbarActionHandlers {
  onCite: (text: string) => void;
  onResearch: (text: string) => void;
  onDeepResearch: (text: string) => void;
  onAgentAction: (action: string, text: string, options?: any) => void;
  onParaphrase: (text: string, style: string) => void;
  onFactCheck: (text: string) => void;
  onSummarize: (text: string) => void;
  onImprove: (text: string, prompt: string) => void;
  onExpandContent: (text: string) => void;
  onSimplifyLanguage: (text: string) => void;
  onGenerateTags: (text: string) => void;
  onSuggestRelatedLinks: (text: string) => void;
  onTranslate: (text: string) => void;
  onAddComment: (text: string) => void;
  onGenerateFAQs: (text: string) => void;
  onGenerateSection: (text: string) => void;
  setUserPrompt: (prompt: string) => void;
}
