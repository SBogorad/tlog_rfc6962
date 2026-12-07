-module(tlog_rfc6962_ffi).
-export([
    sha256_bytes/1,
    base64_encode/1,
    base64_decode_strict/1,
    ed25519_generate_keypair/0,
    ed25519_sign/2,
    ed25519_verify/3
]).

sha256_bytes(Data) when is_binary(Data) ->
    crypto:hash(sha256, Data).

base64_encode(Data) when is_binary(Data) ->
    base64:encode(Data).

base64_decode_strict(B64Bin) when is_binary(B64Bin) ->
    try
        Decoded = base64:decode(B64Bin),
        case base64:encode(Decoded) =:= B64Bin of
            true -> {ok, Decoded};
            false -> {error, <<"non_canonical_base64">>}
        end
    catch
        _:_ -> {error, <<"invalid_base64">>}
    end.

ed25519_generate_keypair() ->
    crypto:generate_key(eddsa, ed25519).

ed25519_sign(Msg, PrivKey) when is_binary(Msg), byte_size(PrivKey) =:= 32 ->
    crypto:sign(eddsa, none, Msg, [PrivKey, ed25519]);
ed25519_sign(_, _) ->
    erlang:error(bad_ed25519_private_key).

ed25519_verify(Msg, Sig, PubKey)
  when is_binary(Msg), byte_size(Sig) =:= 64, byte_size(PubKey) =:= 32 ->
    try
        crypto:verify(eddsa, none, Msg, Sig, [PubKey, ed25519])
    catch
        _:_ -> false
    end;
ed25519_verify(_, _, _) ->
    false.
