import tlog_rfc6962/checkpoint
import tlog_rfc6962/tree

pub fn readme_example_test() {
  let leaves = [<<"leaf-0">>, <<"leaf-1">>, <<"leaf-2">>]
  let root = tree.merkle_tree_hash(leaves)

  let assert Ok(proof) = tree.inclusion_proof(leaves, 1)
  let assert Ok(Nil) = tree.verify_inclusion(<<"leaf-1">>, 1, 3, proof, root)

  let old_root = tree.merkle_tree_hash([<<"leaf-0">>, <<"leaf-1">>])
  let assert Ok(consistency) = tree.consistency_proof(leaves, 2)
  let assert Ok(Nil) = tree.verify_consistency(2, 3, old_root, root, consistency)

  let assert Ok(body) = checkpoint.format_body("example.org/log", 3, root)
  let assert Ok(parsed) = checkpoint.parse_and_validate_body(body)
  assert parsed.tree_size == 3
}
