import {
  Ok,
  Error,
  Empty as $Empty,
  List$Empty$const as $List$Empty$const,
  prepend as listPrepend,
  CustomType as $CustomType,
} from "../../gleam.mjs";
import * as $bit_array from "../../gleam/bit_array.mjs";
import * as $dict from "../../gleam/dict.mjs";
import * as $dynamic from "../../gleam/dynamic.mjs";
import * as $list from "../../gleam/list.mjs";
import * as $option from "../../gleam/option.mjs";
import {
  key_to_string,
  decode_list,
  lookup_field,
  decode_bit_array,
  is_string,
  is_bool,
  is_int,
  is_float,
  decode_dict,
  is_null,
} from "../../gleam_stdlib.mjs";
import { identity as unsafe_cast_from_dynamic } from "./decode.mjs";

export class DecodeError extends $CustomType {
  constructor(expected, found, path) {
    super();
    this.expected = expected;
    this.found = found;
    this.path = path;
  }
}
export const DecodeError$DecodeError = (expected, found, path) =>
  new DecodeError(expected, found, path);
export const DecodeError$isDecodeError = (value) =>
  value instanceof DecodeError;
export const DecodeError$DecodeError$expected = (value) => value.expected;
export const DecodeError$DecodeError$0 = (value) => value.expected;
export const DecodeError$DecodeError$found = (value) => value.found;
export const DecodeError$DecodeError$1 = (value) => value.found;
export const DecodeError$DecodeError$path = (value) => value.path;
export const DecodeError$DecodeError$2 = (value) => value.path;

class Decoder extends $CustomType {
  constructor(function$) {
    super();
    this.function = function$;
  }
}

/**
 * The value could be indexed and the key could be found
 */
export class Found extends $CustomType {
  constructor(value) {
    super();
    this.value = value;
  }
}
export const Lookup$Found = (value) => new Found(value);
export const Lookup$isFound = (value) => value instanceof Found;
export const Lookup$Found$value = (value) => value.value;
export const Lookup$Found$0 = (value) => value.value;

/**
 * The value could be indexed, but the key was missing
 */
export class Missing extends $CustomType {}
export const Lookup$Missing$const = new Missing();
export const Lookup$Missing = () => Lookup$Missing$const;
export const Lookup$isMissing = (value) => value instanceof Missing;

/**
 * The value cannot be indexed with an integer
 */
export class InvalidIndex extends $CustomType {}
export const Lookup$InvalidIndex$const = new InvalidIndex();
export const Lookup$InvalidIndex = () => Lookup$InvalidIndex$const;
export const Lookup$isInvalidIndex = (value) => value instanceof InvalidIndex;

/**
 * the value cannot be indexed with some other type of key
 */
export class InvalidKey extends $CustomType {}
export const Lookup$InvalidKey$const = new InvalidKey();
export const Lookup$InvalidKey = () => Lookup$InvalidKey$const;
export const Lookup$isInvalidKey = (value) => value instanceof InvalidKey;

/**
 * A decoder that decodes `Dynamic` values. This decoder never returns an error.
 *
 * ## Examples
 *
 * ```gleam
 * let result = decode.run(dynamic.float(3.14), decode.dynamic)
 * assert result == Ok(dynamic.float(3.14))
 * ```
 */
export const dynamic = /* @__PURE__ */ new Decoder(decode_dynamic);

/**
 * A decoder that decodes `BitArray` values.
 *
 * ## Examples
 *
 * ```gleam
 * let result = decode.run(dynamic.bit_array(<<5, 7>>), decode.bit_array)
 * assert result == Ok(<<5, 7>>)
 * ```
 */
export const bit_array = /* @__PURE__ */ new Decoder(decode_bit_array);

/**
 * A decoder that decodes `String` values.
 *
 * ## Examples
 *
 * ```gleam
 * let result = decode.run(dynamic.string("Hello!"), decode.string)
 * assert result == Ok("Hello!")
 * ```
 */
