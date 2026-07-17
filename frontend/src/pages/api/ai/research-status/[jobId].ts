import { NextApiRequest, NextApiResponse } from "next";
import axios from "axios";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  // Only allow GET requests
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    // Get job ID from the URL
    const { jobId } = req.query;

    if (!jobId) {
      return res.status(400).json({ error: "Missing job ID" });
    }

    // Forward the request to the backend
    // Handle both regular research jobs and KB-IT jobs
    let backendUrl = `http://127.0.0.1:8000/api/ai/research-status/${jobId}`;

    if (jobId && typeof jobId === "string" && jobId.startsWith("kb-it_")) {
      backendUrl = `http://127.0.0.1:8000/api/ai/research/kb-it/${jobId}`;
    }

    const response = await axios.get(backendUrl);

    // Return the backend response
    return res.status(200).json(response.data);
  } catch (error) {
    console.error("Error in /api/ai/research-status/[jobId]:", error);

    // Enhanced error handling to provide better feedback
    if (axios.isAxiosError(error)) {
      if (error.code === "ECONNREFUSED") {
        return res.status(503).json({
          error:
            "Backend service unavailable. Please ensure the backend server is running.",
        });
      }

      if (error.response) {
        // Forward the backend error status and response
        return res.status(error.response.status).json(error.response.data);
      }
    }

    return res.status(500).json({ error: "Internal server error" });
  }
}
