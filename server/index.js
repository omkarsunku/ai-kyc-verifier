import "dotenv/config";
import express from "express";
import cors from "cors";
import Anthropic from "@anthropic-ai/sdk";

const app = express();
app.use(cors());
app.use(express.json({ limit: "10mb" })); // base64 images are large — raise the body limit

const client = new Anthropic();

// ─────────────────────────────────────────────────────────────────────────
// Structured output schema — Claude must return clean, typed JSON every time.
// (Day 1's main new concept: combining VISION + STRUCTURED OUTPUTS.)
// ─────────────────────────────────────────────────────────────────────────
const ID_SCHEMA = {
  type: "object",
  properties: {
    document_type: {
      type: "string",
      description: "passport, drivers_license, national_id, or not_an_id",
    },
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
government-issued ID. Your job:
1. Identify the document type and whether it is genuinely a government ID.
2. Extract the visible fields (name, date of birth, ID number, expiry, issuing country).
   Use empty strings for fields you cannot read.
3. Run sanity checks and report each as passed/failed with a short note. Useful checks:
   image is clear and legible, a photo of the holder is present, the document does not
   appear digitally altered/tampered, the document is not expired, fields are internally consistent.
4. Set an overall confidence.
Be honest and conservative. This is assistive analysis only — NOT an authoritative identity decision.`;

app.get("/api/health", (_req, res) => res.json({ ok: true }));

// ═══════════════════════════════════════════════════════════════════════════
// DAY 1 — analyze a government ID image with Claude vision.
// ═══════════════════════════════════════════════════════════════════════════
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
            // ── This is how you send an IMAGE to Claude ──
            {
              type: "image",
              source: { type: "base64", media_type: mediaType, data: imageBase64 },
            },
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

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`🪪  KYC Verifier API on http://localhost:${PORT}`));