export const string = /* @__PURE__ */ new Decoder(decode_string);

/**
 * A decoder that decodes `Bool` values.
 *
 * ## Examples
 *
 * ```gleam
 * let result = decode.run(dynamic.bool(True), decode.bool)
 * assert result == Ok(True)
 * ```
 */
export const bool = /* @__PURE__ */ new Decoder(decode_bool);

/**
 * A decoder that decodes `Int` values.
 *
 * This will not coerse float values into int values, so on platforms with
 * distinct runtime int and float types (Erlang, not JavaScript) it will fail,
 * even if the float is a whole number (e.g. 1.0).
 *
 * If you want to decode both ints and floats you may want to use the `one_of`
 * function.
 *
 * ## Examples
 *
 * ```gleam
 * let result = decode.run(dynamic.int(147), decode.int)
 * assert result == Ok(147)
 * ```
 */
export const int = /* @__PURE__ */ new Decoder(decode_int);

/**
 * A decoder that decodes `Float` values.
 *
 * This will not coerse int values into float values, so on platforms with
 * distinct runtime int and float types (Erlang, not JavaScript) it will fail
 * for ints. One time this may happen is when decoding JSON data.
 *
 * If you want to decode both ints and floats you may want to use the `one_of`
 * function.
 *
 * ## Examples
 *
 * ```gleam
 * let result = decode.run(dynamic.float(3.14), decode.float)
 * assert result == Ok(3.14)
 * ```
 */
export const float = /* @__PURE__ */ new Decoder(decode_float);

function prefix_errors(key, errors) {
  let key$1 = key_to_string(key);
  return $list.map(
    errors,
    (error) => {
      return new DecodeError(
        error.expected,
        error.found,
        listPrepend(key$1, error.path),
      );
    },
  );
}

/**
 * A decoder that decodes lists where all elements are decoded with a given
 * decoder.
 *
 * ## Examples
 *
 * ```gleam
 * let result =
 *   [1, 2, 3]
 *   |> list.map(dynamic.int)
 *   |> dynamic.list
 *   |> decode.run(decode.list(of: decode.int))
 * assert result == Ok([1, 2, 3])
 * ```
 */
export function list(inner) {
  let decode_element = inner.function;
  return new Decoder(
    (data) => { return decode_list(data, decode_element, prefix_errors); },
  );
}

function continue_with_errors(next, data, field, earlier) {
  let $ = next(field).function(data);
  let $1 = $[1];
  if ($1 instanceof $Empty) {
    let value = $[0];
    return [value, earlier];
  } else {
    let value = $[0];
    let later = $1;
    return [value, $list.append(earlier, later)];
  }
}

function decode_dynamic(data) {
  return [data, $List$Empty$const];
}

/**
 * Construct a decode error for some unexpected dynamic data.
 */
export function decode_error(expected, found) {
  return listPrepend(
    new DecodeError(expected, $dynamic.classify(found), $List$Empty$const),
    $List$Empty$const,
  );
}

function missing_field_error(key) {
  return listPrepend(
    new DecodeError(
      "Field",
      "Nothing",
      listPrepend(key_to_string(key), $List$Empty$const),
    ),
    $List$Empty$const,
  );
}

/**
 * A decoder that decodes a value that is nested within other values. For
 * example, decoding a value that is within some deeply nested JSON objects.
 *
 * This function will index into dictionaries with any key type, and if the key is
 * an int then it'll also index into Erlang tuples and JavaScript arrays, and
 * the first eight elements of Gleam lists.
 *
 * ## Examples
 *
 * ```gleam
 * let decoder = decode.at(["one", "two"], decode.int)
 *
 * let data =
 *   dynamic.properties([
 *     #(
 *       dynamic.string("one"),
 *       dynamic.properties([
 *         #(dynamic.string("two"), dynamic.int(1000)),
 *       ]),
 *     ),
 *   ])
 *
 * assert decode.run(data, decoder) == Ok(1000)
 * ```
 *
 * ```gleam
 * assert dynamic.nil()
 *   |> decode.run(decode.optional(decode.int))
 *   == Ok(option.None)
 * ```
 */
