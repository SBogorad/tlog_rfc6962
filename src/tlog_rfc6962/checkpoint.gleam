//// C2SP tlog-checkpoint v1.1 canonical body formatter, strict parser, split-view equivocation
//// detector, and raw Ed25519 helpers over the checkpoint body.
////
//// Scope: the 3-line body only. Optional extension lines are accepted when non-empty and are not
//// returned. The C2SP signed-note envelope (signature line with key name and key hash) is not
//// implemented, so signatures made here are not accepted by third-party checkpoint witnesses.

import gleam/bit_array
import gleam/int
import gleam/list
import gleam/string

@external(erlang, "tlog_rfc6962_ffi", "base64_encode")
@external(javascript, "./checkpoint_ffi.mjs", "base64_encode")
fn base64_encode(data: BitArray) -> String

@external(erlang, "tlog_rfc6962_ffi", "base64_decode_strict")
@external(javascript, "./checkpoint_ffi.mjs", "base64_decode_strict")
fn base64_decode_strict(b64: String) -> Result(BitArray, String)

@external(erlang, "tlog_rfc6962_ffi", "ed25519_sign")
@external(javascript, "./checkpoint_ffi.mjs", "ed25519_sign")
fn ed25519_sign(message: BitArray, priv_key: BitArray) -> BitArray

@external(erlang, "tlog_rfc6962_ffi", "ed25519_verify")
@external(javascript, "./checkpoint_ffi.mjs", "ed25519_verify")
fn ed25519_verify(
  message: BitArray,
  signature: BitArray,
  pub_key: BitArray,
) -> Bool

/// A parsed checkpoint body: `root_b64` is the canonical padded Base64 text and `root_hash` the
/// decoded 32-byte root.
pub type CheckpointBody {
  CheckpointBody(
    origin: String,
    tree_size: Int,
    root_b64: String,
    root_hash: BitArray,
  )
}

/// Why a checkpoint body or signature was rejected.
pub type CheckpointError {
  InvalidOrigin
  NonCanonicalTreeSize
  NonCanonicalBase64
  MissingTrailingNewline
  MalformedCheckpointBody
  InvalidRootHashLength
  SplitViewEquivocation(origin: String, tree_size: Int)
  InvalidSignature
}

// RFC 6962 `tree_size` is a uint64; C2SP checkpoints carry it as ASCII decimal.
const max_tree_size = 18_446_744_073_709_551_615

// Origin must satisfy the signed-note key-name rules: non-empty, no control characters, no
/// Unicode spaces and no `+`.
fn valid_origin(origin: String) -> Bool {
  origin != ""
  && list.all(string.to_utf_codepoints(origin), fn(cp) {
    let c = string.utf_codepoint_to_int(cp)
    !{ c < 0x20 || c == 0x7F || c == 0x2B || is_unicode_space(c) }
  })
}

fn is_unicode_space(c: Int) -> Bool {
  c == 0x20
  || c == 0x85
  || c == 0xA0
  || c == 0x1680
  || { c >= 0x2000 && c <= 0x200A }
  || c == 0x2028
  || c == 0x2029
  || c == 0x202F
  || c == 0x205F
  || c == 0x3000
}

/// Format a canonical 3-line C2SP tlog-checkpoint v1.1 body with trailing U+000A.
/// Fails if the origin violates the signed-note key-name rules, `tree_size` is outside
/// `0..2^64-1`, or the root is not exactly 32 bytes.
pub fn format_body(
  origin: String,
  tree_size: Int,
  root_hash_32b: BitArray,
) -> Result(String, CheckpointError) {
  case !valid_origin(origin) {
    True -> Error(InvalidOrigin)
    False ->
      case tree_size < 0 || tree_size > max_tree_size {
        True -> Error(NonCanonicalTreeSize)
        False ->
          case bit_array.byte_size(root_hash_32b) == 32 {
            False -> Error(InvalidRootHashLength)
            True -> {
              let root_b64 = base64_encode(root_hash_32b)
              Ok(
                origin
                <> "\n"
                <> int.to_string(tree_size)
                <> "\n"
                <> root_b64
                <> "\n",
              )
            }
          }
      }
  }
}

/// Strictly parse and validate a C2SP tlog-checkpoint v1.1 body.
/// Rejects missing trailing newline, leading-zero tree_size ('08'), and non-canonical Base64.
pub fn parse_and_validate_body(
  note_body: String,
) -> Result(CheckpointBody, CheckpointError) {
  case string.ends_with(note_body, "\n") {
    False -> Error(MissingTrailingNewline)
    True -> {
      let trimmed = string.drop_end(note_body, 1)
      case string.split(trimmed, "\n") {
        [origin, size_str, root_b64, ..extra] ->
          case !valid_origin(origin) {
            True -> Error(InvalidOrigin)
            False ->
              case list.any(extra, fn(line) { line == "" }) {
                True -> Error(MalformedCheckpointBody)
                False ->
                  case parse_canonical_uint(size_str) {
                    Error(e) -> Error(e)
                    Ok(tree_size) ->
                      case base64_decode_strict(root_b64) {
                        Error(_) -> Error(NonCanonicalBase64)
                        Ok(raw) ->
                          case bit_array.byte_size(raw) == 32 {
                            False -> Error(NonCanonicalBase64)
                            True ->
                              Ok(CheckpointBody(
                                origin: origin,
                                tree_size: tree_size,
                                root_b64: root_b64,
                                root_hash: raw,
                              ))
                          }
                      }
                  }
              }
          }
        _ -> Error(MalformedCheckpointBody)
      }
    }
  }
}

fn parse_canonical_uint(s: String) -> Result(Int, CheckpointError) {
  case int.parse(s) {
    Error(_) -> Error(NonCanonicalTreeSize)
    Ok(n) ->
      case n < 0 || n > max_tree_size || int.to_string(n) != s {
        True -> Error(NonCanonicalTreeSize)
        False -> Ok(n)
      }
  }
}

/// Detect C2SP split-view equivocation (same origin & tree_size, different root).
pub fn detect_split_view(
  a: CheckpointBody,
  b: CheckpointBody,
) -> Result(Nil, CheckpointError) {
  case
    a.origin == b.origin
    && a.tree_size == b.tree_size
    && a.root_hash != b.root_hash
  {
    True -> Error(SplitViewEquivocation(a.origin, a.tree_size))
    False -> Ok(Nil)
  }
}

/// Sign a canonical checkpoint body with Ed25519 and return the raw 64-byte signature
/// (not a C2SP signed note).
pub fn sign_body(note_body: String, priv_key: BitArray) -> BitArray {
  ed25519_sign(bit_array.from_string(note_body), priv_key)
}

/// Verify an Ed25519 signature over a canonical checkpoint body.
pub fn verify_body_signature(
  note_body: String,
  signature: BitArray,
  pub_key: BitArray,
) -> Result(Nil, CheckpointError) {
  case ed25519_verify(bit_array.from_string(note_body), signature, pub_key) {
    True -> Ok(Nil)
    False -> Error(InvalidSignature)
  }
}
