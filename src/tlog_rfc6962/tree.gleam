//// RFC 6962 / RFC 9162 Binary Merkle Tree with O(log n) Inclusion and Consistency proofs.
//// Uses OTP :crypto SHA-256 via tlog_rfc6962_ffi (zero C/Rust NIFs).

import gleam/bit_array
import gleam/int
import gleam/list

@external(erlang, "tlog_rfc6962_ffi", "sha256_bytes")
@external(javascript, "./tree_ffi.mjs", "sha256_bytes")
fn sha256_bytes(data: BitArray) -> BitArray

/// Why a proof could not be generated or verified.
pub type TreeError {
  InvalidLeafIndex(index: Int, tree_size: Int)
  InvalidTreeSize(tree_size: Int)
  InvalidConsistencyRange(first_size: Int, second_size: Int)
  InvalidHashLength(actual_bytes: Int)
  ProofVerificationFailed
}

/// RFC 6962 Section 2.1: LeafHash = SHA-256(0x00 || leaf_bytes)
pub fn leaf_hash(leaf_bytes: BitArray) -> BitArray {
  sha256_bytes(<<0:8, leaf_bytes:bits>>)
}

/// RFC 6962 Section 2.1: NodeHash = SHA-256(0x01 || left || right)
pub fn node_hash(left: BitArray, right: BitArray) -> BitArray {
  sha256_bytes(<<1:8, left:bits, right:bits>>)
}

/// Largest power of two strictly less than n (for n >= 2).
fn largest_power_of_two_less_than(n: Int) -> Int {
  do_pow2(1, n)
}

fn do_pow2(k: Int, n: Int) -> Int {
  case k * 2 < n {
    True -> do_pow2(k * 2, n)
    False -> k
  }
}

/// RFC 6962 Section 2.1: Merkle Tree Hash MTH(D[0..n))
/// MTH({}) = SHA-256("")
/// MTH({d(0)}) = SHA-256(0x00 || d(0))
/// MTH(D[n]) = SHA-256(0x01 || MTH(D[0:k]) || MTH(D[k:n])), k = largest power of 2 < n
pub fn merkle_tree_hash(leaves: List(BitArray)) -> BitArray {
  let n = list.length(leaves)
  case n {
    0 -> sha256_bytes(<<>>)
    1 ->
      case leaves {
        [single] -> leaf_hash(single)
        _ -> sha256_bytes(<<>>)
      }
    _ -> {
      let k = largest_power_of_two_less_than(n)
      let left = list.take(leaves, k)
      let right = list.drop(leaves, k)
      node_hash(merkle_tree_hash(left), merkle_tree_hash(right))
    }
  }
}

/// RFC 6962 / RFC 9162 Section 2.1.3.1: Generate O(log n) inclusion proof for leaf_index.
pub fn inclusion_proof(
  leaves: List(BitArray),
  leaf_index: Int,
) -> Result(List(BitArray), TreeError) {
  let n = list.length(leaves)
  case leaf_index < 0 || leaf_index >= n {
    True -> Error(InvalidLeafIndex(leaf_index, n))
    False -> Ok(do_prove_inclusion(leaves, leaf_index, n))
  }
}

fn do_prove_inclusion(
  leaves: List(BitArray),
  m: Int,
  n: Int,
) -> List(BitArray) {
  case n <= 1 {
    True -> []
    False -> {
      let k = largest_power_of_two_less_than(n)
      let left = list.take(leaves, k)
      let right = list.drop(leaves, k)
      case m < k {
        True ->
          list.append(do_prove_inclusion(left, m, k), [merkle_tree_hash(right)])
        False ->
          list.append(do_prove_inclusion(right, m - k, n - k), [
            merkle_tree_hash(left),
          ])
      }
    }
  }
}

/// RFC 9162 Section 2.1.3.2: Iterative inclusion proof verifier.
pub fn verify_inclusion(
  leaf_bytes: BitArray,
  leaf_index: Int,
  tree_size: Int,
  proof: List(BitArray),
  expected_root: BitArray,
) -> Result(Nil, TreeError) {
  case tree_size <= 0 {
    True -> Error(InvalidTreeSize(tree_size))
    False ->
      case leaf_index < 0 || leaf_index >= tree_size {
        True -> Error(InvalidLeafIndex(leaf_index, tree_size))
        False ->
          case bit_array.byte_size(expected_root) == 32 {
            False ->
              Error(InvalidHashLength(bit_array.byte_size(expected_root)))
            True -> {
              let start_hash = leaf_hash(leaf_bytes)
              case
                verify_inclusion_loop(
                  leaf_index,
                  tree_size - 1,
                  start_hash,
                  proof,
                )
              {
                Ok(#(0, final_hash)) ->
                  case final_hash == expected_root {
                    True -> Ok(Nil)
                    False -> Error(ProofVerificationFailed)
                  }
                _ -> Error(ProofVerificationFailed)
              }
            }
          }
      }
  }
}

fn verify_inclusion_loop(
  fn_idx: Int,
  sn: Int,
  r: BitArray,
  proof: List(BitArray),
) -> Result(#(Int, BitArray), TreeError) {
  case proof {
    [] -> Ok(#(sn, r))
    [p, ..rest] ->
      case bit_array.byte_size(p) == 32 {
        False -> Error(InvalidHashLength(bit_array.byte_size(p)))
        True ->
          case sn == 0 {
            True -> Error(ProofVerificationFailed)
            False -> {
              let next_r = case
                int.bitwise_and(fn_idx, 1) == 1 || fn_idx == sn
              {
                True -> node_hash(p, r)
                False -> node_hash(r, p)
              }
              let #(next_fn, next_sn) = case
                int.bitwise_and(fn_idx, 1) == 1 || fn_idx == sn
              {
                True -> shift_right_until_lsb_or_zero(fn_idx, sn)
                False -> #(
                  int.bitwise_shift_right(fn_idx, 1),
                  int.bitwise_shift_right(sn, 1),
                )
              }
              verify_inclusion_loop(next_fn, next_sn, next_r, rest)
            }
          }
      }
  }
}

fn shift_while_even_and_nonzero(fn_idx: Int, sn: Int) -> #(Int, Int) {
  case int.bitwise_and(fn_idx, 1) == 0 && fn_idx != 0 {
    True ->
      shift_while_even_and_nonzero(
        int.bitwise_shift_right(fn_idx, 1),
        int.bitwise_shift_right(sn, 1),
      )
    False -> #(fn_idx, sn)
  }
}

