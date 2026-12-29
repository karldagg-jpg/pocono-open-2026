import { CREAM, G, M, FB } from "../constants/theme";
import { tripInfoLines, mapsUrl } from "../lib/tripInfo";
import { HomeCard } from "./homeUi";

// The organizer's trip notes, for everyone, on Home. Plain text only: React
// escapes every piece, links are http(s) only, and nothing is ever set as HTML.
export default function TripInfoCard({ event, title = "Trip info" }) {
  const lines = tripInfoLines(event?.tripInfo);
  if (!lines.length) return null;
  const link = { color: G, fontWeight: 600, wordBreak: "break-all" };

  return (
    <HomeCard title={title}>
      <div style={{ fontFamily: FB, fontSize: "14.5px", color: CREAM, lineHeight: 1.5 }}>
        {lines.map((l, i) => l.blank ? (
          <div key={i} style={{ height: "0.7em" }} />
        ) : (
          <div key={i} style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
            {l.parts.map((p, j) => p.type === "link" ? (
              <a key={j} href={p.href} target="_blank" rel="noopener noreferrer" style={link}>{p.value}</a>
            ) : (
              <span key={j}>{p.value}</span>
            ))}
            {l.address && (
              <>
                {" "}
                <a href={mapsUrl(l.address)} target="_blank" rel="noopener noreferrer"
                  aria-label={`Map: ${l.address}`}
                  style={{ display: "inline-block", marginLeft: "4px", padding: "1px 8px", borderRadius: "999px", border: `1px solid ${G}55`, color: G, fontSize: "12px", fontWeight: 700, textDecoration: "none", verticalAlign: "1px" }}>
                  Map
                </a>
              </>
            )}
          </div>
        ))}
      </div>
      <div style={{ fontSize: "11px", color: M, marginTop: "8px" }}>From the organizer</div>
    </HomeCard>
  );
}
