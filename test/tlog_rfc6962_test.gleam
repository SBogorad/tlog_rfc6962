import readme_example_test
import gleam/bit_array
import gleam/string
import gleeunit
import tlog_rfc6962/checkpoint
import tlog_rfc6962/tree

@external(erlang, "tlog_rfc6962_ffi", "ed25519_generate_keypair")
fn generate_ed25519_keypair() -> #(BitArray, BitArray)

pub fn main() {
  gleeunit.main()
}

pub fn rfc6962_empty_and_single_tree_test() {
  let empty_root = tree.merkle_tree_hash([])
  let assert Ok(expected_empty) =
    bit_array.base16_decode(
      "E3B0C44298FC1C149AFBF4C8996FB92427AE41E4649B934CA495991B7852B855",
    )
  let assert True = empty_root == expected_empty

  let leaves = [<<"leaf-0">>, <<"leaf-1">>, <<"leaf-2">>]
  let root = tree.merkle_tree_hash(leaves)
  let assert Ok(proof) = tree.inclusion_proof(leaves, 1)
  let assert Ok(Nil) = tree.verify_inclusion(<<"leaf-1">>, 1, 3, proof, root)
}

pub fn c2sp_roundtrip_and_ed25519_test() {
  let root = tree.merkle_tree_hash([<<"a">>, <<"b">>])
  let assert Ok(body) = checkpoint.format_body("example.org/log", 2, root)
  let assert Ok(parsed) = checkpoint.parse_and_validate_body(body)
  let assert True = parsed.origin == "example.org/log"
  let assert True = parsed.tree_size == 2
  let assert True = parsed.root_hash == root

  let #(pub_key, priv_key) = generate_ed25519_keypair()
  let sig = checkpoint.sign_body(body, priv_key)
  let assert Ok(Nil) = checkpoint.verify_body_signature(body, sig, pub_key)
  let assert Error(checkpoint.InvalidSignature) =
    checkpoint.verify_body_signature(body <> "x", sig, pub_key)
}

pub fn c2sp_origin_and_size_bounds_test() {
  let root_b64 = "bu681d2SBk0Ekm7yzjVYk+/xrrWWNNnfLe1BM7s8JsU=\n"
  let check = fn(origin, size) {
    checkpoint.parse_and_validate_body(
      origin <> "\n" <> size <> "\n" <> root_b64,
    )
  }
  let assert Ok(_) = check("example.org/log", "18446744073709551615")
  let assert Ok(_) = check("example.org/\u{e9}", "0")
  let assert Error(checkpoint.NonCanonicalTreeSize) =
    check("example.org/log", "18446744073709551616")
  let assert Error(checkpoint.NonCanonicalTreeSize) =
    check("example.org/log", "01")
  let assert Error(checkpoint.InvalidOrigin) = check("a\u{0}b", "1")
  let assert Error(checkpoint.InvalidOrigin) = check("a b", "1")
  let assert Error(checkpoint.InvalidOrigin) = check("a+b", "1")
  let assert Error(checkpoint.InvalidOrigin) = check("a\u{a0}b", "1")
  let assert Error(checkpoint.NonCanonicalTreeSize) =
    checkpoint.format_body("example.org/log", 18_446_744_073_709_551_616, <<
      0:size(256),
    >>)
}

pub fn c2sp_split_view_equivocation_test() {
  let r1 = tree.merkle_tree_hash([<<"a">>])
  let r2 = tree.merkle_tree_hash([<<"b">>])
  let assert Ok(b1) = checkpoint.format_body("example.org/log", 1, r1)
  let assert Ok(b2) = checkpoint.format_body("example.org/log", 1, r2)
  let assert Ok(c1) = checkpoint.parse_and_validate_body(b1)
  let assert Ok(c2) = checkpoint.parse_and_validate_body(b2)
  let assert Error(checkpoint.SplitViewEquivocation("example.org/log", 1)) =
    checkpoint.detect_split_view(c1, c2)
}

pub fn c2sp_parse_red_vectors_test() {
  let valid_body =
    "example.org/tlog/v1\n8\nbu681d2SBk0Ekm7yzjVYk+/xrrWWNNnfLe1BM7s8JsU=\n"
  let assert Ok(_) = checkpoint.parse_and_validate_body(valid_body)
  let assert Error(checkpoint.MissingTrailingNewline) =
    checkpoint.parse_and_validate_body(string.drop_end(valid_body, 1))
  let assert Error(checkpoint.NonCanonicalBase64) =
    checkpoint.parse_and_validate_body(
      "example.org/tlog/v1\n8\nbu681d2SBk0Ekm7yzjVYk+/xrrWWNNnfLe1BM7s8JsU\n",
    )
  let assert Error(checkpoint.MalformedCheckpointBody) =
    checkpoint.parse_and_validate_body(valid_body <> "\n")
  let assert Error(checkpoint.MalformedCheckpointBody) =
    checkpoint.parse_and_validate_body("example.org\n8\n")
}

pub fn readme_quickstart_test() {
  let assert 3 = readme_quickstart()
}

// --- verbatim copy of the README quickstart body ---
fn readme_quickstart() {
  let leaves = [<<"leaf-0">>, <<"leaf-1">>, <<"leaf-2">>]
  let root = tree.merkle_tree_hash(leaves)

  // Prove that leaf 1 is in the tree and verify the proof against the root.
  let assert Ok(proof) = tree.inclusion_proof(leaves, 1)
  let assert Ok(Nil) = tree.verify_inclusion(<<"leaf-1">>, 1, 3, proof, root)

  // Prove that a 2-leaf tree is a prefix of the 3-leaf tree.
  let old_root = tree.merkle_tree_hash([<<"leaf-0">>, <<"leaf-1">>])
  let assert Ok(consistency) = tree.consistency_proof(leaves, 2)
  let assert Ok(Nil) =
    tree.verify_consistency(2, 3, old_root, root, consistency)

  // Format and parse a C2SP checkpoint body.
  let assert Ok(body) = checkpoint.format_body("example.org/log", 3, root)
  let assert Ok(parsed) = checkpoint.parse_and_validate_body(body)
  parsed.tree_size
}

pub fn c2sp_extension_lines_test() {
  let head =
    "example.org/log\n8\nbu681d2SBk0Ekm7yzjVYk+/xrrWWNNnfLe1BM7s8JsU=\n"
  let assert Ok(_) = checkpoint.parse_and_validate_body(head <> "ext-line\n")
  let assert Error(checkpoint.MalformedCheckpointBody) =
    checkpoint.parse_and_validate_body(head <> "\n")
}

pub fn split_view_compares_decoded_roots_test() {
  let r1 = tree.merkle_tree_hash([<<"a">>])
  let r2 = tree.merkle_tree_hash([<<"b">>])
  let same = checkpoint.CheckpointBody("o", 1, "x-not-the-canonical-text", r1)
  let other = checkpoint.CheckpointBody("o", 1, "y-not-the-canonical-text", r1)
  let assert Ok(Nil) = checkpoint.detect_split_view(same, other)
  let forked = checkpoint.CheckpointBody("o", 1, "x-not-the-canonical-text", r2)
  let assert Error(checkpoint.SplitViewEquivocation("o", 1)) =
    checkpoint.detect_split_view(same, forked)
}
