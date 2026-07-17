import { ReactNode } from "react";

export interface IncidentNote {
  id: string;
  author: string;
  timestamp: string;
  content: string;
  type: "comment" | "work_note" | "system";
}

export interface Attachment {
  id: string;
  filename: string;
  size: number;
  content_type: string;
  url?: string;
  data?: string; // Base64 for local previews
}

export interface IncidentData {
  id: string;
  title: string;
  description: string;
  submitter: {
    name: string;
    email: string;
  };
  created_at: string;
  updated_at: string;
  status: string;
  priority: string;
  notes: IncidentNote[];
  logs: string;
  attachments: Attachment[];
  metadata: Record<string, any>;
}

export interface IncidentAnalysis {
  summary?: string;
  entities?: Array<{
    text: string;
    type?: string;
    start?: number;
    end?: number;
  }>;
}