export function at(path, inner) {
  let decode_inner = inner.function;
  let step = (inner, key) => {
    return (data) => {
      let $ = lookup_field(data, key);
      if ($ instanceof Found) {
        let child = $.value;
        let $1 = inner(child);
        let $2 = $1[1];
        if ($2 instanceof $Empty) {
          return $1;
        } else {
          let value = $1[0];
          let errors = $2;
          return [value, prefix_errors(key, errors)];
        }
      } else if ($ instanceof Missing) {
        return [decode_inner(data)[0], missing_field_error(key)];
      } else if ($ instanceof InvalidIndex) {
        return [decode_inner(data)[0], decode_error("Indexable", data)];
      } else {
        return [decode_inner(data)[0], decode_error("Dict", data)];
      }
    };
  };
  return new Decoder($list.fold_right(path, decode_inner, step));
}

/**
 * The same as [`field`](#field), except taking a path to the value rather
 * than a field name.
 *
 * This function will index into dictionaries with any key type, and if the key is
 * an int then it'll also index into Erlang tuples and JavaScript arrays, and
 * the first eight elements of Gleam lists.
 *
 * ## Examples
 *
 * ```gleam
 * let data =
 *   dynamic.properties([
 *     #(
 *       dynamic.string("data"),
 *       dynamic.properties([
 *         #(dynamic.string("email"), dynamic.string("lucy@example.com")),
 *         #(dynamic.string("name"), dynamic.string("Lucy")),
 *       ]),
 *     ),
 *   ])
 *
 * let decoder = {
 *   use name <- decode.subfield(["data", "name"], decode.string)
 *   use email <- decode.subfield(["data", "email"], decode.string)
 *   decode.success(SignUp(name: name, email: email))
 * }
 * let result = decode.run(data, decoder)
 * assert result == Ok(SignUp(name: "Lucy", email: "lucy@example.com"))
 * ```
 */
export function subfield(field_path, field_decoder, next) {
  let inner_decoder = at(field_path, field_decoder);
  let decode_inner = inner_decoder.function;
  return new Decoder(
    (data) => {
      let $ = decode_inner(data);
      let $1 = $[1];
      if ($1 instanceof $Empty) {
        let value = $[0];
        return next(value).function(data);
      } else {
        let value = $[0];
        let errors = $1;
        return continue_with_errors(next, data, value, errors);
      }
    },
  );
}

/**
 * Run a decoder on a `Dynamic` value, decoding the value if it is of the
 * desired type, or returning errors.
 *
 * ## Examples
 *
 * ```gleam
 * let decoder = {
 *   use name <- decode.field("name", decode.string)
 *   use email <- decode.field("email", decode.string)
 *   decode.success(SignUp(name: name, email: email))
 * }
 *
 * decode.run(data, decoder)
 * ```
 */
export function run(data, decoder) {
  let $ = decoder.function(data);
  let maybe_invalid_data = $[0];
  let errors = $[1];
  if (errors instanceof $Empty) {
    return new Ok(maybe_invalid_data);
  } else {
    return new Error(errors);
  }
}

/**
 * Finalise a decoder having successfully extracted a value.
 *
 * ## Examples
 *
 * ```gleam
 * let data =
 *   dynamic.properties([
 *     #(dynamic.string("email"), dynamic.string("lucy@example.com")),
 *     #(dynamic.string("name"), dynamic.string("Lucy")),
 *   ])
 *
 * let decoder = {
 *   use name <- decode.field("name", string)
 *   use email <- decode.field("email", string)
 *   decode.success(SignUp(name: name, email: email))
 * }
 *
 * let result = decode.run(data, decoder)
 * assert result == Ok(SignUp(name: "Lucy", email: "lucy@example.com"))
 * ```
 */
