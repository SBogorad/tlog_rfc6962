import { createHash } from "node:crypto";

export function sha256_bytes(data) {
  const buf = Buffer.isBuffer(data)
    ? data
    : Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  return createHash("sha256").update(buf).digest();
}
