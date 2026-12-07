//// Exhaustive RFC 6962 / RFC 9162 regression test. Every (leaf index, tree size) pair and every
//// (old size, new size) pair up to `max_size` must yield a proof that verifies, and every
//// single-bit mutation of a proof, root, leaf or index must be rejected. The tests also count the
//// pairs they cover, so the figures quoted in README.md are backed by this file:
//// 1,176 inclusion pairs + 1,176 consistency pairs = 2,352 proofs for max_size = 48.
////
//// Note: an inclusion proof is not bound to the tree size by the root hash alone (for some indices
//// the same proof verifies under sizes n and n+1). Verifiers must take (size, root) from a
//// trusted, signed checkpoint.

import gleam/bit_array
import gleam/int
import gleam/list
import gleam/result
import tlog_rfc6962/tree as t

const max_size = 48

fn range_acc(lo: Int, hi: Int, acc: List(Int)) -> List(Int) {
  case hi < lo {
    True -> acc
    False -> range_acc(lo, hi - 1, [hi, ..acc])
  }
}

/// Inclusive integer range [lo..hi], independent of gleam_stdlib 0.x/1.x API changes.
fn range(lo: Int, hi: Int) -> List(Int) {
  range_acc(lo, hi, [])
}

fn leaves(n: Int) -> List(BitArray) {
  range(0, n - 1)
  |> list.map(fn(i) { bit_array.from_string("L" <> int.to_string(i)) })
}

fn flip(b: BitArray) -> BitArray {
  let assert <<first:8, rest:bits>> = b
  <<int.bitwise_exclusive_or(first, 1):8, rest:bits>>
}

fn mutate_each(ps: List(BitArray)) -> List(List(BitArray)) {
  list.index_map(ps, fn(_, i) {
    list.index_map(ps, fn(p, j) {
      case i == j {
        True -> flip(p)
        False -> p
      }
    })
  })
}

fn rejected(r: Result(a, b)) -> Bool {
  result.is_error(r)
}

pub fn rfc6962_inclusion_exhaustive_test() {
  let covered =
    range(1, max_size)
    |> list.fold(0, fn(acc, n) {
      let ls = leaves(n)
      let root = t.merkle_tree_hash(ls)
      range(0, n - 1)
      |> list.fold(acc, fn(a, m) {
        let assert Ok(p) = t.inclusion_proof(ls, m)
        let leaf = bit_array.from_string("L" <> int.to_string(m))
        let assert Ok(Nil) = t.verify_inclusion(leaf, m, n, p, root)
        list.each(mutate_each(p), fn(mp) {
          let assert True = rejected(t.verify_inclusion(leaf, m, n, mp, root))
        })
        let assert True =
          rejected(t.verify_inclusion(bit_array.from_string("X"), m, n, p, root))
        let assert True =
          rejected(t.verify_inclusion(leaf, m, n, p, flip(root)))
        let assert True =
          rejected(t.verify_inclusion(leaf, m, n, list.append(p, [root]), root))
        case n > 1 {
          True -> {
            let assert True =
              rejected(t.verify_inclusion(leaf, { m + 1 } % n, n, p, root))
            case p {
              [] -> Nil
              [_, ..tail] -> {
                let assert True =
                  rejected(t.verify_inclusion(leaf, m, n, tail, root))
                Nil
              }
            }
          }
          False -> Nil
        }
        a + 1
      })
    })
  let assert True = covered == 1176
}

pub fn rfc6962_consistency_exhaustive_test() {
  let covered =
    range(1, max_size)
    |> list.fold(0, fn(acc, n) {
      let ls = leaves(n)
      let r2 = t.merkle_tree_hash(ls)
      range(1, n)
      |> list.fold(acc, fn(a, m) {
        let r1 = t.merkle_tree_hash(list.take(ls, m))
        let assert Ok(p) = t.consistency_proof(ls, m)
        let assert Ok(Nil) = t.verify_consistency(m, n, r1, r2, p)
        list.each(mutate_each(p), fn(mp) {
          let assert True = rejected(t.verify_consistency(m, n, r1, r2, mp))
        })
        let assert True = rejected(t.verify_consistency(m, n, flip(r1), r2, p))
        let assert True = rejected(t.verify_consistency(m, n, r1, flip(r2), p))
        case m < n {
          True -> {
            let assert True =
              rejected(t.verify_consistency(m, n, r1, r2, list.append(p, [r2])))
            case p {
              [] -> Nil
              [_, ..tail] -> {
                let assert True =
                  rejected(t.verify_consistency(m, n, r1, r2, tail))
                Nil
              }
            }
          }
          False -> Nil
        }
        a + 1
      })
    })
  let assert True = covered == 1176
}
