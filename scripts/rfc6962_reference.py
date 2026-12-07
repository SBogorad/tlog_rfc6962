#!/usr/bin/env python3
"""Independent pure-Python RFC 6962 / RFC 9162 & C2SP reference verifier (zero assert, safe under -O)."""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def _h(data: bytes) -> bytes:
    return hashlib.sha256(data).digest()


def _require(cond: bool, msg: str) -> None:
    if not cond:
        raise SystemExit(f"REFERENCE_CHECK_FAIL: {msg}")


def _lp2(n: int) -> int:
    k = 1
    while (k << 1) < n:
        k <<= 1
    return k


def mth(leaves: list[bytes]) -> bytes:
    n = len(leaves)
    if n == 0:
        return _h(b"")
    if n == 1:
        return _h(b"\x00" + leaves[0])
    k = _lp2(n)
    return _h(b"\x01" + mth(leaves[:k]) + mth(leaves[k:]))


def verify_inclusion(leaf: bytes, m: int, n: int, proof: list[bytes], expected_root: bytes) -> bool:
    if n <= 0 or m < 0 or m >= n or len(expected_root) != 32:
        return False
    fn, sn, r = m, n - 1, _h(b"\x00" + leaf)
    for p in proof:
        if len(p) != 32 or sn == 0:
            return False
        if (fn & 1) or fn == sn:
            r = _h(b"\x01" + p + r)
            while not (fn & 1) and fn != 0:
                fn >>= 1
                sn >>= 1
        else:
            r = _h(b"\x01" + r + p)
        fn >>= 1
        sn >>= 1
    return sn == 0 and r == expected_root


def verify_consistency(m: int, n: int, first_root: bytes, second_root: bytes, proof: list[bytes]) -> bool:
    if m <= 0 or n < m or len(first_root) != 32 or len(second_root) != 32:
        return False
    if m == n:
        return len(proof) == 0 and first_root == second_root
    full = ([first_root] if (m & (m - 1)) == 0 else []) + proof
    if not full:
        return False
    fn, sn = m - 1, n - 1
    while fn & 1:
        fn >>= 1
        sn >>= 1
    fr = sr = full[0]
    if len(fr) != 32:
        return False
    for c in full[1:]:
        if len(c) != 32 or sn == 0:
            return False
        if (fn & 1) or fn == sn:
            fr = _h(b"\x01" + c + fr)
            sr = _h(b"\x01" + c + sr)
            while not (fn & 1) and fn != 0:
                fn >>= 1
                sn >>= 1
        else:
            sr = _h(b"\x01" + sr + c)
        fn >>= 1
        sn >>= 1
    return sn == 0 and fr == first_root and sr == second_root


def check_golden_vectors(path: Path) -> str:
    doc = json.loads(path.read_text(encoding="utf-8"))

    base_leaves = [s.encode("utf-8") for s in doc["leaves_utf8"]]
    for v in doc["mth_vectors"]:
        got = mth(base_leaves[: v["tree_size"]]).hex()
        _require(got == v["root_hex"], f"MTH mismatch {v['id']}: {got} != {v['root_hex']}")

    for v in doc["inclusion_vectors"]:
        proof = [bytes.fromhex(h) for h in v["proof_hex"]]
        ok = verify_inclusion(
            v["leaf_utf8"].encode("utf-8"),
            v["leaf_index"],
            v["tree_size"],
            proof,
            bytes.fromhex(v["root_hex"]),
        )
        _require(ok == v["expected_valid"], f"Inclusion mismatch {v['id']}")

    for v in doc["consistency_vectors"]:
        proof = [bytes.fromhex(h) for h in v["proof_hex"]]
        ok = verify_consistency(
            v["first_size"],
            v["second_size"],
            bytes.fromhex(v["first_root_hex"]),
            bytes.fromhex(v["second_root_hex"]),
            proof,
        )
        _require(ok == v["expected_valid"], f"Consistency mismatch {v['id']}")

    ct_roots = {
        1: "6e340b9cffb37a989ca544e6bb780a2c78901d3fb33738768511a30617afa01d",
        2: "fac54203e7cc696cf0dfcb42c92a1d9dbaf70ad9e621f4bd8d98662f00e3c125",
        3: "aeb6bcfe274b70a14fb067a5e5578264db0fa9b51af5e0ba159158f329e06e77",
        8: "5dc9da79a70659a9ad559cb701ded9a2ab9d823aad2f4960cfe370eff4604328",
    }
    ct_leaves = [b"", b"\x00", b"\x10", b"\x20\x21", b"\x30\x31", b"\x40\x41\x42\x43", bytes(range(0x50, 0x58)), bytes(range(0x60, 0x70))]
    for sz, exp_hex in ct_roots.items():
        got = mth(ct_leaves[:sz]).hex()
        _require(got == exp_hex, f"CT root mismatch n={sz}: {got} != {exp_hex}")

    neg_count = 0
    for v in doc.get("negative_vectors", []):
        proof = [bytes.fromhex(h) for h in v["proof_hex"]]
        if v["kind"] == "inclusion":
            ok = verify_inclusion(
                v["leaf_utf8"].encode("utf-8"),
                v["leaf_index"],
                v["tree_size"],
                proof,
                bytes.fromhex(v["root_hex"]),
            )
        else:
            ok = verify_consistency(
                v["first_size"],
                v["second_size"],
                bytes.fromhex(v["first_root_hex"]),
                bytes.fromhex(v["second_root_hex"]),
                proof,
            )
        _require(ok == v["expected_valid"], f"Negative vector mismatch {v['id']}")
        neg_count += 1

    c2sp_count = 0
    for v in doc.get("c2sp_checkpoint_vectors", []):
        if "note_body" in v and "note_body_sha256" in v:
            got_sha = _h(v["note_body"].encode("utf-8")).hex()
            _require(got_sha == v["note_body_sha256"], f"C2SP sha256 mismatch {v['id']}: {got_sha}")
        c2sp_count += 1

    return (
        f"mth={len(doc['mth_vectors'])} inclusion_valid={len(doc['inclusion_vectors'])} "
        f"consistency_valid={len(doc['consistency_vectors'])} ct_roots={len(ct_roots)} "
        f"negative={neg_count} c2sp={c2sp_count}"
    )


def main() -> int:
    ap = argparse.ArgumentParser(description="Independent pure-Python RFC 6962 / C2SP reference verifier")
    ap.add_argument("vectors", nargs="?", type=Path, default=ROOT / "golden_vectors" / "rfc6962_c2sp_v1.json")
    args = ap.parse_args()
    print("INDEPENDENT_REFERENCE_PASS " + check_golden_vectors(args.vectors))
    return 0


if __name__ == "__main__":
    sys.exit(main())
