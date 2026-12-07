# Security Policy

## Scope

`tlog_rfc6962` delegates all cryptographic primitives (SHA-256 and Ed25519) to Erlang/OTP's `:crypto` application (OpenSSL). No custom cryptographic primitives are implemented.

- Inclusion and consistency proof verifiers are fail-closed on hash length (`!= 32` bytes), out-of-range indices, trailing proof elements, and truncated proofs.
- Checkpoint parsing enforces RFC 6962 `uint64` bounds (`0..18446744073709551615`), canonical ASCII decimal (no leading zeros), canonical Base64, and signed-note origin rules (no control characters, `+`, or Unicode spaces).
- `ed25519_verify/3` strictly requires 64-byte signatures and 32-byte public keys; `ed25519_sign/2` fails closed on non-32-byte keys.
- **Key separation**: do not reuse the same Ed25519 key pair for raw checkpoint body signatures and other protocols, as raw body signatures do not carry an external domain-separation prefix.

## Reporting a Vulnerability

Please open a private security advisory in the repository tracker with a minimal reproduction case.
