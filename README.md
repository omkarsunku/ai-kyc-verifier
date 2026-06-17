# 🪪 AI KYC Verifier (learning project)

An identity-verification MVP: upload a government ID + selfie, and the system extracts the ID data, matches the face, and returns an approve / reject / review decision. Built with **React + Node/Express + Claude vision** (+ AWS Rekognition for the biometric parts, added later).

> ⚠️ **Learning / portfolio demo — NOT a regulated KYC system.** Real KYC requires a licensed provider, liveness/anti-spoofing, secure biometric storage, and legal/compliance review (AML, GDPR, BIPA). This project demonstrates the *architecture* and shows sound judgment about where an LLM does and does not belong.

## Architecture (the key idea)
The right tool for each job — **an LLM is not a biometric matcher**:

```
React (upload ID + selfie)
   → Node/Express
       → Claude vision      → read ID fields, sanity-check the document   ← Day 1
       → AWS Rekognition    → face match (selfie ↔ ID photo)              ← later
       → AWS Rekognition    → liveness / anti-spoofing                    ← later
       → decision engine    → combine scores → approve / reject / review  ← later
```

## Build log

| Day | Feature | Concept |
|---|---|---|
| ✅ 1 | ID document analysis | **Claude vision + structured outputs** |
| ☐ 2 | Selfie upload + face match | AWS Rekognition `CompareFaces` |
| ☐ 3 | Liveness / anti-spoof check | AWS Rekognition Face Liveness |
| ☐ 4 | Decision engine | combine scores → approve/reject/review + reason |
| ☐ 5 | Review dashboard + persistence | store & audit verifications |

## Run it locally (Day 1 needs only an Anthropic key)

```bash
# Backend
cd server
npm install
cp .env.example .env       # paste your real ANTHROPIC_API_KEY into .env
npm start                   # → http://localhost:3001

# Frontend (second terminal)
cd client
npm install
npm run dev                 # → http://localhost:5173
```

Open http://localhost:5173 and upload a sample ID image (use a fake/sample ID for testing — never a real person's document you don't have consent for).

## License

MIT © Omkar Sai Sunku
