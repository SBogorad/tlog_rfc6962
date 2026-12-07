// JavaScript implementations of the Erlang FFI surface.
// base64 is sync (pure), Ed25519 uses Node's crypto (sync) — the demo runs
// under Node/bundle where sync Ed25519 exists; browsers use WebCrypto async
// and are out of scope for v0.1.0's JS target.
import { createPrivateKey, createPublicKey, sign, verify } from "node:crypto";

const buf = (data) =>
  Buffer.isBuffer(data) ? data : Buffer.from(data.buffer, data.byteOffset, data.byteLength);

export function base64_encode(data) {
  return buf(data).toString("base64");
}

export function base64_decode_strict(b64) {
  if (typeof b64 !== "string" || !/^[A-Za-z0-9+/]*={0,2}$/.test(b64) || b64.length % 4 !== 0) {
    return { 0: "invalid_base64" };
  }
  const decoded = Buffer.from(b64, "base64");
  if (decoded.toString("base64") !== b64) return { 0: "non_canonical_base64" };
  return decoded;
}

function pkcs8FromRaw(rawSeed) {
  // Wrap the 32-byte Ed25519 seed into a PKCS#8 DER envelope.
  const prefix = Buffer.from("302e020100300506032b657004220420", "hex");
  return createPrivateKey({
    key: Buffer.concat([prefix, buf(rawSeed)]),
    format: "der",
    type: "pkcs8",
  });
}

function spkiFromRaw(rawPub) {
  const prefix = Buffer.from("302a300506032b6570032100", "hex");
  return createPublicKey({
    key: Buffer.concat([prefix, buf(rawPub)]),
    format: "der",
    type: "spki",
  });
}

export function ed25519_sign(message, privKey) {
  return sign(null, buf(message), pkcs8FromRaw(privKey));
}

export function ed25519_verify(message, signature, pubKey) {
  try {
    return verify(null, buf(message), spkiFromRaw(pubKey), buf(signature));
  } catch {
    return false;
  }
}
