import { useCallback, useState } from "react";
import { useToast } from "@chakra-ui/react";
import { callAIApi } from "../../KBEditor/utils/api";
import { IncidentData, IncidentAnalysis } from "../types";

export const useIncidentOperations = () => {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<IncidentAnalysis>({});
  const toast = useToast();

  const parseLocalIncidentText = useCallback((text: string): IncidentData => {
    const lines = text.split("\n");
    let title = "Untitled Incident";
    let id = `INC${Date.now()}`;

    for (const line of lines) {
      if (line.match(/incident|ticket|case/i) && line.match(/number|id|#/i)) {
        const match = line.match(/[A-Z0-9_-]{6,}/);
        if (match) id = match[0];
      }
      if (line.match(/title|subject|summary/i)) {
        const titleMatch = line.match(/title|subject|summary[:\s]+(.*)/i);
        if (titleMatch && titleMatch[1]) title = titleMatch[1].trim();
      }
    }

    const descriptionLines: string[] = [];
    const logLines: string[] = [];
    let inLogs = false;
    for (const line of lines) {
      if (!inLogs && line.match(/\b(log|trace|error|stack|output)\b/i)) {
        inLogs = true;
      }
      if (inLogs) logLines.push(line);
      else descriptionLines.push(line);
    }

    return {
      id,
      title,
      description: descriptionLines.join("\n").trim(),
      submitter: { name: "Unknown", email: "" },
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      status: "unknown",
      priority: "unknown",
      notes: [],
      logs: logLines.join("\n").trim(),
      attachments: [],
      metadata: {},
    };
  }, []);

  const analyzeIncident = useCallback(
    async (incident: IncidentData) => {
      setIsLoading(true);
      setError(null);
      try {
        // Use analyzeLog API as a summary proxy for now
        const payload = {
          log_text: [incident.title, incident.description, incident.logs]
            .filter(Boolean)
            .join("\n\n"),
          prompt:
            "Summarize and extract key entities (errors, hosts, versions).",
        };
        const resp = await callAIApi("analyzeLog", payload, 60000);
        const summary: string = resp?.analysis || "";
        setAnalysis({ summary });
        toast({
          title: "Incident analyzed",
          status: "success",
          duration: 2000,
        });
        setIsLoading(false);
        return { summary } as IncidentAnalysis;
      } catch (e: any) {
        setIsLoading(false);
        setError(e?.message || "Failed to analyze incident");
        toast({ title: "Analysis failed", status: "error", duration: 3000 });
        return null;
      }
    },
    [toast],
  );

  return {
    isLoading,
    error,
    setError,
    analysis,
    parseLocalIncidentText,
    analyzeIncident,
  };
};
