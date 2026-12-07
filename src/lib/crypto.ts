import crypto from "node:crypto";

const QR_SECRET =
  process.env.QR_SIGNING_SECRET || "vanguard-erp-qr-hmac-secret-7c6d5e4f3a2b1c0d9e8f7a6b";

export function signVerificationPayload(payload: string): string {
  return crypto.createHmac("sha256", QR_SECRET).update(payload).digest("hex").slice(0, 32);
}

export function verifyHmacTimingSafe(payload: string, providedHex: string, secret: string): boolean {
  if (!providedHex || !secret) return false;
  const expectedHex = crypto.createHmac("sha256", secret).update(payload).digest("hex");
  const expectedBuf = Buffer.from(expectedHex, "utf8");
  const providedBuf = Buffer.from(providedHex, "utf8");
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export function signStudentQr(enrollmentNo: string, apaarAbcId: string): string {
  return signVerificationPayload(`STUDENT:${enrollmentNo}:${apaarAbcId}`);
}

export function verifyStudentQr(enrollmentNo: string, apaarAbcId: string, signature: string): boolean {
  const expected = signStudentQr(enrollmentNo, apaarAbcId);
  if (expected.length !== signature.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
}

export function signTranscriptHash(
  transcriptCode: string,
  enrollmentNo: string,
  sgpa: number,
  cgpa: number
): string {
  return signVerificationPayload(
    `TRANSCRIPT:${transcriptCode}:${enrollmentNo}:${sgpa.toFixed(2)}:${cgpa.toFixed(2)}`
  );
}

export function verifyTranscriptHash(
  transcriptCode: string,
  enrollmentNo: string,
  sgpa: number,
  cgpa: number,
  hash: string
): boolean {
  const expected = signTranscriptHash(transcriptCode, enrollmentNo, sgpa, cgpa);
  if (expected.length !== hash.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(hash));
}
