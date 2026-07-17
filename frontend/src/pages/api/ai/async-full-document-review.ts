import { NextApiRequest, NextApiResponse } from "next";
import axios from "axios";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  // Only allow POST requests
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    // Parse the request
    const { full_content } = req.body;

    if (!full_content) {
      return res
        .status(400)
        .json({ error: "Missing required parameter: full_content" });
    }

    // Forward the request to the backend async endpoint
    const response = await axios.post(
      "http://127.0.0.1:8000/api/ai/async-full-document-review",
      {
        full_content,
      },
    );

    // Return the backend response (job ID and status)
    return res.status(200).json(response.data);
  } catch (error) {
    console.error("Error in /api/ai/async-full-document-review:", error);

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
