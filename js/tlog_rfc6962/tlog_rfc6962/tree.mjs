import * as $bit_array from "../../gleam_stdlib/gleam/bit_array.mjs";
import * as $int from "../../gleam_stdlib/gleam/int.mjs";
import * as $list from "../../gleam_stdlib/gleam/list.mjs";
import {
  Ok,
  Error,
  Empty as $Empty,
  List$Empty$const as $List$Empty$const,
  prepend as listPrepend,
  CustomType as $CustomType,
  isEqual,
  toBitArray,
} from "../gleam.mjs";
import { sha256_bytes } from "./tree_ffi.mjs";

export class InvalidLeafIndex extends $CustomType {
  constructor(index, tree_size) {
    super();
    this.index = index;
    this.tree_size = tree_size;
  }
}
export const TreeError$InvalidLeafIndex = (index, tree_size) =>
  new InvalidLeafIndex(index, tree_size);
export const TreeError$isInvalidLeafIndex = (value) =>
  value instanceof InvalidLeafIndex;
export const TreeError$InvalidLeafIndex$index = (value) => value.index;
export const TreeError$InvalidLeafIndex$0 = (value) => value.index;
export const TreeError$InvalidLeafIndex$tree_size = (value) => value.tree_size;
export const TreeError$InvalidLeafIndex$1 = (value) => value.tree_size;

export class InvalidTreeSize extends $CustomType {
  constructor(tree_size) {
    super();
    this.tree_size = tree_size;
  }
}
export const TreeError$InvalidTreeSize = (tree_size) =>
  new InvalidTreeSize(tree_size);
export const TreeError$isInvalidTreeSize = (value) =>
  value instanceof InvalidTreeSize;
export const TreeError$InvalidTreeSize$tree_size = (value) => value.tree_size;
export const TreeError$InvalidTreeSize$0 = (value) => value.tree_size;

export class InvalidConsistencyRange extends $CustomType {
  constructor(first_size, second_size) {
    super();
    this.first_size = first_size;
    this.second_size = second_size;
  }
}
export const TreeError$InvalidConsistencyRange = (first_size, second_size) =>
  new InvalidConsistencyRange(first_size, second_size);
export const TreeError$isInvalidConsistencyRange = (value) =>
  value instanceof InvalidConsistencyRange;
export const TreeError$InvalidConsistencyRange$first_size = (value) =>
  value.first_size;
export const TreeError$InvalidConsistencyRange$0 = (value) => value.first_size;
export const TreeError$InvalidConsistencyRange$second_size = (value) =>
  value.second_size;
export const TreeError$InvalidConsistencyRange$1 = (value) => value.second_size;

export class InvalidHashLength extends $CustomType {
  constructor(actual_bytes) {
    super();
    this.actual_bytes = actual_bytes;
  }
}
export const TreeError$InvalidHashLength = (actual_bytes) =>
  new InvalidHashLength(actual_bytes);
export const TreeError$isInvalidHashLength = (value) =>
  value instanceof InvalidHashLength;
export const TreeError$InvalidHashLength$actual_bytes = (value) =>
  value.actual_bytes;
export const TreeError$InvalidHashLength$0 = (value) => value.actual_bytes;

export class ProofVerificationFailed extends $CustomType {}
export const TreeError$ProofVerificationFailed$const =
  new ProofVerificationFailed();
export const TreeError$ProofVerificationFailed = () =>
  TreeError$ProofVerificationFailed$const;
export const TreeError$isProofVerificationFailed = (value) =>
  value instanceof ProofVerificationFailed;

/**
 * RFC 6962 Section 2.1: LeafHash = SHA-256(0x00 || leaf_bytes)
 */
export function leaf_hash(leaf_bytes) {
  return sha256_bytes(toBitArray([0, leaf_bytes]));
}

/**
 * RFC 6962 Section 2.1: NodeHash = SHA-256(0x01 || left || right)
 */
export function node_hash(left, right) {
  return sha256_bytes(toBitArray([1, left, right]));
}