fn shift_right_until_lsb_or_zero(fn_idx: Int, sn: Int) -> #(Int, Int) {
  let #(f1, s1) = shift_while_even_and_nonzero(fn_idx, sn)
  #(int.bitwise_shift_right(f1, 1), int.bitwise_shift_right(s1, 1))
}

/// RFC 6962 / RFC 9162 Section 2.1.4.1: Generate consistency proof from first_size to len(leaves).
pub fn consistency_proof(
  leaves: List(BitArray),
  first_size: Int,
) -> Result(List(BitArray), TreeError) {
  let second_size = list.length(leaves)
  case first_size <= 0 || second_size < first_size {
    True -> Error(InvalidConsistencyRange(first_size, second_size))
    False ->
      case first_size == second_size {
        True -> Ok([])
        False -> Ok(subproof(first_size, leaves, second_size, True))
      }
  }
}

fn subproof(
  m: Int,
  leaves: List(BitArray),
  n: Int,
  complete: Bool,
) -> List(BitArray) {
  case m == n {
    True ->
      case complete {
        True -> []
        False -> [merkle_tree_hash(leaves)]
      }
    False -> {
      let k = largest_power_of_two_less_than(n)
      let left = list.take(leaves, k)
      let right = list.drop(leaves, k)
      case m <= k {
        True ->
          list.append(subproof(m, left, k, complete), [merkle_tree_hash(right)])
        False ->
          list.append(subproof(m - k, right, n - k, False), [
            merkle_tree_hash(left),
          ])
      }
    }
  }
}

/// RFC 9162 Section 2.1.4.2: Iterative consistency proof verifier.
pub fn verify_consistency(
  first_size: Int,
  second_size: Int,
  first_root: BitArray,
  second_root: BitArray,
  proof: List(BitArray),
) -> Result(Nil, TreeError) {
  case
    bit_array.byte_size(first_root) == 32
    && bit_array.byte_size(second_root) == 32
  {
    False -> Error(InvalidHashLength(bit_array.byte_size(first_root)))
    True ->
      case first_size <= 0 || second_size < first_size {
        True -> Error(InvalidConsistencyRange(first_size, second_size))
        False ->
          case first_size == second_size {
            True ->
              case proof == [] && first_root == second_root {
                True -> Ok(Nil)
                False -> Error(ProofVerificationFailed)
              }
            False -> {
              let full_proof = case is_power_of_two(first_size) {
                True -> [first_root, ..proof]
                False -> proof
              }
              case full_proof {
                [] -> Error(ProofVerificationFailed)
                [first_p, ..rest_p] -> {
                  let #(fn_idx, sn) =
                    strip_common_trailing_ones(first_size - 1, second_size - 1)
                  case
                    verify_consistency_loop(
                      fn_idx,
                      sn,
                      first_p,
                      first_p,
                      rest_p,
                    )
                  {
                    Ok(#(0, fr, sr)) ->
                      case fr == first_root && sr == second_root {
                        True -> Ok(Nil)
                        False -> Error(ProofVerificationFailed)
                      }
                    _ -> Error(ProofVerificationFailed)
                  }
                }
              }
            }
          }
      }
  }
}

fn is_power_of_two(n: Int) -> Bool {
  n > 0 && int.bitwise_and(n, n - 1) == 0
}

fn strip_common_trailing_ones(fn_idx: Int, sn: Int) -> #(Int, Int) {
  case int.bitwise_and(fn_idx, 1) == 1 {
    True ->
      strip_common_trailing_ones(
        int.bitwise_shift_right(fn_idx, 1),
        int.bitwise_shift_right(sn, 1),
      )
    False -> #(fn_idx, sn)
  }
}

fn verify_consistency_loop(
  fn_idx: Int,
  sn: Int,
  fr: BitArray,
  sr: BitArray,
  proof: List(BitArray),
) -> Result(#(Int, BitArray, BitArray), TreeError) {
  case proof {
    [] -> Ok(#(sn, fr, sr))
    [c, ..rest] ->
      case bit_array.byte_size(c) == 32 {
        False -> Error(InvalidHashLength(bit_array.byte_size(c)))
        True ->
          case sn == 0 {
            True -> Error(ProofVerificationFailed)
            False -> {
              let #(next_fr, next_sr, next_fn, next_sn) = case
                int.bitwise_and(fn_idx, 1) == 1 || fn_idx == sn
              {
                True -> {
                  let fr2 = node_hash(c, fr)
                  let sr2 = node_hash(c, sr)
                  let #(f2, s2) = shift_right_until_lsb_or_zero(fn_idx, sn)
                  #(fr2, sr2, f2, s2)
                }
                False -> {
                  let sr2 = node_hash(sr, c)
                  #(
                    fr,
                    sr2,
                    int.bitwise_shift_right(fn_idx, 1),
                    int.bitwise_shift_right(sn, 1),
                  )
                }
              }
              verify_consistency_loop(next_fn, next_sn, next_fr, next_sr, rest)
            }
          }
      }
  }
}
