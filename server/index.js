import "dotenv/config";
import express from "express";
import cors from "cors";
import Anthropic from "@anthropic-ai/sdk";
import { RekognitionClient, CompareFacesCommand } from "@aws-sdk/client-rekognition";

const app = express();
app.use(cors());
app.use(express.json({ limit: "10mb" })); // base64 images are large

const client = new Anthropic();

// AWS Rekognition is only set up if credentials are present (Day 2).
// This lets the app run on Day 1 with just an Anthropic key.
const awsConfigured = !!(process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY);
const rekognition = awsConfigured
  ? new RekognitionClient({ region: process.env.AWS_REGION || "us-east-1" })
  : null;

// ─────────────────────────────────────────────────────────────────────────
// DAY 1 — ID document analysis with Claude vision + structured outputs
// ─────────────────────────────────────────────────────────────────────────
const ID_SCHEMA = {
  type: "object",
  properties: {
    document_type: { type: "string", description: "passport, drivers_license, national_id, or not_an_id" },
    is_government_id: { type: "boolean" },
    full_name: { type: "string" },
    date_of_birth: { type: "string" },
    id_number: { type: "string" },
    expiry_date: { type: "string" },
    issuing_country: { type: "string" },
    sanity_checks: {
      type: "array",
      items: {
        type: "object",
        properties: {
          check: { type: "string" },
          passed: { type: "boolean" },
          note: { type: "string" },
        },
        required: ["check", "passed", "note"],
        additionalProperties: false,
      },
    },
    confidence: { type: "string", enum: ["high", "medium", "low"] },
  },
  required: [
    "document_type", "is_government_id", "full_name", "date_of_birth",
    "id_number", "expiry_date", "issuing_country", "sanity_checks", "confidence",
  ],
  additionalProperties: false,
};

const SYSTEM_PROMPT = `You are a KYC document-analysis assistant. You are given an image of a
government-issued ID. Identify the document type and whether it is genuinely a government ID,
extract the visible fields (empty strings for anything unreadable), run sanity checks
(legibility, photo present, no signs of tampering, not expired, internal consistency) reporting
each as passed/failed with a short note, and set an overall confidence. Be honest and conservative.
This is assistive analysis only — NOT an authoritative identity decision.`;

app.get("/api/health", (_req, res) =>
  res.json({ ok: true, aws_face_match: awsConfigured }));

app.post("/api/verify-id", async (req, res) => {
  const { imageBase64, mediaType } = req.body ?? {};
  if (!imageBase64 || !mediaType) {
    return res.status(400).json({ error: "imageBase64 and mediaType are required" });
  }
  try {
    const response = await client.messages.create({
      model: "claude-opus-4-8",
      max_tokens: 2000,
      output_config: { format: { type: "json_schema", schema: ID_SCHEMA } },
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: mediaType, data: imageBase64 } },
            { type: "text", text: "Analyze this government ID: extract the fields and run the sanity checks." },
          ],
        },
      ],
    });
    const text = response.content.find((b) => b.type === "text")?.text ?? "{}";
    res.json(JSON.parse(text));
  } catch (err) {
    console.error("Verify error:", err);
    res.status(err?.status ?? 500).json({ error: err?.message ?? "Verification failed" });
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// DAY 2 — face match: does the SELFIE match the photo on the ID?
// Uses AWS Rekognition CompareFaces (a real biometric matcher — NOT an LLM).
// ═══════════════════════════════════════════════════════════════════════════
app.post("/api/face-match", async (req, res) => {
  const { selfieBase64, idBase64 } = req.body ?? {};
  if (!selfieBase64 || !idBase64) {
    return res.status(400).json({ error: "selfieBase64 and idBase64 are required" });
  }
  if (!rekognition) {
    return res.status(503).json({
      error:
        "AWS Rekognition not configured. Add AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY and AWS_REGION to server/.env (see README → AWS setup).",
    });
  }

  try {
    const command = new CompareFacesCommand({
      // Source = the selfie (the face we're verifying)
      SourceImage: { Bytes: Buffer.from(selfieBase64, "base64") },
      // Target = the ID image (we look for a matching face on the document)
      TargetImage: { Bytes: Buffer.from(idBase64, "base64") },
      SimilarityThreshold: 70, // only return matches above 70% similar
    });

    const out = await rekognition.send(command);
    const best = out.FaceMatches?.[0];
    const facesOnId = (out.FaceMatches?.length || 0) + (out.UnmatchedFaces?.length || 0);

    res.json({
      match: !!best,
      similarity: best ? Math.round(best.Similarity * 10) / 10 : 0,
      faces_found_on_id: facesOnId,
      threshold: 70,
    });
  } catch (err) {
    console.error("Face match error:", err);
    const status = err?.$metadata?.httpStatusCode ?? 500;
    res.status(status).json({ error: err?.message ?? "Face match failed" });
  }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () =>
  console.log(`🪪  KYC Verifier API on http://localhost:${PORT}  (AWS face-match: ${awsConfigured ? "on" : "off"})`));