function do_pow2(loop$k, loop$n) {
  while (true) {
    let k = loop$k;
    let n = loop$n;
    let $ = k * 2 < n;
    if ($) {
      loop$k = k * 2;
      loop$n = n;
    } else {
      return k;
    }
  }
}

/**
 * Largest power of two strictly less than n (for n >= 2).
 * 
 * @ignore
 */
function largest_power_of_two_less_than(n) {
  return do_pow2(1, n);
}

/**
 * RFC 6962 Section 2.1: Merkle Tree Hash MTH(D[0..n))
 * MTH({}) = SHA-256("")
 * MTH({d(0)}) = SHA-256(0x00 || d(0))
 * MTH(D[n]) = SHA-256(0x01 || MTH(D[0:k]) || MTH(D[k:n])), k = largest power of 2 < n
 */
export function merkle_tree_hash(leaves) {
  let n = $list.length(leaves);
  if (n === 0) {
    return sha256_bytes(toBitArray([]));
  } else if (n === 1) {
    if (leaves instanceof $Empty) {
      return sha256_bytes(toBitArray([]));
    } else if (leaves.tail instanceof $Empty) {
      let single = leaves.head;
      return leaf_hash(single);
    } else {
      return sha256_bytes(toBitArray([]));
    }
  } else {
    let k = largest_power_of_two_less_than(n);
    let left = $list.take(leaves, k);
    let right = $list.drop(leaves, k);
    return node_hash(merkle_tree_hash(left), merkle_tree_hash(right));
  }
}

function do_prove_inclusion(leaves, m, n) {
  let $ = n <= 1;
  if ($) {
    return $List$Empty$const;
  } else {
    let k = largest_power_of_two_less_than(n);
    let left = $list.take(leaves, k);
    let right = $list.drop(leaves, k);
    let $1 = m < k;
    if ($1) {
      return $list.append(
        do_prove_inclusion(left, m, k),
        listPrepend(merkle_tree_hash(right), $List$Empty$const),
      );
    } else {
      return $list.append(
        do_prove_inclusion(right, m - k, n - k),
        listPrepend(merkle_tree_hash(left), $List$Empty$const),
      );
    }
  }
}

/**
 * RFC 6962 / RFC 9162 Section 2.1.3.1: Generate O(log n) inclusion proof for leaf_index.
 */
export function inclusion_proof(leaves, leaf_index) {
  let n = $list.length(leaves);
  let $ = (leaf_index < 0) || (leaf_index >= n);
  if ($) {
    return new Error(new InvalidLeafIndex(leaf_index, n));
  } else {
    return new Ok(do_prove_inclusion(leaves, leaf_index, n));
  }
}

function shift_while_even_and_nonzero(loop$fn_idx, loop$sn) {
  while (true) {
    let fn_idx = loop$fn_idx;
    let sn = loop$sn;
    let $ = ($int.bitwise_and(fn_idx, 1) === 0) && (fn_idx !== 0);
    if ($) {
      loop$fn_idx = $int.bitwise_shift_right(fn_idx, 1);
      loop$sn = $int.bitwise_shift_right(sn, 1);
    } else {
      return [fn_idx, sn];
    }
  }
}

function shift_right_until_lsb_or_zero(fn_idx, sn) {
  let $ = shift_while_even_and_nonzero(fn_idx, sn);
  let f1 = $[0];
  let s1 = $[1];
  return [$int.bitwise_shift_right(f1, 1), $int.bitwise_shift_right(s1, 1)];
}

