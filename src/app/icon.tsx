import { ImageResponse } from "next/og";

export function generateImageMetadata() {
  return [
    { id: "192", size: { width: 192, height: 192 }, contentType: "image/png" },
    { id: "512", size: { width: 512, height: 512 }, contentType: "image/png" },
  ];
}

export default async function Icon({ id }: { id: Promise<string> }) {
  const resolvedId = await id;
  const dim = resolvedId === "512" ? 512 : 192;
  const fontSize = Math.round(dim * 0.42);
  const radius = Math.round(dim * 0.22);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #1d4ed8 0%, #0f172a 100%)",
          color: "#ffffff",
          borderRadius: radius,
          fontWeight: 800,
          fontSize,
          letterSpacing: "-0.04em",
        }}
      >
        VU
      </div>
    ),
    { width: dim, height: dim }
  );
}
