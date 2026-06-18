import { useState } from "react";

// Read a File as base64 (strip the "data:image/...;base64," prefix Claude/AWS don't want)
function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function UploadZone({ label, file, preview, onPick }) {
  return (
    <div className="upload">
      <div className="upload-label">{label}</div>
      <label className="dropzone">
        {preview ? <img src={preview} alt={label} /> : <span className="muted">Click to upload</span>}
        <input type="file" accept="image/*" onChange={onPick} hidden />
      </label>
    </div>
  );
}

export default function App() {
  const [id, setId] = useState({ file: null, preview: null });
  const [selfie, setSelfie] = useState({ file: null, preview: null });

  const [idResult, setIdResult] = useState(null);
  const [faceResult, setFaceResult] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState(null);

  function pick(setter) {
    return (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      setter({ file: f, preview: URL.createObjectURL(f) });
      setError(null);
    };
  }

  async function analyzeId() {
    if (!id.file) return;
    setBusy("id"); setError(null); setIdResult(null);
    try {
      const imageBase64 = await fileToBase64(id.file);
      const res = await fetch("/api/verify-id", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64, mediaType: id.file.type }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed");
      setIdResult(data);
    } catch (e) { setError(e.message); } finally { setBusy(""); }
  }

  async function matchFace() {
    if (!id.file || !selfie.file) return;
    setBusy("face"); setError(null); setFaceResult(null);
    try {
      const [idBase64, selfieBase64] = await Promise.all([
        fileToBase64(id.file),
        fileToBase64(selfie.file),
      ]);
      const res = await fetch("/api/face-match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idBase64, selfieBase64 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed");
      setFaceResult(data);
    } catch (e) { setError(e.message); } finally { setBusy(""); }
  }

  return (
    <div className="app">
      <header>
        <h1>🪪 AI KYC Verifier</h1>
        <span className="day">Day 2 · ID analysis + face match</span>
      </header>

      <section className="panel">
        <div className="uploads">
          <UploadZone label="Government ID" file={id.file} preview={id.preview} onPick={pick(setId)} />
          <UploadZone label="Selfie" file={selfie.file} preview={selfie.preview} onPick={pick(setSelfie)} />
        </div>
        <div className="actions">
          <button className="primary" onClick={analyzeId} disabled={busy || !id.file}>
            {busy === "id" ? "Analyzing…" : "1 · Analyze ID (Claude)"}
          </button>
          <button className="primary" onClick={matchFace} disabled={busy || !id.file || !selfie.file}>
            {busy === "face" ? "Matching…" : "2 · Match Face (AWS)"}
          </button>
        </div>
        {error && <p className="error">⚠️ {error}</p>}
        <p className="disclaimer">Demo / learning project — assistive analysis only, not a regulated KYC decision.</p>
      </section>

      <div className="results">
        {idResult && (
          <section className="panel">
            <div className="panel-head">ID analysis (Claude vision)</div>
            <div className="verdict">
              <span className={`badge ${idResult.is_government_id ? "ok" : "bad"}`}>
                {idResult.is_government_id ? "✓ Government ID" : "✗ Not a valid ID"}
              </span>
              <span className="doc-type">{idResult.document_type}</span>
              <span className={`conf ${idResult.confidence}`}>{idResult.confidence} confidence</span>
            </div>
            <table><tbody>
              <tr><td>Name</td><td>{idResult.full_name || "—"}</td></tr>
              <tr><td>Date of birth</td><td>{idResult.date_of_birth || "—"}</td></tr>
              <tr><td>ID number</td><td>{idResult.id_number || "—"}</td></tr>
              <tr><td>Expiry</td><td>{idResult.expiry_date || "—"}</td></tr>
              <tr><td>Country</td><td>{idResult.issuing_country || "—"}</td></tr>
            </tbody></table>
            <h3>Sanity checks</h3>
            {idResult.sanity_checks.map((c, i) => (
              <div key={i} className="check">
                <span className={c.passed ? "tick" : "cross"}>{c.passed ? "✓" : "✗"}</span>
                <div><strong>{c.check}</strong><p>{c.note}</p></div>
              </div>
            ))}
          </section>
        )}

        {faceResult && (
          <section className="panel">
            <div className="panel-head">Face match (AWS Rekognition)</div>
            <div className="verdict">
              <span className={`badge ${faceResult.match ? "ok" : "bad"}`}>
                {faceResult.match ? "✓ Faces match" : "✗ No match"}
              </span>
            </div>
            <div className="similarity">
              <div className="sim-num">{faceResult.similarity}%</div>
              <div className="sim-label">similarity (threshold {faceResult.threshold}%)</div>
              <div className="sim-bar"><div style={{ width: `${faceResult.similarity}%` }} /></div>
            </div>
            <p className="muted">{faceResult.faces_found_on_id} face(s) detected on the ID.</p>
          </section>
        )}
      </div>
    </div>
  );
}