function verify_inclusion_loop(loop$fn_idx, loop$sn, loop$r, loop$proof) {
  while (true) {
    let fn_idx = loop$fn_idx;
    let sn = loop$sn;
    let r = loop$r;
    let proof = loop$proof;
    if (proof instanceof $Empty) {
      return new Ok([sn, r]);
    } else {
      let p = proof.head;
      let rest = proof.tail;
      let $ = $bit_array.byte_size(p) === 32;
      if ($) {
        let $1 = sn === 0;
        if ($1) {
          return new Error(TreeError$ProofVerificationFailed$const);
        } else {
          let _block;
          let $2 = ($int.bitwise_and(fn_idx, 1) === 1) || (fn_idx === sn);
          if ($2) {
            _block = node_hash(p, r);
          } else {
            _block = node_hash(r, p);
          }
          let next_r = _block;
          let _block$1;
          let $4 = ($int.bitwise_and(fn_idx, 1) === 1) || (fn_idx === sn);
          if ($4) {
            _block$1 = shift_right_until_lsb_or_zero(fn_idx, sn);
          } else {
            _block$1 = [
              $int.bitwise_shift_right(fn_idx, 1),
              $int.bitwise_shift_right(sn, 1),
            ];
          }
          let $3 = _block$1;
          let next_fn = $3[0];
          let next_sn = $3[1];
          loop$fn_idx = next_fn;
          loop$sn = next_sn;
          loop$r = next_r;
          loop$proof = rest;
        }
      } else {
        return new Error(new InvalidHashLength($bit_array.byte_size(p)));
      }
    }
  }
}

/**
 * RFC 9162 Section 2.1.3.2: Iterative inclusion proof verifier.
 */
export function verify_inclusion(
  leaf_bytes,
  leaf_index,
  tree_size,
  proof,
  expected_root
) {
  let $ = tree_size <= 0;
  if ($) {
    return new Error(new InvalidTreeSize(tree_size));
  } else {
    let $1 = (leaf_index < 0) || (leaf_index >= tree_size);
    if ($1) {
      return new Error(new InvalidLeafIndex(leaf_index, tree_size));
    } else {
      let $2 = $bit_array.byte_size(expected_root) === 32;
      if ($2) {
        let start_hash = leaf_hash(leaf_bytes);
        let $3 = verify_inclusion_loop(
          leaf_index,
          tree_size - 1,
          start_hash,
          proof,
        );
        if ($3 instanceof Ok && $3[0][0] === 0) {
          let final_hash = $3[0][1];
          let $4 = isEqual(final_hash, expected_root);
          if ($4) {
            return new Ok(undefined);
          } else {
            return new Error(TreeError$ProofVerificationFailed$const);
          }
        } else {
          return new Error(TreeError$ProofVerificationFailed$const);
        }
      } else {
        return new Error(
          new InvalidHashLength($bit_array.byte_size(expected_root)),
        );
      }
    }
  }
}

function subproof(m, leaves, n, complete) {
  let $ = m === n;
  if ($) {
    if (complete) {
      return $List$Empty$const;
    } else {
      return listPrepend(merkle_tree_hash(leaves), $List$Empty$const);
    }
  } else {
    let k = largest_power_of_two_less_than(n);
    let left = $list.take(leaves, k);
    let right = $list.drop(leaves, k);
    let $1 = m <= k;
    if ($1) {
      return $list.append(
        subproof(m, left, k, complete),
        listPrepend(merkle_tree_hash(right), $List$Empty$const),
      );
    } else {
      return $list.append(
        subproof(m - k, right, n - k, false),
        listPrepend(merkle_tree_hash(left), $List$Empty$const),
      );
    }
  }
}

/**
 * RFC 6962 / RFC 9162 Section 2.1.4.1: Generate consistency proof from first_size to len(leaves).
 */
export function consistency_proof(leaves, first_size) {
  let second_size = $list.length(leaves);
  let $ = (first_size <= 0) || (second_size < first_size);
  if ($) {
    return new Error(new InvalidConsistencyRange(first_size, second_size));
  } else {
    let $1 = first_size === second_size;
    if ($1) {
      return new Ok($List$Empty$const);
    } else {
      return new Ok(subproof(first_size, leaves, second_size, true));
    }
  }
}