export function success(data) {
  return new Decoder((_) => { return [data, $List$Empty$const]; });
}

/**
 * Run a decoder on a field of a `Dynamic` value, decoding the value if it is
 * of the desired type, or returning errors. An error is returned if there is
 * no field for the specified key.
 *
 * This function will index into dictionaries with any key type, and if the key is
 * an int then it'll also index into Erlang tuples and JavaScript arrays, and
 * the first eight elements of Gleam lists.
 *
 * ## Examples
 *
 * ```gleam
 * let data =
 *   dynamic.properties([
 *     #(dynamic.string("email"), dynamic.string("lucy@example.com")),
 *     #(dynamic.string("name"), dynamic.string("Lucy")),
 *   ])
 *
 * let decoder = {
 *   use name <- decode.field("name", string)
 *   use email <- decode.field("email", string)
 *   decode.success(SignUp(name: name, email: email))
 * }
 *
 * let result = decode.run(data, decoder)
 * assert result == Ok(SignUp(name: "Lucy", email: "lucy@example.com"))
 * ```
 *
 * If you wish to decode a value that is more deeply nested within the dynamic
 * data, see [`subfield`](#subfield) and [`at`](#at).
 *
 * If you wish to return a default in the event that a field is not present,
 * see [`optional_field`](#optional_field) and / [`optionally_at`](#optionally_at).
 */
export function field(field_name, field_decoder, next) {
  let decode_field = field_decoder.function;
  return new Decoder(
    (data) => {
      let lookup_error = (errors) => {
        let $ = decode_field(data);
        let placeholder = $[0];
        return continue_with_errors(next, data, placeholder, errors);
      };
      let $ = lookup_field(data, field_name);
      if ($ instanceof Found) {
        let child = $.value;
        let $1 = decode_field(child);
        let $2 = $1[1];
        if ($2 instanceof $Empty) {
          let value = $1[0];
          return next(value).function(data);
        } else {
          let value = $1[0];
          let errors = $2;
          let errors$1 = prefix_errors(field_name, errors);
          return continue_with_errors(next, data, value, errors$1);
        }
      } else if ($ instanceof Missing) {
        return lookup_error(missing_field_error(field_name));
      } else if ($ instanceof InvalidIndex) {
        return lookup_error(decode_error("Indexable", data));
      } else {
        return lookup_error(decode_error("Dict", data));
      }
    },
  );
}

function optional_step(data, key, default$, inner) {
  let $ = lookup_field(data, key);
  if ($ instanceof Found) {
    let child = $.value;
    let $1 = inner(child);
    let $2 = $1[1];
    if ($2 instanceof $Empty) {
      return $1;
    } else {
      let value = $1[0];
      let errors = $2;
      return [value, prefix_errors(key, errors)];
    }
  } else if ($ instanceof Missing) {
    return [default$, $List$Empty$const];
  } else if ($ instanceof InvalidIndex) {
    return [default$, decode_error("Indexable", data)];
  } else {
    return [default$, decode_error("Dict", data)];
  }
}

/**
 * Run a decoder on a field of a `Dynamic` value, decoding the value if it is
 * of the desired type, or returning errors. The given default value is
 * returned if there is no field for the specified key.
 *
 * This function will index into dictionaries with any key type, and if the key is
 * an int then it'll also index into Erlang tuples and JavaScript arrays, and
 * the first eight elements of Gleam lists.
 *
 * ## Examples
 *
 * ```gleam
 * let data =
 *   dynamic.properties([
 *     #(dynamic.string("name"), dynamic.string("Lucy")),
 *   ])
 *
 * let decoder = {
 *   use name <- decode.field("name", string)
 *   use email <- decode.optional_field("email", "n/a", string)
 *   decode.success(SignUp(name: name, email: email))
 * }
 *
 * let result = decode.run(data, decoder)
 * assert result == Ok(SignUp(name: "Lucy", email: "n/a"))
 * ```
 */
