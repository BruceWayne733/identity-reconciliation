import express, { Request, Response } from "express";
import dotenv from "dotenv";
import identifyService from "./services/identifyService";
import { IdentifyRequest } from "./types";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());

// Health check endpoint
app.get("/health", (req: Request, res: Response) => {
  res.json({ status: "ok", message: "Identity Reconciliation Service is running" });
});

// Identify endpoint
app.post("/identify", async (req: Request, res: Response) => {
  try {
    const { email, phoneNumber }: IdentifyRequest = req.body;

    // Validate that at least one identifier is provided
    if (!email && (phoneNumber === undefined || phoneNumber === null || phoneNumber === "")) {
      return res.status(400).json({
        error: "Either email or phoneNumber must be provided",
      });
    }

    // Handle the identify request
    const result = await identifyService.identify(email, phoneNumber);

    return res.status(200).json(result);
  } catch (error: any) {
    console.error("Error in /identify endpoint:", error);
    return res.status(500).json({
      error: "Internal server error",
      message: error.message,
    });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
  console.log(`Health check: http://localhost:${PORT}/health`);
  console.log(`Identify endpoint: http://localhost:${PORT}/identify`);
});

export default app;

