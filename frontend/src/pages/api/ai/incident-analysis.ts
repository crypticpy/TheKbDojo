import type { NextApiRequest, NextApiResponse } from "next";
import axios from "axios";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const { incident_data, selected_text, analysis_type, template_type } =
      req.body || {};

    if (!incident_data || !analysis_type) {
      return res.status(400).json({
        error:
          "Missing required parameters: incident_data and analysis_type are required",
      });
    }

    const response = await axios.post(
      "http://127.0.0.1:8000/api/ai/incident-analysis",
      {
        incident_data,
        selected_text,
        analysis_type,
        template_type,
      },
    );

    return res.status(200).json(response.data);
  } catch (error: any) {
    console.error(
      "Error in /api/ai/incident-analysis:",
      error?.message || error,
    );

    if (axios.isAxiosError(error)) {
      if (error.code === "ECONNREFUSED") {
        return res.status(503).json({
          error:
            "Backend service unavailable. Please ensure the backend server is running.",
        });
      }
      if (error.response) {
        return res.status(error.response.status).json(error.response.data);
      }
    }

    return res.status(500).json({ error: "Internal server error" });
  }
}
