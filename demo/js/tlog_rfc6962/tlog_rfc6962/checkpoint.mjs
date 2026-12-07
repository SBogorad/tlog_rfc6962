import * as $bit_array from "../../gleam_stdlib/gleam/bit_array.mjs";
import * as $int from "../../gleam_stdlib/gleam/int.mjs";
import * as $list from "../../gleam_stdlib/gleam/list.mjs";
import * as $string from "../../gleam_stdlib/gleam/string.mjs";
import { Ok, Error, Empty as $Empty, CustomType as $CustomType, isEqual } from "../gleam.mjs";
import { base64_encode, base64_decode_strict, ed25519_sign, ed25519_verify } from "./checkpoint_ffi.mjs";

export class CheckpointBody extends $CustomType {
  constructor(origin, tree_size, root_b64, root_hash) {
    super();
    this.origin = origin;
    this.tree_size = tree_size;
    this.root_b64 = root_b64;
    this.root_hash = root_hash;
  }
}
export const CheckpointBody$CheckpointBody = (origin, tree_size, root_b64, root_hash) =>
  new CheckpointBody(origin, tree_size, root_b64, root_hash);
export const CheckpointBody$isCheckpointBody = (value) =>
  value instanceof CheckpointBody;
export const CheckpointBody$CheckpointBody$origin = (value) => value.origin;
export const CheckpointBody$CheckpointBody$0 = (value) => value.origin;
export const CheckpointBody$CheckpointBody$tree_size = (value) =>
  value.tree_size;
export const CheckpointBody$CheckpointBody$1 = (value) => value.tree_size;
export const CheckpointBody$CheckpointBody$root_b64 = (value) => value.root_b64;
export const CheckpointBody$CheckpointBody$2 = (value) => value.root_b64;
export const CheckpointBody$CheckpointBody$root_hash = (value) =>
  value.root_hash;
export const CheckpointBody$CheckpointBody$3 = (value) => value.root_hash;

export class InvalidOrigin extends $CustomType {}
export const CheckpointError$InvalidOrigin$const = new InvalidOrigin();
export const CheckpointError$InvalidOrigin = () =>
  CheckpointError$InvalidOrigin$const;
export const CheckpointError$isInvalidOrigin = (value) =>
  value instanceof InvalidOrigin;

export class NonCanonicalTreeSize extends $CustomType {}
export const CheckpointError$NonCanonicalTreeSize$const =
  new NonCanonicalTreeSize();
export const CheckpointError$NonCanonicalTreeSize = () =>
  CheckpointError$NonCanonicalTreeSize$const;
export const CheckpointError$isNonCanonicalTreeSize = (value) =>
  value instanceof NonCanonicalTreeSize;

export class NonCanonicalBase64 extends $CustomType {}
export const CheckpointError$NonCanonicalBase64$const =
  new NonCanonicalBase64();
export const CheckpointError$NonCanonicalBase64 = () =>
  CheckpointError$NonCanonicalBase64$const;
export const CheckpointError$isNonCanonicalBase64 = (value) =>
  value instanceof NonCanonicalBase64;

export class MissingTrailingNewline extends $CustomType {}
export const CheckpointError$MissingTrailingNewline$const =
  new MissingTrailingNewline();
export const CheckpointError$MissingTrailingNewline = () =>
  CheckpointError$MissingTrailingNewline$const;
export const CheckpointError$isMissingTrailingNewline = (value) =>
  value instanceof MissingTrailingNewline;

export class MalformedCheckpointBody extends $CustomType {}
export const CheckpointError$MalformedCheckpointBody$const =
  new MalformedCheckpointBody();
export const CheckpointError$MalformedCheckpointBody = () =>
  CheckpointError$MalformedCheckpointBody$const;
export const CheckpointError$isMalformedCheckpointBody = (value) =>
  value instanceof MalformedCheckpointBody;

export class InvalidRootHashLength extends $CustomType {}
export const CheckpointError$InvalidRootHashLength$const =
  new InvalidRootHashLength();
export const CheckpointError$InvalidRootHashLength = () =>
  CheckpointError$InvalidRootHashLength$const;
export const CheckpointError$isInvalidRootHashLength = (value) =>
  value instanceof InvalidRootHashLength;

export class SplitViewEquivocation extends $CustomType {
  constructor(origin, tree_size) {
    super();
    this.origin = origin;
    this.tree_size = tree_size;
  }
}
export const CheckpointError$SplitViewEquivocation = (origin, tree_size) =>
  new SplitViewEquivocation(origin, tree_size);
export const CheckpointError$isSplitViewEquivocation = (value) =>
  value instanceof SplitViewEquivocation;
export const CheckpointError$SplitViewEquivocation$origin = (value) =>
  value.origin;
export const CheckpointError$SplitViewEquivocation$0 = (value) => value.origin;
export const CheckpointError$SplitViewEquivocation$tree_size = (value) =>
  value.tree_size;
export const CheckpointError$SplitViewEquivocation$1 = (value) =>
  value.tree_size;

export class InvalidSignature extends $CustomType {}
export const CheckpointError$InvalidSignature$const = new InvalidSignature();
export const CheckpointError$InvalidSignature = () =>
  CheckpointError$InvalidSignature$const;
export const CheckpointError$isInvalidSignature = (value) =>
  value instanceof InvalidSignature;

const max_tree_size = 18_446_744_073_709_551_615;

