import { ImageResponse } from "next/og";

export const alt = "Commercia AI — Contenu marketing pour commerces";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 64,
          background: "linear-gradient(145deg, #070b1a 0%, #0f172a 45%, #134e4a 100%)",
          color: "#f8fafc",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", fontSize: 28, fontWeight: 600, letterSpacing: 4, opacity: 0.85 }}>
          COMMERCIA AI
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20, maxWidth: 900 }}>
          <div style={{ fontSize: 64, fontWeight: 700, lineHeight: 1.05 }}>
            Le marketing de votre boutique, enfin simple.
          </div>
          <div style={{ fontSize: 28, lineHeight: 1.4, opacity: 0.85 }}>
            Publications, visuels et affiches pour commerces indépendants — sans fausse statistique.
          </div>
        </div>
        <div style={{ display: "flex", fontSize: 22, opacity: 0.7 }}>
          commercia-ai.com
        </div>
      </div>
    ),
    { ...size },
  );
}
