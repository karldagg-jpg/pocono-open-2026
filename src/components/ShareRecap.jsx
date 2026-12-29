import { useEffect, useState } from "react";
import { G, M, CREAM, FB } from "../constants/theme";
import { recapData, roundRecapData, recapChoices, drawRecap, recapFileName, CARD_W, CARD_H } from "../lib/recapCard";

// Makes a recap card on the phone and hands it to the share sheet, so it can go
// straight into the group text. Where sharing files isn't supported (most
// desktops) it downloads instead. One card per round as each finishes, and the
// whole weekend once it's over.
export default function ShareRecap({ event, library, label }) {
  const choices = recapChoices(event, { library });
  const fallback = choices.weekend ? "weekend" : choices.rounds.at(-1) ?? null;
  const [pick, setPick] = useState(fallback);
  const [url, setUrl] = useState(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  if (fallback == null) return null;

  // A pick that's no longer on offer (a card reopened) falls back.
  const which = pick === "weekend" ? (choices.weekend ? "weekend" : fallback)
    : choices.rounds.includes(pick) ? pick : fallback;
  const data = which === "weekend"
    ? recapData(event, { label, library })
    : roundRecapData(event, which, { label, library });
  const options = [...choices.rounds.map((r) => ({ key: r, text: `Round ${r}` })), ...(choices.weekend ? [{ key: "weekend", text: "Whole weekend" }] : [])];

  function choose(k) {
    setPick(k);
    setNote("");
    if (url) URL.revokeObjectURL(url);
    setUrl(null);
  }

  async function make() {
    setBusy(true);
    setNote("");
    try {
      if (document.fonts?.ready) await document.fonts.ready;
      const canvas = document.createElement("canvas");
      canvas.width = CARD_W;
      canvas.height = CARD_H;
      drawRecap(canvas.getContext("2d"), data, {
        display: "'Cormorant Garamond', Georgia, serif",
        body: "Inter, 'Helvetica Neue', Arial, sans-serif",
      });
      const blob = await new Promise((res) => canvas.toBlob(res, "image/png"));
      const name = recapFileName(data.title, which === "weekend" ? null : which);
      const file = new File([blob], name, { type: "image/png" });
      if (url) URL.revokeObjectURL(url);
      setUrl(URL.createObjectURL(blob));
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: data.title });
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = name;
        a.click();
        setNote("Saved to your downloads.");
      }
    } catch (e) {
      if (e?.name !== "AbortError") setNote("Couldn't make the image on this device.");
    } finally {
      setBusy(false);
    }
  }

  const whichText = which === "weekend" ? "the weekend" : `round ${which}`;
  return (
    <div style={{ margin: "0 0 16px" }}>
      {options.length > 1 && (
        <div role="radiogroup" aria-label="Which recap" style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginBottom: "8px" }}>
          {options.map((o) => {
            const on = o.key === which;
            return (
              <button key={o.key} role="radio" aria-checked={on} onClick={() => choose(o.key)}
                style={{
                  padding: "8px 13px", borderRadius: "999px", fontFamily: FB, fontSize: "14px", fontWeight: 700, cursor: "pointer",
                  border: `1px solid ${on ? G : "#c8d0c8"}`, background: on ? G : "#fff", color: on ? "#fff" : CREAM,
                }}>
                {o.text}
              </button>
            );
          })}
        </div>
      )}
      <button onClick={make} disabled={busy}
        style={{ width: "100%", padding: "13px 16px", borderRadius: "12px", border: "none", background: G, color: "#fff", fontFamily: FB, fontSize: "16px", fontWeight: 700, cursor: busy ? "wait" : "pointer" }}>
        {busy ? "Making the recap…" : `Share the recap of ${whichText}`}
      </button>
      {note && <div role="status" style={{ fontSize: "13px", color: M, marginTop: "6px", textAlign: "center" }}>{note}</div>}
      {url && <img src={url} alt={`${data.title} ${whichText} recap`} style={{ display: "block", width: "100%", maxWidth: "360px", margin: "12px auto 0", borderRadius: "12px" }} />}
    </div>
  );
}
