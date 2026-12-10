import { ImageResponse } from "next/og";

export const alt = "ScholarForge — Find scholarships made for you.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: "linear-gradient(180deg, #bfdbfe 0%, #eaf4ff 45%, #ffffff 100%)",
          fontFamily: "serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div style={{ width: 56, height: 56, borderRadius: 14, background: "#0B1220", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <svg width="40" height="40" viewBox="0 0 32 32">
              <path d="M16 5.5 29 12l-13 6.5L3 12 16 5.5Z" fill="#ffffff" />
              <path d="M8.5 15.6v5.1c0 1.2 3.4 3.8 7.5 3.8s7.5-2.6 7.5-3.8v-5.1" stroke="#93C5FD" strokeWidth="2" fill="none" />
            </svg>
          </div>
          <div style={{ fontSize: 34, color: "#0B1220", fontFamily: "sans-serif", fontWeight: 600 }}>ScholarForge</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 96, color: "#0B1220", lineHeight: 1.02, letterSpacing: -2 }}>Find scholarships made for you.</div>
          <div style={{ fontSize: 30, color: "#475569", marginTop: 24, fontFamily: "sans-serif" }}>
            Free discovery. Personalized results. Real opportunities.
          </div>
        </div>
      </div>
    ),
    size,
  );
}
