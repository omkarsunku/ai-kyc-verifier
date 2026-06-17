import { useState } from "react";

// Read a File as base64 (strip the "data:image/png;base64," prefix Claude doesn't want)
function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export default function App() {
  const [preview, setPreview] = useState(null);
  const [file, setFile] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  function onPick(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    setFile(f);
    setPreview(URL.createObjectURL(f));
    setResult(null);
    setError(null);
  }

  async function analyze() {
    if (!file) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const imageBase64 = await fileToBase64(file);
      const res = await fetch("/api/verify-id", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64, mediaType: file.type }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed");
      setResult(data);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="app">
      <header>
        <h1>🪪 AI KYC Verifier</h1>
        <span className="day">Day 1 · ID document analysis (Claude vision)</span>
      </header>

      <main className="grid">
        <section className="panel">
          <div className="panel-head">Government ID</div>
          <label className="dropzone">
            {preview
              ? <img src={preview} alt="ID preview" />
              : <span className="muted">Click to upload an ID image (passport / license / national ID)</span>}
            <input type="file" accept="image/*" onChange={onPick} hidden />
          </label>
          <button className="primary" onClick={analyze} disabled={loading || !file}>
            {loading ? "Analyzing…" : "Analyze ID"}
          </button>
          <p className="disclaimer">Demo / learning project — assistive analysis only, not a regulated KYC decision.</p>
        </section>

        <section className="panel">
          <div className="panel-head">Analysis</div>
          <div className="report">
            {!result && !error && !loading && <p className="muted">Results appear here.</p>}
            {loading && <p className="muted">Claude is reading the document…</p>}
            {error && <p className="error">⚠️ {error}</p>}

            {result && (
              <>
                <div className="verdict">
                  <span className={`badge ${result.is_government_id ? "ok" : "bad"}`}>
                    {result.is_government_id ? "✓ Government ID" : "✗ Not a valid ID"}
                  </span>
                  <span className="doc-type">{result.document_type}</span>
                  <span className={`conf ${result.confidence}`}>{result.confidence} confidence</span>
                </div>

                <h3>Extracted fields</h3>
                <table>
                  <tbody>
                    <tr><td>Name</td><td>{result.full_name || "—"}</td></tr>
                    <tr><td>Date of birth</td><td>{result.date_of_birth || "—"}</td></tr>
                    <tr><td>ID number</td><td>{result.id_number || "—"}</td></tr>
                    <tr><td>Expiry</td><td>{result.expiry_date || "—"}</td></tr>
                    <tr><td>Country</td><td>{result.issuing_country || "—"}</td></tr>
                  </tbody>
                </table>

                <h3>Sanity checks</h3>
                {result.sanity_checks.map((c, i) => (
                  <div key={i} className="check">
                    <span className={c.passed ? "tick" : "cross"}>{c.passed ? "✓" : "✗"}</span>
                    <div>
                      <strong>{c.check}</strong>
                      <p>{c.note}</p>
                    </div>
                  </div>
                ))}
              </>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
