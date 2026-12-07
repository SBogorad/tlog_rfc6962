-module(gleam@pair).
-compile([no_auto_import, nowarn_ignored, nowarn_unused_vars, nowarn_unused_function, nowarn_nomatch, inline]).
-export([first/1, second/1, swap/1, map_first/2, map_second/2, new/2]).

-spec first({CHY, any()}) -> CHY.
-doc(~" Returns the first element in a pair.

 ## Examples

 ```gleam
 assert pair.first(#(1, 2)) == 1
 ```
").
first(Pair) ->
    {A, _} = Pair,
    A.

-spec second({any(), CIB}) -> CIB.
-doc(~" Returns the second element in a pair.

 ## Examples

 ```gleam
 assert pair.second(#(1, 2)) == 2
 ```
").
second(Pair) ->
    {_, A} = Pair,
    A.

-spec swap({CIC, CID}) -> {CID, CIC}.
-doc(~" Returns a new pair with the elements swapped.

 ## Examples

 ```gleam
 assert pair.swap(#(1, 2)) == #(2, 1)
 ```
").
swap(Pair) ->
    {A, B} = Pair,
    {B, A}.

-spec map_first({CIE, CIF}, fun((CIE) -> CIG)) -> {CIG, CIF}.
-doc(~" Returns a new pair with the first element having had `with` applied to
 it.

 ## Examples

 ```gleam
 assert #(1, 2) |> pair.map_first(fn(n) { n * 2 }) == #(2, 2)
 ```
").
map_first(Pair, Fun) ->
    {A, B} = Pair,
    {Fun(A), B}.

-spec map_second({CIH, CII}, fun((CII) -> CIJ)) -> {CIH, CIJ}.
-doc(~" Returns a new pair with the second element having had `with` applied to
 it.

 ## Examples

 ```gleam
 assert #(1, 2) |> pair.map_second(fn(n) { n * 2 }) == #(1, 4)
 ```
").
map_second(Pair, Fun) ->
    {A, B} = Pair,
    {A, Fun(B)}.

-spec new(CIK, CIL) -> {CIK, CIL}.
-doc(~" Returns a new pair with the given elements. This can also be done using the dedicated
 syntax instead: `new(1, 2) == #(1, 2)`.

 ## Examples

 ```gleam
 assert pair.new(1, 2) == #(1, 2)
 ```
").
new(First, Second) ->
    {First, Second}.