function is_unicode_space(c) {
  return (((((((((c === 0x20) || (c === 0x85)) || (c === 0xA0)) || (c === 0x1680)) || ((c >= 0x2000) && (c <= 0x200A))) || (c === 0x2028)) || (c === 0x2029)) || (c === 0x202F)) || (c === 0x205F)) || (c === 0x3000);
}

/**
 * Unicode spaces and no `+`.
 * 
 * @ignore
 */
function valid_origin(origin) {
  return (origin !== "") && $list.all(
    $string.to_utf_codepoints(origin),
    (cp) => {
      let c = $string.utf_codepoint_to_int(cp);
      return !((((c < 0x20) || (c === 0x7F)) || (c === 0x2B)) || is_unicode_space(
        c,
      ));
    },
  );
}

/**
 * Format a canonical 3-line C2SP tlog-checkpoint v1.1 body with trailing U+000A.
 * Fails if the origin violates the signed-note key-name rules, `tree_size` is outside
 * `0..2^64-1`, or the root is not exactly 32 bytes.
 */
export function format_body(origin, tree_size, root_hash_32b) {
  let $ = !valid_origin(origin);
  if ($) {
    return new Error(CheckpointError$InvalidOrigin$const);
  } else {
    let $1 = (tree_size < 0) || (tree_size > max_tree_size);
    if ($1) {
      return new Error(CheckpointError$NonCanonicalTreeSize$const);
    } else {
      let $2 = $bit_array.byte_size(root_hash_32b) === 32;
      if ($2) {
        let root_b64 = base64_encode(root_hash_32b);
        return new Ok(
          ((((origin + "\n") + $int.to_string(tree_size)) + "\n") + root_b64) + "\n",
        );
      } else {
        return new Error(CheckpointError$InvalidRootHashLength$const);
      }
    }
  }
}

function parse_canonical_uint(s) {
  let $ = $int.parse(s);
  if ($ instanceof Ok) {
    let n = $[0];
    let $1 = ((n < 0) || (n > max_tree_size)) || ($int.to_string(n) !== s);
    if ($1) {
      return new Error(CheckpointError$NonCanonicalTreeSize$const);
    } else {
      return new Ok(n);
    }
  } else {
    return new Error(CheckpointError$NonCanonicalTreeSize$const);
  }
}

/**
 * Strictly parse and validate a C2SP tlog-checkpoint v1.1 body.
 * Rejects missing trailing newline, leading-zero tree_size ('08'), and non-canonical Base64.
 */
export function parse_and_validate_body(note_body) {
  let $ = $string.ends_with(note_body, "\n");
  if ($) {
    let trimmed = $string.drop_end(note_body, 1);
    let $1 = $string.split(trimmed, "\n");
    if ($1 instanceof $Empty) {
      return new Error(CheckpointError$MalformedCheckpointBody$const);
    } else {
      let $2 = $1.tail;
      if ($2 instanceof $Empty) {
        return new Error(CheckpointError$MalformedCheckpointBody$const);
      } else {
        let $3 = $2.tail;
        if ($3 instanceof $Empty) {
          return new Error(CheckpointError$MalformedCheckpointBody$const);
        } else {
          let origin = $1.head;
          let size_str = $2.head;
          let root_b64 = $3.head;
          let extra = $3.tail;
          let $4 = !valid_origin(origin);
          if ($4) {
            return new Error(CheckpointError$InvalidOrigin$const);
          } else {
            let $5 = $list.any(extra, (line) => { return line === ""; });
            if ($5) {
              return new Error(CheckpointError$MalformedCheckpointBody$const);
            } else {
              let $6 = parse_canonical_uint(size_str);
              if ($6 instanceof Ok) {
                let tree_size = $6[0];
                let $7 = base64_decode_strict(root_b64);
                if ($7 instanceof Ok) {
                  let raw = $7[0];
                  let $8 = $bit_array.byte_size(raw) === 32;
                  if ($8) {
                    return new Ok(
                      new CheckpointBody(origin, tree_size, root_b64, raw),
                    );
                  } else {
                    return new Error(CheckpointError$NonCanonicalBase64$const);
                  }
                } else {
                  return new Error(CheckpointError$NonCanonicalBase64$const);
                }
              } else {
                return $6;
              }
            }
          }
        }
      }
    }
  } else {
    return new Error(CheckpointError$MissingTrailingNewline$const);
  }
}

/**
 * Detect C2SP split-view equivocation (same origin & tree_size, different root).
 */
export function detect_split_view(a, b) {
  let $ = ((a.origin === b.origin) && (a.tree_size === b.tree_size)) && (!isEqual(
    a.root_hash,
    b.root_hash
  ));
  if ($) {
    return new Error(new SplitViewEquivocation(a.origin, a.tree_size));
  } else {
    return new Ok(undefined);
  }
}

/**
 * Sign a canonical checkpoint body with Ed25519 and return the raw 64-byte signature
 * (not a C2SP signed note).
 */
export function sign_body(note_body, priv_key) {
  return ed25519_sign($bit_array.from_string(note_body), priv_key);
}

/**
 * Verify an Ed25519 signature over a canonical checkpoint body.
 */
export function verify_body_signature(note_body, signature, pub_key) {
  let $ = ed25519_verify($bit_array.from_string(note_body), signature, pub_key);
  if ($) {
    return new Ok(undefined);
  } else {
    return new Error(CheckpointError$InvalidSignature$const);
  }
}