export function optional_field(key, default$, field_decoder, next) {
  let decode_field = field_decoder.function;
  return new Decoder(
    (data) => {
      let $ = optional_step(data, key, default$, decode_field);
      let $1 = $[1];
      if ($1 instanceof $Empty) {
        let value = $[0];
        return next(value).function(data);
      } else {
        let value = $[0];
        let errors = $1;
        return continue_with_errors(next, data, value, errors);
      }
    },
  );
}

/**
 * A decoder that decodes a value that is nested within other values. For
 * example, decoding a value that is within some deeply nested JSON objects.
 *
 * This function will index into dictionaries with any key type, and if the key is
 * an int then it'll also index into Erlang tuples and JavaScript arrays, and
 * the first eight elements of Gleam lists.
 *
 * ## Examples
 *
 * ```gleam
 * let decoder = decode.optionally_at(["one", "two"], 100, decode.int)
 *
 * let data =
 *   dynamic.properties([
 *     #(dynamic.string("one"), dynamic.properties([])),
 *   ])
 *
 * assert decode.run(data, decoder) == Ok(100)
 * ```
 */
export function optionally_at(path, default$, inner) {
  let function$ = $list.fold_right(
    path,
    inner.function,
    (inner, key) => {
      return (data) => { return optional_step(data, key, default$, inner); };
    },
  );
  return new Decoder(function$);
}

function decode_string(data) {
  let $ = is_string(data);
  if ($) {
    return [unsafe_cast_from_dynamic(data), $List$Empty$const];
  } else {
    return ["", decode_error("String", data)];
  }
}

function decode_bool(data) {
  let $ = is_bool(data);
  if ($) {
    return [unsafe_cast_from_dynamic(data), $List$Empty$const];
  } else {
    return [false, decode_error("Bool", data)];
  }
}

function decode_int(data) {
  let $ = is_int(data);
  if ($) {
    return [unsafe_cast_from_dynamic(data), $List$Empty$const];
  } else {
    return [0, decode_error("Int", data)];
  }
}

function decode_float(data) {
  let $ = is_float(data);
  if ($) {
    return [unsafe_cast_from_dynamic(data), $List$Empty$const];
  } else {
    return [0.0, decode_error("Float", data)];
  }
}

/**
 * A decoder that decodes dicts where all keys and values are decoded with
 * given decoders.
 *
 * ## Examples
 *
 * ```gleam
 * let values =
 *   dynamic.properties([
 *     #(dynamic.string("one"), dynamic.int(1)),
 *     #(dynamic.string("two"), dynamic.int(2)),
 *   ])
 *
 * let result = decode.run(values, decode.dict(decode.string, decode.int))
 * assert result == Ok(values)
 * ```
 */
export function dict(key, value) {
  let decode_key = key.function;
  let decode_value = value.function;
  let decode_entry = (acc, key, value) => {
    let $ = decode_key(key);
    let $1 = $[1];
    if ($1 instanceof $Empty) {
      let decoded_key = $[0];
      let $2 = decode_value(value);
      let $3 = $2[1];
      if ($3 instanceof $Empty) {
        let value$1 = $2[0];
        return [$dict.insert(acc, decoded_key, value$1), $List$Empty$const];
      } else {
        let errors = $3;
        return [$dict.new$(), prefix_errors(key, errors)];
      }
    } else {
      let errors = $1;
      return [$dict.new$(), prefix_errors("keys", errors)];
    }
  };
  return new Decoder(
    (_capture) => { return decode_dict(_capture, decode_entry); },
  );
}

/**
 * A decoder that decodes nullable values of a type decoded by with a given
 * decoder.
 *
 * This function can handle common representations of null on all runtimes, such as
 * `nil`, `null`, and `undefined` on Erlang, and `undefined` and `null` on
 * JavaScript.
 *
 * ## Examples
 *
 * ```gleam
 * let result = decode.run(dynamic.int(100), decode.optional(decode.int))
 * assert result == Ok(option.Some(100))
 * ```
 *
 * ```gleam
 * let result = decode.run(dynamic.nil(), decode.optional(decode.int))
 * assert result == Ok(option.None)
 * ```
 */