function verify_consistency_loop(
  loop$fn_idx,
  loop$sn,
  loop$fr,
  loop$sr,
  loop$proof
) {
  while (true) {
    let fn_idx = loop$fn_idx;
    let sn = loop$sn;
    let fr = loop$fr;
    let sr = loop$sr;
    let proof = loop$proof;
    if (proof instanceof $Empty) {
      return new Ok([sn, fr, sr]);
    } else {
      let c = proof.head;
      let rest = proof.tail;
      let $ = $bit_array.byte_size(c) === 32;
      if ($) {
        let $1 = sn === 0;
        if ($1) {
          return new Error(TreeError$ProofVerificationFailed$const);
        } else {
          let _block;
          let $3 = ($int.bitwise_and(fn_idx, 1) === 1) || (fn_idx === sn);
          if ($3) {
            let fr2 = node_hash(c, fr);
            let sr2 = node_hash(c, sr);
            let $4 = shift_right_until_lsb_or_zero(fn_idx, sn);
            let f2 = $4[0];
            let s2 = $4[1];
            _block = [fr2, sr2, f2, s2];
          } else {
            let sr2 = node_hash(sr, c);
            _block = [
              fr,
              sr2,
              $int.bitwise_shift_right(fn_idx, 1),
              $int.bitwise_shift_right(sn, 1),
            ];
          }
          let $2 = _block;
          let next_fr = $2[0];
          let next_sr = $2[1];
          let next_fn = $2[2];
          let next_sn = $2[3];
          loop$fn_idx = next_fn;
          loop$sn = next_sn;
          loop$fr = next_fr;
          loop$sr = next_sr;
          loop$proof = rest;
        }
      } else {
        return new Error(new InvalidHashLength($bit_array.byte_size(c)));
      }
    }
  }
}

function strip_common_trailing_ones(loop$fn_idx, loop$sn) {
  while (true) {
    let fn_idx = loop$fn_idx;
    let sn = loop$sn;
    let $ = $int.bitwise_and(fn_idx, 1) === 1;
    if ($) {
      loop$fn_idx = $int.bitwise_shift_right(fn_idx, 1);
      loop$sn = $int.bitwise_shift_right(sn, 1);
    } else {
      return [fn_idx, sn];
    }
  }
}

function is_power_of_two(n) {
  return (n > 0) && ($int.bitwise_and(n, n - 1) === 0);
}

/**
 * RFC 9162 Section 2.1.4.2: Iterative consistency proof verifier.
 */
export function verify_consistency(
  first_size,
  second_size,
  first_root,
  second_root,
  proof
) {
  let $ = ($bit_array.byte_size(first_root) === 32) && ($bit_array.byte_size(
    second_root,
  ) === 32);
  if ($) {
    let $1 = (first_size <= 0) || (second_size < first_size);
    if ($1) {
      return new Error(new InvalidConsistencyRange(first_size, second_size));
    } else {
      let $2 = first_size === second_size;
      if ($2) {
        let $3 = (proof instanceof $Empty) && (isEqual(first_root, second_root));
        if ($3) {
          return new Ok(undefined);
        } else {
          return new Error(TreeError$ProofVerificationFailed$const);
        }
      } else {
        let _block;
        let $3 = is_power_of_two(first_size);
        if ($3) {
          _block = listPrepend(first_root, proof);
        } else {
          _block = proof;
        }
        let full_proof = _block;
        if (full_proof instanceof $Empty) {
          return new Error(TreeError$ProofVerificationFailed$const);
        } else {
          let first_p = full_proof.head;
          let rest_p = full_proof.tail;
          let $4 = strip_common_trailing_ones(first_size - 1, second_size - 1);
          let fn_idx = $4[0];
          let sn = $4[1];
          let $5 = verify_consistency_loop(fn_idx, sn, first_p, first_p, rest_p);
          if ($5 instanceof Ok && $5[0][0] === 0) {
            let fr = $5[0][1];
            let sr = $5[0][2];
            let $6 = (isEqual(fr, first_root)) && (isEqual(sr, second_root));
            if ($6) {
              return new Ok(undefined);
            } else {
              return new Error(TreeError$ProofVerificationFailed$const);
            }
          } else {
            return new Error(TreeError$ProofVerificationFailed$const);
          }
        }
      }
    }
  } else {
    return new Error(new InvalidHashLength($bit_array.byte_size(first_root)));
  }
}
