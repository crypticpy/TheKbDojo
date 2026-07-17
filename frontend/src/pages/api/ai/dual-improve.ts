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
    const { selected_text, prompt } = req.body;

    if (!selected_text || !prompt) {
      return res.status(400).json({ error: "Missing required parameters" });
    }

    // Forward the request to the backend
    const response = await axios.post(
      "http://127.0.0.1:8000/api/ai/dual-improve",
      {
        selected_text,
        prompt,
      },
    );

    // Return the backend response
    return res.status(200).json(response.data);
  } catch (error) {
    console.error("Error in /api/ai/dual-improve:", error);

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