export function optional(inner) {
  let decode_value = inner.function;
  return new Decoder(
    (data) => {
      let $ = is_null(data);
      if ($) {
        return [$option.Option$None$const, $List$Empty$const];
      } else {
        let $1 = decode_value(data);
        let data$1 = $1[0];
        let errors = $1[1];
        return [new $option.Some(data$1), errors];
      }
    },
  );
}

/**
 * Apply a transformation function to any value decoded by the decoder.
 *
 * ## Examples
 *
 * ```gleam
 * let decoder = decode.int |> decode.map(int.to_string)
 * let result = decode.run(dynamic.int(1000), decoder)
 * assert result == Ok("1000")
 * ```
 */
export function map(decoder, transformer) {
  return new Decoder(
    (d) => {
      let $ = decoder.function(d);
      let data = $[0];
      let errors = $[1];
      return [transformer(data), errors];
    },
  );
}

/**
 * Apply a transformation function to any errors returned by the decoder.
 */
export function map_errors(decoder, transformer) {
  return new Decoder(
    (d) => {
      let $ = decoder.function(d);
      let data = $[0];
      let errors = $[1];
      return [data, transformer(errors)];
    },
  );
}

/**
 * Replace all errors produced by a decoder with one single error for a named
 * expected type.
 *
 * This function may be useful if you wish to simplify errors before
 * presenting them to a user, particularly when using the `one_of` function.
 *
 * ## Examples
 *
 * ```gleam
 * let decoder = decode.string |> decode.collapse_errors("MyThing")
 * let result = decode.run(dynamic.int(1000), decoder)
 * assert result == Error([DecodeError("MyThing", "Int", [])])
 * ```
 */
export function collapse_errors(decoder, name) {
  return new Decoder(
    (dynamic_data) => {
      let $ = decoder.function(dynamic_data);
      let layer = $;
      let data = $[0];
      let errors = $[1];
      if (errors instanceof $Empty) {
        return layer;
      } else {
        return [data, decode_error(name, dynamic_data)];
      }
    },
  );
}

/**
 * Create a new decoder based upon the value of a previous decoder.
 *
 * This may be useful to run one previous decoder to use in further decoding.
 */
export function then$(decoder, next) {
  return new Decoder(
    (dynamic_data) => {
      let $ = decoder.function(dynamic_data);
      let data = $[0];
      let errors = $[1];
      let decoder$1 = next(data);
      let $1 = decoder$1.function(dynamic_data);
      let layer = $1;
      let data$1 = $1[0];
      if (errors instanceof $Empty) {
        return layer;
      } else {
        return [data$1, errors];
      }
    },
  );
}

function run_decoders(loop$data, loop$failure, loop$decoders) {
  while (true) {
    let data = loop$data;
    let failure = loop$failure;
    let decoders = loop$decoders;
    if (decoders instanceof $Empty) {
      return failure;
    } else {
      let decoder = decoders.head;
      let decoders$1 = decoders.tail;
      let $ = decoder.function(data);
      let layer = $;
      let errors = $[1];
      if (errors instanceof $Empty) {
        return layer;
      } else {
        loop$data = data;
        loop$failure = failure;
        loop$decoders = decoders$1;
      }
    }
  }
}

/**
 * Create a new decoder from several other decoders. Each of the inner
 * decoders is run in turn, and the value from the first to succeed is used.
 *
 * If no decoder succeeds then the errors from the first decoder are used.
 * If you wish for different errors then you may wish to use the
 * `collapse_errors` or `map_errors` functions.
 *
 * ## Examples
 *
 * ```gleam
 * let decoder =
 *   decode.one_of(decode.string, or: [
 *     decode.int |> decode.map(int.to_string),
 *     decode.float |> decode.map(float.to_string),
 *   ])
 * assert decode.run(dynamic.int(1000), decoder) == Ok("1000")
 * ```
 */
export function one_of(first, alternatives) {
  return new Decoder(
    (dynamic_data) => {
      let $ = first.function(dynamic_data);
      let layer = $;
      let errors = $[1];
      if (errors instanceof $Empty) {
        return layer;
      } else {
        return run_decoders(dynamic_data, layer, alternatives);
      }
    },
  );
}

/**
 * Define a decoder that always fails.
 *
 * The first parameter is a "placeholder" value, which is some default value that the
 * decoder uses internally in place of the value that would have been produced
 * if the decoder was successful. It doesn't matter what this value is, it is
 * never returned by the decoder or shown to the user, so pick some arbitrary
 * value. If it is an int you might pick `0`, if it is a list you might pick
 * `[]`.
 *
 * The second parameter is the name of the type that has failed to decode.
 *
 * ```gleam
 * decode.failure(User(name: "", score: 0, tags: []), expected: "User")
 * ```
 */
export function failure(placeholder, name) {
  return new Decoder((d) => { return [placeholder, decode_error(name, d)]; });
}

/**
 * Create a decoder for a new data type from a decoding function.
 *
 * This function is used for new primitive types. For example, you might
 * define a decoder for Erlang's pid type.
 *
 * A default "placeholder" value is also required to make a decoder. When this
 * decoder is used as part of a larger decoder this placeholder value is used
 * so that the rest of the decoder can continue to run and
 * collect all decoding errors. It doesn't matter what this value is, it is
 * never returned by the decoder or shown to the user, so pick some arbitrary
 * value. If it is an int you might pick `0`, if it is a list you might pick
 * `[]`.
 *
 * If you were to make a decoder for the `Int` type (rather than using the
 * built-in `Int` decoder) you would define it like so:
 *
 * ```gleam
 * import gleam/dynamic.{type Dynamic}
 * import gleam/dynamic/decode.{type Decoder}
 *
 * pub fn int_decoder() -> Decoder(Int) {
 *   decode.new_primitive_decoder("Int", int_from_dynamic)
 * }
 *
 * @external(erlang, "my_module", "int_from_dynamic")
 * fn int_from_dynamic(data: Dynamic) -> Result(Int, Int)
 * ```
 *
 * ```erlang
 * -module(my_module).
 * -export([int_from_dynamic/1]).
 *
 * int_from_dynamic(Data) ->
 *     case is_integer(Data) of
 *         true -> {ok, Data};
 *         false -> {error, 0}
 *     end.
 * ```
 */
export function new_primitive_decoder(name, decoding_function) {
  return new Decoder(
    (d) => {
      let $ = decoding_function(d);
      if ($ instanceof Ok) {
        let t = $[0];
        return [t, $List$Empty$const];
      } else {
        let placeholder = $[0];
        return [placeholder, decode_error(name, d)];
      }
    },
  );
}

/**
 * Create a decoder that can refer to itself, useful for decoding deeply
 * nested data.
 *
 * Attempting to create a recursive decoder without this function could result
 * in an infinite loop. If you are using `field` or other `use`able functions
 * then you may not need to use this function.
 *
 * ## Examples
 *
 * ```gleam
 * type Nested {
 *   Nested(List(Nested))
 *   Value(String)
 * }
 *
 * fn nested_decoder() -> decode.Decoder(Nested) {
 *   use <- decode.recursive
 *   decode.one_of(decode.string |> decode.map(Value), [
 *     decode.list(nested_decoder()) |> decode.map(Nested),
 *   ])
 * }
 * ```
 */
export function recursive(inner) {
  return new Decoder(
    (data) => {
      let decoder = inner();
      return decoder.function(data);
    },
  );
}

export function identity(value) {
  return value;
}
