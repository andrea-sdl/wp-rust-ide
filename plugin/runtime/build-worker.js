(() => {
  // src/playground-assets.json
  var playground_assets_default = {
    "aarch64-apple-darwin.tar": "sha256-qljGX+vfhZU0WylZsah3ZDaJ7kv99BSW44/0cvuUmpI=",
    "llvm_opt.wasm": "sha256-/gr/7nytHesmX3y85QWpSQnMmqCix4C1h6byncGTptw=",
    "rustc_opt.wasm": "sha256-RyChXcAQXWO4pMof5MS5Jn1Dr49mvdGBegsYVV46d8k=",
    "wasm32-wasip1.tar": "sha256-GpnAjeNnJKcDtrsPAGDQr7rsj/0nkbffPSHsMwNpsqA=",
    "x86_64-unknown-linux-musl.tar": "sha256-Vw6L82j/fhDw1nl9+bItCNkrMwgNeNTrG01UJ0PB6xA="
  };

  // ../linux/node_modules/smol-toml/dist/error.js
  function getLineColFromPtr(string, ptr) {
    let lines = string.slice(0, ptr).split(/\r?\n/);
    return [lines.length, lines.pop().length + 1];
  }
  function makeCodeBlock(string, line, column) {
    let lines = string.split(/\r?\n/);
    let codeblock = "";
    let numberLen = (Math.log10(line + 1) | 0) + 1;
    for (let i = line - 1; i <= line + 1; i++) {
      let l = lines[i - 1];
      if (!l)
        continue;
      codeblock += i.toString().padEnd(numberLen, " ");
      codeblock += ":  ";
      codeblock += l;
      codeblock += "\n";
      if (i === line) {
        codeblock += " ".repeat(numberLen + column + 2);
        codeblock += "^\n";
      }
    }
    return codeblock;
  }
  var TomlError = class _TomlError extends Error {
    line;
    column;
    codeblock;
    constructor(message, options) {
      const [line, column] = getLineColFromPtr(options.toml, options.ptr);
      const codeblock = makeCodeBlock(options.toml, line, column);
      super(`Invalid TOML document: ${message}

${codeblock}`, options);
      this.line = line;
      this.column = column;
      this.codeblock = codeblock;
    }
    /** @internal */
    static x(message, ctx, ptr) {
      throw new _TomlError(message, { toml: ctx.s, ptr: ptr ?? ctx.p });
    }
  };

  // ../linux/node_modules/smol-toml/dist/primitive.js
  function parseString(ctx) {
    let startPtr = ctx.p;
    let c = ctx.s.charCodeAt(ctx.p++);
    let first = c;
    let isLiteral = c === 39;
    let isMultiline = c === ctx.s.charCodeAt(ctx.p) && c === ctx.s.charCodeAt(ctx.p + 1);
    if (isMultiline) {
      if ((c = ctx.s.charCodeAt(ctx.p += 2)) === 10)
        ctx.p++;
      else if (c === 13 && ctx.s.charCodeAt(ctx.p + 1) === 10)
        ctx.p += 2;
    }
    let parsed = "";
    let sliceStart = ctx.p;
    let state = 0;
    for (; ctx.p < ctx.s.length; ctx.p++) {
      c = ctx.s.charCodeAt(ctx.p);
      if (isMultiline && (c === 10 || c === 13 && ctx.s.charCodeAt(ctx.p + 1) === 10)) {
        state = state && 3;
      } else if (c < 32 && c !== 9 || c === 127) {
        TomlError.x("control characters are not allowed in strings", ctx);
      } else if ((!state || state === 3) && c === first && (!isMultiline || ctx.s.charCodeAt(ctx.p + 1) === first && ctx.s.charCodeAt(ctx.p + 2) === first)) {
        if (isMultiline) {
          if (ctx.s.charCodeAt(ctx.p + 3) === first)
            ctx.p++;
          if (ctx.s.charCodeAt(ctx.p + 3) === first)
            ctx.p++;
        }
        if (!state) {
          let s = ctx.s.slice(sliceStart, ctx.p);
          parsed = parsed ? parsed + s : s;
        }
        ctx.p += isMultiline ? 3 : 1;
        return parsed;
      } else if (!state) {
        if (!isLiteral && c === 92) {
          parsed += ctx.s.slice(sliceStart, sliceStart = ctx.p);
          state = 1;
        }
      } else if (state === 1) {
        if (c === 120 || c === 117 || c === 85) {
          let errPtr = ctx.p++ - 1;
          let value = 0;
          let len = c === 120 ? 2 : c === 117 ? 4 : 8;
          for (let j = 0; j < len; j++, ctx.p++) {
            let hex = ctx.s.charCodeAt(ctx.p);
            let digit = (
              /* 0-9 */
              hex >= 48 && hex <= 57 ? hex - 48 : (
                /* A-F */
                hex >= 65 && hex <= 70 ? hex - 65 + 10 : (
                  /* a-f */
                  hex >= 97 && hex <= 102 ? hex - 97 + 10 : -1
                )
              )
            );
            if (digit < 0)
              TomlError.x("invalid non-hex character in unicode escape", ctx);
            value = value << 4 | digit;
          }
          if (value < 0 || value > 1114111 || value >= 55296 && value <= 57343) {
            TomlError.x("invalid unicode escape", ctx, errPtr);
          }
          parsed += String.fromCodePoint(value);
          sliceStart = ctx.p--;
          state = 0;
        } else if (isMultiline && (c === 32 || c === 9)) {
          state = 2;
        } else {
          if (c === 98)
            parsed += "\b";
          else if (c === 116)
            parsed += "	";
          else if (c === 110)
            parsed += "\n";
          else if (c === 102)
            parsed += "\f";
          else if (c === 114)
            parsed += "\r";
          else if (c === 101)
            parsed += "\x1B";
          else if (c === 34)
            parsed += '"';
          else if (c === 92)
            parsed += "\\";
          else
            TomlError.x("unrecognised escape sequence", ctx);
          sliceStart = ctx.p + 1;
          state = 0;
        }
      } else if (c !== 32 && c !== 9) {
        if (state === 2)
          TomlError.x("invalid escape: only line-ending whitespace may be escaped", ctx, sliceStart);
        state = !isLiteral && c === 92 ? 1 : 0;
        sliceStart = ctx.p;
      }
    }
    TomlError.x("unfinished string", ctx, startPtr);
  }

  // ../linux/node_modules/smol-toml/dist/date.js
  var DATE_TIME_RE = /^(\d{4}-\d{2}-\d{2})?[Tt ]?(?:(\d{2}):\d{2}(?::\d{2}(?:\.\d+)?)?)?(Z|z|[-+]\d{2}:\d{2})?$/i;
  var TomlDate = class _TomlDate extends Date {
    #hasDate = false;
    #hasTime = false;
    #offset = null;
    constructor(date, fasttype, unsafeDelim) {
      let hasDate = true;
      let hasTime = true;
      let offset = "Z";
      let c;
      if (typeof date === "string") {
        if (fasttype)
          prep: {
            if (fasttype < 3) {
              if (+date.slice(11, 13) > 23) {
                date = "";
                break prep;
              }
              if (fasttype === 2) {
                offset = null;
                date += "Z";
              } else if ((c = date.charCodeAt(date.length - 1)) !== 90 && c !== 122) {
                offset = date.slice(date.length - 6);
              }
              if (unsafeDelim)
                date = date.slice(0, 10) + "T" + date.slice(11);
            } else if (fasttype === 4) {
              date = +date.slice(0, 2) > 23 ? "" : `0000-01-01T${date}Z`;
            }
            hasDate = fasttype !== 4;
            hasTime = fasttype !== 3;
          }
        else {
          let match = date.match(DATE_TIME_RE);
          if (match) {
            if (!match[1]) {
              hasDate = false;
              date = `0000-01-01T${date}`;
            }
            hasTime = !!match[2];
            hasTime && date[10] === " " && (date = date.replace(" ", "T"));
            if (match[2] && +match[2] > 23) {
              date = "";
            } else {
              offset = match[3] || null;
              if (!offset && hasTime)
                date += "Z";
            }
          } else {
            date = "";
          }
        }
      }
      super(date);
      if (!isNaN(this.getTime())) {
        this.#hasDate = hasDate;
        this.#hasTime = hasTime;
        this.#offset = offset;
      }
    }
    isDateTime() {
      return this.#hasDate && this.#hasTime;
    }
    isLocal() {
      return !this.#hasDate || !this.#hasTime || !this.#offset;
    }
    isDate() {
      return this.#hasDate && !this.#hasTime;
    }
    isTime() {
      return this.#hasTime && !this.#hasDate;
    }
    isValid() {
      return this.#hasDate || this.#hasTime;
    }
    toISOString() {
      let iso = super.toISOString();
      if (this.isDate())
        return iso.slice(0, 10);
      if (this.isTime())
        return iso.slice(11, 23);
      if (this.#offset === null)
        return iso.slice(0, -1);
      if (this.#offset === "Z" || this.#offset === "z")
        return iso;
      let offset = +this.#offset.slice(1, 3) * 60 + +this.#offset.slice(4, 6);
      offset = this.#offset[0] === "-" ? offset : -offset;
      let offsetDate = new Date(this.getTime() - offset * 6e4);
      return offsetDate.toISOString().slice(0, -1) + this.#offset;
    }
    static wrapAsOffsetDateTime(jsDate, offset = "Z") {
      let date = new _TomlDate(jsDate);
      date.#offset = offset;
      return date;
    }
    static wrapAsLocalDateTime(jsDate) {
      let date = new _TomlDate(jsDate);
      date.#offset = null;
      return date;
    }
    static wrapAsLocalDate(jsDate) {
      let date = new _TomlDate(jsDate);
      date.#hasTime = false;
      date.#offset = null;
      return date;
    }
    static wrapAsLocalTime(jsDate) {
      let date = new _TomlDate(jsDate);
      date.#hasDate = false;
      date.#offset = null;
      return date;
    }
  };

  // ../linux/node_modules/smol-toml/dist/extract.js
  function isDigit(char, base = 10) {
    return base === 16 ? char > 47 && char < 58 || char > 64 && char < 71 || char > 96 && char < 103 : char > 47 && char < 48 + base;
  }
  function isEndOfValue(char, delim) {
    return char === 32 || char === 9 || char === 10 || char === 13 || // Structure end or next value delimiter
    delim && (char === delim || char === 44) || // Comment
    char === 35;
  }
  function extractValue(ctx, end) {
    let errPtr = ctx.p;
    let c = ctx.s.charCodeAt(ctx.p);
    if (c === 91 || c === 123) {
      ctx.d-- || TomlError.x("document contains excessively nested structures. aborting.", ctx);
      let value = c === 91 ? parseArray(ctx) : parseInlineTable(ctx);
      ctx.d++;
      return value;
    }
    if (c === 34 || c === 39) {
      return parseString(ctx);
    }
    if (c === 116) {
      if (ctx.s.charCodeAt(++ctx.p) !== 114 || ctx.s.charCodeAt(++ctx.p) !== 117 || ctx.s.charCodeAt(++ctx.p) !== 101)
        TomlError.x("invalid value", ctx, errPtr);
      return ctx.p++, true;
    }
    if (c === 102) {
      if (ctx.s.charCodeAt(++ctx.p) !== 97 || ctx.s.charCodeAt(++ctx.p) !== 108 || ctx.s.charCodeAt(++ctx.p) !== 115 || ctx.s.charCodeAt(++ctx.p) !== 101)
        TomlError.x("invalid value", ctx, errPtr);
      return ctx.p++, false;
    }
    if (c === 43 || c === 45) {
      return parseNumber(ctx, ctx.p, ctx.s.charCodeAt(++ctx.p), 44 - c, end);
    }
    if (ctx.s.charCodeAt(ctx.p + 4) === 45 && ctx.s.charCodeAt(ctx.p + 7) === 45) {
      return parseDate(ctx, c, end);
    }
    if (ctx.s.charCodeAt(ctx.p + 2) === 58) {
      return parseTime(ctx, c, end);
    }
    return parseNumber(ctx, ctx.p, c, 0, end);
  }
  function parseNumber(ctx, startPtr, startChr, sign, endChr) {
    let c = startChr;
    let state = 0;
    let hasUnderscores = false;
    if (c === 105) {
      if (ctx.s.charCodeAt(++ctx.p) !== 110 || ctx.s.charCodeAt(++ctx.p) !== 102)
        TomlError.x("invalid value", ctx, startPtr);
      return ctx.p++, (sign || 1) / 0;
    }
    if (c === 110) {
      if (ctx.s.charCodeAt(++ctx.p) !== 97 || ctx.s.charCodeAt(++ctx.p) !== 110)
        TomlError.x("invalid value", ctx, startPtr);
      return ctx.p++, NaN;
    }
    if (c === 48) {
      if (++ctx.p >= ctx.s.length || isEndOfValue(c = ctx.s.charCodeAt(ctx.p), endChr))
        return ctx.bi === true ? 0n : 0;
      if (!sign) {
        if (c === 120)
          return parseIntegerBaseN(ctx, startPtr, 16, endChr);
        else if (c === 98)
          return parseIntegerBaseN(ctx, startPtr, 2, endChr);
        else if (c === 111)
          return parseIntegerBaseN(ctx, startPtr, 8, endChr);
      }
      if (c === 46)
        state = 2;
      else if (c === 101 || c === 69)
        state = 4;
      else
        TomlError.x("illegal leading zero", ctx, startPtr);
    } else if (!isDigit(c))
      TomlError.x("invalid value", ctx, startPtr);
    while (++ctx.p < ctx.s.length && (c = ctx.s.charCodeAt(ctx.p), !isEndOfValue(c, endChr))) {
      if (!state)
        state = 1;
      if (c === 95) {
        if (!(state & 1))
          TomlError.x("illegal underscore", ctx);
        state += 11;
        hasUnderscores = true;
      } else if (state === 1 && c === 46)
        state = 2;
      else if ((state === 1 || state === 3) && (c === 101 || c === 69))
        state = 4;
      else if (state === 4 && (c === 43 || c === 45)) {
        state = 6;
      } else if (!isDigit(c))
        TomlError.x(`illegal character in numeric literal`, ctx);
      else if (state > 9)
        state -= 11;
      else if (!(state & 1))
        state++;
    }
    if (!state) {
      let val = (startChr - 48) * (sign || 1);
      return ctx.bi === true ? BigInt(val) : val;
    }
    if (!(state & 1))
      TomlError.x("unfinished numeric value", ctx, startPtr);
    let str = ctx.s.slice(startPtr, ctx.p);
    if (hasUnderscores)
      str = str.replaceAll("_", "");
    return state > 1 ? parseFloat(str) : parseInteger(ctx, str, 10, startPtr);
  }
  function parseIntegerBaseN(ctx, startPtr, base, endChr) {
    let c, underscore = 1;
    while (++ctx.p < ctx.s.length && (c = ctx.s.charCodeAt(ctx.p), !isEndOfValue(c, endChr))) {
      if (c === 95) {
        if (underscore & 1)
          TomlError.x("illegal underscore", ctx);
        underscore = 3;
      } else if (!isDigit(c, base))
        TomlError.x(`illegal character in numeric literal`, ctx);
      else if (underscore & 1)
        underscore--;
    }
    if (underscore & 1)
      TomlError.x("unfinished numeric value", ctx);
    let str = ctx.s.slice(startPtr + 2, ctx.p);
    if (underscore)
      str = str.replaceAll("_", "");
    return parseInteger(ctx, str, base, startPtr);
  }
  function parseInteger(ctx, str, base, startPtr) {
    if (ctx.bi !== true)
      int: {
        let val = parseInt(str, base);
        if (!Number.isSafeInteger(val)) {
          if (ctx.bi)
            break int;
          TomlError.x("integer value cannot be represented losslessly", ctx, startPtr);
        }
        return val;
      }
    return base === 10 ? BigInt(str) : BigInt((base === 2 ? "0b" : base === 8 ? "0o" : "0x") + str);
  }
  function parseDate(ctx, c, endChr) {
    let startPtr = ctx.p++, unsafeSeparator;
    if (!isDigit(c) || !isDigit(ctx.s.charCodeAt(ctx.p++)) || !isDigit(ctx.s.charCodeAt(ctx.p++)) || !isDigit(ctx.s.charCodeAt(ctx.p++))) {
      return parseNumber(ctx, ctx.p = startPtr, c, 0, endChr);
    }
    ctx.p += 5;
    if (!isDigit(ctx.s.charCodeAt(ctx.p++)))
      TomlError.x("invalid date-time: date part is malformed", ctx, startPtr);
    if (ctx.p >= ctx.s.length || ((c = ctx.s.charCodeAt(ctx.p)) !== 32 || (unsafeSeparator = true, !isDigit(ctx.s.charCodeAt(ctx.p + 1)))) && c !== 84 && c !== 116) {
      let t2 = ctx.s.slice(startPtr, ctx.p);
      return readDate(ctx, t2, 3, false, startPtr);
    }
    if (ctx.s.charCodeAt(ctx.p += 3) !== 58)
      TomlError.x("invalid date-time: time part is malformed", ctx, startPtr);
    if (ctx.s.charCodeAt(ctx.p += 3) === 58)
      ctx.p += 3;
    if (ctx.s.charCodeAt(ctx.p) === 46)
      while (isDigit(ctx.s.charCodeAt(++ctx.p)))
        ;
    if (c = ctx.s.charCodeAt(ctx.p)) {
      if (c === 90 || c === 122) {
        let t2 = ctx.s.slice(startPtr, ++ctx.p);
        return readDate(ctx, t2, 1, unsafeSeparator, startPtr, "[+00:00]");
      }
      if (c === 43 || c === 45) {
        let t2 = ctx.s.slice(startPtr, ctx.p += 6);
        return readDate(ctx, t2, 1, unsafeSeparator, startPtr, !ctx.ld && "[" + ctx.s.slice(ctx.p - 6, ctx.p) + "]");
      }
    }
    let t = ctx.s.slice(startPtr, ctx.p);
    return readDate(ctx, t, 2, unsafeSeparator, startPtr);
  }
  function parseTime(ctx, c, endChr) {
    let start = ctx.p;
    if (!isDigit(c) || !isDigit(ctx.s.charCodeAt(++ctx.p))) {
      return parseNumber(ctx, --ctx.p, c, 0, endChr);
    }
    if (ctx.s.charCodeAt(ctx.p += 4) === 58)
      ctx.p += 3;
    if (ctx.s.charCodeAt(ctx.p) === 46)
      while (isDigit(ctx.s.charCodeAt(++ctx.p)))
        ;
    let t = ctx.s.slice(start, ctx.p);
    return readDate(ctx, t, 4, false, start);
  }
  function readDate(ctx, str, type, unsafeDelim, errPtr, temporalSuffix) {
    if (ctx.ld) {
      let date = new TomlDate(str, type, unsafeDelim);
      if (!date.isValid())
        TomlError.x("invalid date", ctx, errPtr);
      return date;
    }
    try {
      if (temporalSuffix)
        str += temporalSuffix;
      switch (type) {
        case 1:
          return Temporal.ZonedDateTime.from(str);
        case 2:
          return Temporal.PlainDateTime.from(str);
        case 3:
          return Temporal.PlainDate.from(str);
        case 4:
          return Temporal.PlainTime.from(str);
      }
    } catch (e) {
      TomlError.x(e instanceof Error ? e.message : "" + e, ctx, errPtr);
    }
  }

  // ../linux/node_modules/smol-toml/dist/util.js
  function skipComment(ctx) {
    for (; ctx.p < ctx.s.length; ctx.p++) {
      let c = ctx.s.charCodeAt(ctx.p);
      if (c === 10)
        break;
      if (c === 13 && ctx.s.charCodeAt(ctx.p + 1) === 10) {
        ctx.p++;
        break;
      }
      if (c < 32 && c !== 9 || c === 127) {
        TomlError.x("control characters are not allowed in comments", ctx);
      }
    }
  }
  function skipVoid(ctx, banNewLines, banComments) {
    let c;
    while (ctx.p < ctx.s.length) {
      while (ctx.p < ctx.s.length && ((c = ctx.s.charCodeAt(ctx.p)) === 32 || c === 9 || !banNewLines && (c === 10 || c === 13 && ctx.s.charCodeAt(ctx.p + 1) === 10)))
        ctx.p++;
      if (banComments || c !== 35)
        break;
      skipComment(ctx);
    }
  }

  // ../linux/node_modules/smol-toml/dist/struct.js
  function parseKey(ctx, end = 61) {
    let startPtr;
    let state = 0;
    let parsed = [];
    let sliceStart;
    let c = ctx.s.charCodeAt(startPtr = ctx.p);
    do {
      if (c === end) {
        if (!state)
          TomlError.x("unexpected end of key", ctx);
        if (state === 1)
          parsed.push(ctx.s.slice(sliceStart, ctx.p));
        return ctx.p++, parsed;
      } else if (c === 46) {
        if (!state)
          TomlError.x("illegal empty bare key", ctx);
        if (state === 1)
          parsed.push(ctx.s.slice(sliceStart, ctx.p));
        state = 0;
      } else if (!state && (c === 34 || c === 39)) {
        if (c === ctx.s.charCodeAt(ctx.p + 1) && c === ctx.s.charCodeAt(ctx.p + 2))
          TomlError.x("illegal quoted key: multiline strings are not allowed", ctx);
        parsed.push(parseString(ctx));
        state = 2;
        ctx.p--;
      } else if (c === 32 || c === 9) {
        if (state === 1) {
          parsed.push(ctx.s.slice(sliceStart, ctx.p));
          state = 2;
        }
      } else if (state === 2 || c < 48 && c !== 45 || c > 57 && c < 65 || c > 90 && c < 97 && c !== 95 || c > 122) {
        TomlError.x("illegal character in key", ctx);
      } else if (!state) {
        state = 1;
        sliceStart = ctx.p;
      }
    } while (c = ctx.s.charCodeAt(++ctx.p));
    TomlError.x("incomplete key-value: cannot find end of key", ctx, startPtr);
  }
  function parseInlineTable(ctx) {
    let startPtr = ctx.p++;
    let res = /* @__PURE__ */ Object.create(null);
    let seen = /* @__PURE__ */ new Set();
    let c;
    while (ctx.p < ctx.s.length) {
      skipVoid(ctx);
      if ((c = ctx.s.charCodeAt(ctx.p)) === 125) {
        ctx.p++;
        return res;
      }
      let k;
      let t = res;
      let hasOwn = false;
      let errPtr = ctx.p;
      let key = parseKey(ctx);
      for (let i = 0; i < key.length; i++) {
        if (i)
          t = hasOwn ? t[k] : t[k] = /* @__PURE__ */ Object.create(null);
        k = key[i];
        if ((hasOwn = Object.hasOwn(t, k)) && (typeof t[k] !== "object" || seen.has(t[k]))) {
          TomlError.x("trying to redefine an already defined value", ctx, errPtr);
        }
        let unsafe = k === "__proto__";
        if (ctx.uk && (unsafe || k === "constructor")) {
          t = ctx.uk !== 1 && TomlError.x("document contains an unsafe property", ctx, errPtr);
          break;
        }
        if (!hasOwn && unsafe) {
          Object.defineProperty(t, k, { enumerable: true, configurable: true, writable: true });
        }
      }
      if (hasOwn) {
        TomlError.x("trying to redefine an already defined value", ctx, errPtr);
      }
      skipVoid(ctx, true, true);
      let value = extractValue(
        ctx,
        125
        /* } */
      );
      if (t && typeof (t[k] = value) === "object")
        seen.add(value);
      skipVoid(ctx);
      if ((c = ctx.s.charCodeAt(ctx.p++)) === 125) {
        return res;
      }
      if (c !== 44)
        TomlError.x("expected comma or end of structure", ctx, ctx.p - 1);
    }
    TomlError.x("unfinished table", ctx, startPtr);
  }
  function parseArray(ctx) {
    let startPtr = ctx.p++;
    let res = [];
    let c;
    while (ctx.p < ctx.s.length) {
      skipVoid(ctx);
      if ((c = ctx.s.charCodeAt(ctx.p)) === 93) {
        ctx.p++;
        return res;
      }
      res.push(extractValue(
        ctx,
        93
        /* ] */
      ));
      skipVoid(ctx);
      if ((c = ctx.s.charCodeAt(ctx.p++)) === 93) {
        return res;
      }
      if (c !== 44)
        TomlError.x("expected comma or end of structure", ctx, ctx.p - 1);
    }
    TomlError.x("unfinished array", ctx, startPtr);
  }

  // ../linux/node_modules/smol-toml/dist/parse.js
  function peekTable(ctx, key, table, meta, type) {
    let t = table;
    let m = meta;
    let k;
    let hasOwn = false;
    let state;
    for (let i = 0; i < key.length; i++) {
      if (i) {
        t = hasOwn ? t[k] : t[k] = /* @__PURE__ */ Object.create(null);
        m = (state = m[k]).c;
        if (type === 0 && (state.t === 1 || state.t === 2)) {
          return null;
        }
        if (state.t === 2) {
          let l = t.length - 1;
          t = t[l];
          m = m[l].c;
        }
      }
      k = key[i];
      if ((hasOwn = Object.hasOwn(t, k)) && m[k]?.t === 0 && m[k]?.d) {
        return null;
      }
      if (!hasOwn) {
        let unsafe = k === "__proto__";
        if (ctx.uk && (unsafe || k === "constructor"))
          return false;
        if (unsafe) {
          Object.defineProperty(t, k, { enumerable: true, configurable: true, writable: true });
          Object.defineProperty(m, k, { enumerable: true, configurable: true, writable: true });
        }
        m[k] = {
          t: i < key.length - 1 && type === 2 ? 3 : type,
          d: false,
          i: 0,
          c: /* @__PURE__ */ Object.create(null)
        };
      }
    }
    state = m[k];
    if (state.t !== type && !(type === 1 && state.t === 3)) {
      return null;
    }
    if (type === 2) {
      if (!state.d) {
        state.d = true;
        t[k] = [];
      }
      t[k].push(t = /* @__PURE__ */ Object.create(null));
      state.c[state.i++] = state = { t: 1, d: false, i: 0, c: /* @__PURE__ */ Object.create(null) };
    }
    if (state.d) {
      return null;
    }
    state.d = true;
    if (type === 1) {
      t = hasOwn ? t[k] : t[k] = /* @__PURE__ */ Object.create(null);
    } else if (type === 0 && hasOwn) {
      return null;
    }
    return [k, t, state.c];
  }
  function validateTablePeek(ctx, peek, ptr) {
    if (peek === null || ctx.uk === 2)
      TomlError.x(peek === null ? "trying to redefine an already defined table or value" : "document contains an unsafe property", ctx, ptr);
  }
  function parse(toml, options = {}) {
    let ctx = {
      s: toml,
      p: 0,
      d: options.maxDepth ?? 1e3,
      bi: options.integersAsBigInt ?? false,
      ld: options.useLegacyDate ?? true,
      uk: options.unsafeKeyBehaviour === "throw" ? 2 : options.unsafeKeyBehaviour === "drop" ? 1 : 0
    };
    let res = /* @__PURE__ */ Object.create(null);
    let meta = /* @__PURE__ */ Object.create(null);
    let tmp;
    let skipping = false;
    let tbl = res;
    let m = meta;
    if (toml.charCodeAt(0) === 65279)
      ctx.p++;
    skipVoid(ctx);
    while (ctx.p < toml.length) {
      if (toml.charCodeAt(ctx.p) === 91) {
        let isTableArray = toml.charCodeAt(++ctx.p) === 91;
        tmp = ctx.p += +isTableArray;
        skipping = false;
        let k = parseKey(
          ctx,
          93
          /* ] */
        );
        if (isTableArray) {
          if (toml.charCodeAt(ctx.p) !== 93) {
            TomlError.x("expected end of table array declaration", ctx);
          }
          ctx.p++;
        }
        let p = peekTable(
          ctx,
          k,
          res,
          meta,
          isTableArray ? 2 : 1
          /* Type.EXPLICIT */
        );
        if (!p) {
          validateTablePeek(ctx, p, tmp);
          skipping = true;
        } else {
          m = p[2];
          tbl = p[1];
        }
      } else {
        tmp = ctx.p;
        let k = parseKey(ctx);
        let p = peekTable(
          ctx,
          k,
          tbl,
          m,
          0
          /* Type.DOTTED */
        );
        if (!p && !skipping)
          validateTablePeek(ctx, p, tmp);
        skipVoid(ctx, true, true);
        let v = extractValue(ctx, void 0);
        if (p && !skipping)
          p[1][p[0]] = v;
      }
      skipVoid(ctx, true);
      if (ctx.p < toml.length && (tmp = toml.charCodeAt(ctx.p)) !== 10 && (tmp !== 13 || toml.charCodeAt(ctx.p + 1) !== 10)) {
        TomlError.x("each key-value declaration must be followed by an end-of-line", ctx);
      }
      skipVoid(ctx);
    }
    return res;
  }

  // ../linux/node_modules/smol-toml/dist/stringify.js
  var HAS_WELLFORMED = !!"".isWellFormed;

  // src/project.js
  function validPath(path) {
    return typeof path === "string" && path.length <= 240 && path.split("/").every((part) => /^[\w.-]+$/.test(part) && !part.startsWith("."));
  }
  function sourcePath(path) {
    return validPath(path) && (path.endsWith(".rs") || path.split("/").at(-1) === "Cargo.toml");
  }
  function resolvePath(base, path) {
    if (typeof path !== "string" || path.startsWith("/"))
      throw Error("Expected a relative project path.");
    const result = base.split("/").filter(Boolean);
    for (const part of path.split("/")) {
      if (!part || part === ".") continue;
      if (part === "..") {
        if (!result.length) throw Error("Dependency is outside the open folder.");
        result.pop();
      } else result.push(part);
    }
    return result.join("/");
  }
  function crateName(name) {
    if (typeof name !== "string" || !/^[A-Za-z_][A-Za-z0-9_-]*$/.test(name))
      throw Error("Invalid crate name: " + name);
    return name.replaceAll("-", "_");
  }
  function compilationPlan(files, testing) {
    const jobs = [], libs = /* @__PURE__ */ new Map(), visiting = /* @__PURE__ */ new Set();
    function visit(base, library) {
      const manifestPath = resolvePath(base, "Cargo.toml");
      const manifest = files[manifestPath] ? parse(files[manifestPath]) : {};
      const pkg = manifest.package || {};
      const name = crateName(pkg.name || "main");
      const edition = pkg.edition || (files[manifestPath] ? "2015" : "2021");
      if (!["2015", "2018", "2021"].includes(edition))
        throw Error("Supported Rust editions: 2015, 2018 and 2021.");
      if (library && libs.has(base)) return libs.get(base);
      if (visiting.has(base))
        throw Error("Cyclic path dependency in " + manifestPath);
      if (!pkg.name && files[manifestPath])
        throw Error(
          "Open the folder containing an application [package] manifest."
        );
      if (manifest.workspace || manifest.features || manifest.target || manifest["build-dependencies"] || pkg.build || files[resolvePath(base, "build.rs")])
        throw Error(
          "Workspaces, feature resolution, target-specific dependencies and build scripts require desktop Cargo."
        );
      visiting.add(base);
      const dependencies = [];
      const deps = {
        ...manifest.dependencies,
        ...testing && !library ? manifest["dev-dependencies"] : {}
      };
      for (const [alias, spec] of Object.entries(deps)) {
        if (!spec?.path || spec.features || spec.optional || spec["default-features"] === false)
          throw Error(
            "Dependency " + alias + " requires Cargo resolution. Use a local path without features."
          );
        const dir = resolvePath(base, spec.path);
        if (!files[resolvePath(dir, "Cargo.toml")])
          throw Error(
            "Missing local dependency manifest: " + dir + "/Cargo.toml"
          );
        dependencies.push([crateName(alias), visit(dir, true).output]);
      }
      visiting.delete(base);
      const libPath = resolvePath(base, manifest.lib?.path || "src/lib.rs");
      if (library || Object.hasOwn(files, libPath)) {
        if (!Object.hasOwn(files, libPath)) throw Error("Missing " + libPath);
        if (manifest.lib?.["proc-macro"])
          throw Error("Procedural macros require desktop Cargo.");
        const libName = crateName(manifest.lib?.name || name);
        const job = {
          name: libName,
          edition,
          path: libPath,
          dependencies: [...dependencies],
          library: true,
          output: "/tmp/lib" + libName + ".rlib"
        };
        if (jobs.some((j) => j.output === job.output))
          throw Error("Local crates must have unique library names.");
        jobs.push(job);
        libs.set(base, job);
        if (library) return job;
        if (testing)
          jobs.push({
            ...job,
            library: false,
            test: true,
            output: "/tmp/library-tests"
          });
        dependencies.push([libName, job.output]);
      }
      if (manifest.bin?.length > 1)
        throw Error("Choose a project with one binary target.");
      const candidates = Object.keys(files).filter((p) => p.endsWith(".rs"));
      const defaultEntry = Object.hasOwn(files, "src/main.rs") ? "src/main.rs" : !files[manifestPath] && candidates.length === 1 ? candidates[0] : "main.rs";
      const path = resolvePath(base, manifest.bin?.[0]?.path || defaultEntry);
      if (testing && !Object.hasOwn(files, path) && Object.hasOwn(files, libPath))
        return;
      if (!Object.hasOwn(files, path))
        throw Error("Missing binary entry point: " + path);
      jobs.push({
        name: crateName(manifest.bin?.[0]?.name || name),
        edition,
        path,
        dependencies,
        test: testing,
        output: "/tmp/program"
      });
    }
    visit("", false);
    return jobs;
  }

  // ../linux/node_modules/@bjorn3/browser_wasi_shim/dist/wasi_defs.js
  var CLOCKID_REALTIME = 0;
  var CLOCKID_MONOTONIC = 1;
  var ERRNO_SUCCESS = 0;
  var ERRNO_BADF = 8;
  var ERRNO_EXIST = 20;
  var ERRNO_INVAL = 28;
  var ERRNO_ISDIR = 31;
  var ERRNO_NAMETOOLONG = 37;
  var ERRNO_NOENT = 44;
  var ERRNO_NOSYS = 52;
  var ERRNO_NOTDIR = 54;
  var ERRNO_NOTEMPTY = 55;
  var ERRNO_NOTSUP = 58;
  var ERRNO_PERM = 63;
  var ERRNO_NOTCAPABLE = 76;
  var RIGHTS_FD_DATASYNC = 1 << 0;
  var RIGHTS_FD_READ = 1 << 1;
  var RIGHTS_FD_SEEK = 1 << 2;
  var RIGHTS_FD_FDSTAT_SET_FLAGS = 1 << 3;
  var RIGHTS_FD_SYNC = 1 << 4;
  var RIGHTS_FD_TELL = 1 << 5;
  var RIGHTS_FD_WRITE = 1 << 6;
  var RIGHTS_FD_ADVISE = 1 << 7;
  var RIGHTS_FD_ALLOCATE = 1 << 8;
  var RIGHTS_PATH_CREATE_DIRECTORY = 1 << 9;
  var RIGHTS_PATH_CREATE_FILE = 1 << 10;
  var RIGHTS_PATH_LINK_SOURCE = 1 << 11;
  var RIGHTS_PATH_LINK_TARGET = 1 << 12;
  var RIGHTS_PATH_OPEN = 1 << 13;
  var RIGHTS_FD_READDIR = 1 << 14;
  var RIGHTS_PATH_READLINK = 1 << 15;
  var RIGHTS_PATH_RENAME_SOURCE = 1 << 16;
  var RIGHTS_PATH_RENAME_TARGET = 1 << 17;
  var RIGHTS_PATH_FILESTAT_GET = 1 << 18;
  var RIGHTS_PATH_FILESTAT_SET_SIZE = 1 << 19;
  var RIGHTS_PATH_FILESTAT_SET_TIMES = 1 << 20;
  var RIGHTS_FD_FILESTAT_GET = 1 << 21;
  var RIGHTS_FD_FILESTAT_SET_SIZE = 1 << 22;
  var RIGHTS_FD_FILESTAT_SET_TIMES = 1 << 23;
  var RIGHTS_PATH_SYMLINK = 1 << 24;
  var RIGHTS_PATH_REMOVE_DIRECTORY = 1 << 25;
  var RIGHTS_PATH_UNLINK_FILE = 1 << 26;
  var RIGHTS_POLL_FD_READWRITE = 1 << 27;
  var RIGHTS_SOCK_SHUTDOWN = 1 << 28;
  var Iovec = class _Iovec {
    static read_bytes(view, ptr) {
      const iovec = new _Iovec();
      iovec.buf = view.getUint32(ptr, true);
      iovec.buf_len = view.getUint32(ptr + 4, true);
      return iovec;
    }
    static read_bytes_array(view, ptr, len) {
      const iovecs = [];
      for (let i = 0; i < len; i++) {
        iovecs.push(_Iovec.read_bytes(view, ptr + 8 * i));
      }
      return iovecs;
    }
  };
  var Ciovec = class _Ciovec {
    static read_bytes(view, ptr) {
      const iovec = new _Ciovec();
      iovec.buf = view.getUint32(ptr, true);
      iovec.buf_len = view.getUint32(ptr + 4, true);
      return iovec;
    }
    static read_bytes_array(view, ptr, len) {
      const iovecs = [];
      for (let i = 0; i < len; i++) {
        iovecs.push(_Ciovec.read_bytes(view, ptr + 8 * i));
      }
      return iovecs;
    }
  };
  var WHENCE_SET = 0;
  var WHENCE_CUR = 1;
  var WHENCE_END = 2;
  var FILETYPE_CHARACTER_DEVICE = 2;
  var FILETYPE_DIRECTORY = 3;
  var FILETYPE_REGULAR_FILE = 4;
  var Dirent = class {
    head_length() {
      return 24;
    }
    name_length() {
      return this.dir_name.byteLength;
    }
    write_head_bytes(view, ptr) {
      view.setBigUint64(ptr, this.d_next, true);
      view.setBigUint64(ptr + 8, this.d_ino, true);
      view.setUint32(ptr + 16, this.dir_name.length, true);
      view.setUint8(ptr + 20, this.d_type);
    }
    write_name_bytes(view8, ptr, buf_len) {
      view8.set(this.dir_name.slice(0, Math.min(this.dir_name.byteLength, buf_len)), ptr);
    }
    constructor(next_cookie, d_ino, name, type) {
      const encoded_name = new TextEncoder().encode(name);
      this.d_next = next_cookie;
      this.d_ino = d_ino;
      this.d_namlen = encoded_name.byteLength;
      this.d_type = type;
      this.dir_name = encoded_name;
    }
  };
  var FDFLAGS_APPEND = 1 << 0;
  var FDFLAGS_DSYNC = 1 << 1;
  var FDFLAGS_NONBLOCK = 1 << 2;
  var FDFLAGS_RSYNC = 1 << 3;
  var FDFLAGS_SYNC = 1 << 4;
  var Fdstat = class {
    write_bytes(view, ptr) {
      view.setUint8(ptr, this.fs_filetype);
      view.setUint16(ptr + 2, this.fs_flags, true);
      view.setBigUint64(ptr + 8, this.fs_rights_base, true);
      view.setBigUint64(ptr + 16, this.fs_rights_inherited, true);
    }
    constructor(filetype, flags) {
      this.fs_rights_base = 0n;
      this.fs_rights_inherited = 0n;
      this.fs_filetype = filetype;
      this.fs_flags = flags;
    }
  };
  var FSTFLAGS_ATIM = 1 << 0;
  var FSTFLAGS_ATIM_NOW = 1 << 1;
  var FSTFLAGS_MTIM = 1 << 2;
  var FSTFLAGS_MTIM_NOW = 1 << 3;
  var OFLAGS_CREAT = 1 << 0;
  var OFLAGS_DIRECTORY = 1 << 1;
  var OFLAGS_EXCL = 1 << 2;
  var OFLAGS_TRUNC = 1 << 3;
  var Filestat = class {
    write_bytes(view, ptr) {
      view.setBigUint64(ptr, this.dev, true);
      view.setBigUint64(ptr + 8, this.ino, true);
      view.setUint8(ptr + 16, this.filetype);
      view.setBigUint64(ptr + 24, this.nlink, true);
      view.setBigUint64(ptr + 32, this.size, true);
      view.setBigUint64(ptr + 38, this.atim, true);
      view.setBigUint64(ptr + 46, this.mtim, true);
      view.setBigUint64(ptr + 52, this.ctim, true);
    }
    constructor(ino, filetype, size) {
      this.dev = 0n;
      this.nlink = 0n;
      this.atim = 0n;
      this.mtim = 0n;
      this.ctim = 0n;
      this.ino = ino;
      this.filetype = filetype;
      this.size = size;
    }
  };
  var EVENTTYPE_CLOCK = 0;
  var EVENTRWFLAGS_FD_READWRITE_HANGUP = 1 << 0;
  var SUBCLOCKFLAGS_SUBSCRIPTION_CLOCK_ABSTIME = 1 << 0;
  var Subscription = class _Subscription {
    static read_bytes(view, ptr) {
      return new _Subscription(view.getBigUint64(ptr, true), view.getUint8(ptr + 8), view.getUint32(ptr + 16, true), view.getBigUint64(ptr + 24, true), view.getUint16(ptr + 36, true));
    }
    constructor(userdata, eventtype, clockid, timeout, flags) {
      this.userdata = userdata;
      this.eventtype = eventtype;
      this.clockid = clockid;
      this.timeout = timeout;
      this.flags = flags;
    }
  };
  var Event = class {
    write_bytes(view, ptr) {
      view.setBigUint64(ptr, this.userdata, true);
      view.setUint16(ptr + 8, this.error, true);
      view.setUint8(ptr + 10, this.eventtype);
    }
    constructor(userdata, error, eventtype) {
      this.userdata = userdata;
      this.error = error;
      this.eventtype = eventtype;
    }
  };
  var RIFLAGS_RECV_PEEK = 1 << 0;
  var RIFLAGS_RECV_WAITALL = 1 << 1;
  var ROFLAGS_RECV_DATA_TRUNCATED = 1 << 0;
  var SDFLAGS_RD = 1 << 0;
  var SDFLAGS_WR = 1 << 1;
  var PREOPENTYPE_DIR = 0;
  var PrestatDir = class {
    write_bytes(view, ptr) {
      view.setUint32(ptr, this.pr_name.byteLength, true);
    }
    constructor(name) {
      this.pr_name = new TextEncoder().encode(name);
    }
  };
  var Prestat = class _Prestat {
    static dir(name) {
      const prestat = new _Prestat();
      prestat.tag = PREOPENTYPE_DIR;
      prestat.inner = new PrestatDir(name);
      return prestat;
    }
    write_bytes(view, ptr) {
      view.setUint32(ptr, this.tag, true);
      this.inner.write_bytes(view, ptr + 4);
    }
  };

  // ../linux/node_modules/@bjorn3/browser_wasi_shim/dist/debug.js
  var Debug = class Debug2 {
    enable(enabled) {
      this.log = createLogger(enabled === void 0 ? true : enabled, this.prefix);
    }
    get enabled() {
      return this.isEnabled;
    }
    constructor(isEnabled) {
      this.isEnabled = isEnabled;
      this.prefix = "wasi:";
      this.enable(isEnabled);
    }
  };
  function createLogger(enabled, prefix) {
    if (enabled) {
      const a = console.log.bind(console, "%c%s", "color: #265BA0", prefix);
      return a;
    } else {
      return () => {
      };
    }
  }
  var debug = new Debug(false);

  // ../linux/node_modules/@bjorn3/browser_wasi_shim/dist/wasi.js
  var WASIProcExit = class extends Error {
    constructor(code) {
      super("exit with exit code " + code);
      this.code = code;
    }
  };
  var WASI = class WASI2 {
    start(instance) {
      this.inst = instance;
      try {
        instance.exports._start();
        return 0;
      } catch (e) {
        if (e instanceof WASIProcExit) {
          return e.code;
        } else {
          throw e;
        }
      }
    }
    initialize(instance) {
      this.inst = instance;
      if (instance.exports._initialize) {
        instance.exports._initialize();
      }
    }
    constructor(args, env, fds, options = {}) {
      this.args = [];
      this.env = [];
      this.fds = [];
      debug.enable(options.debug);
      this.args = args;
      this.env = env;
      this.fds = fds;
      const self2 = this;
      this.wasiImport = { args_sizes_get(argc, argv_buf_size) {
        const buffer = new DataView(self2.inst.exports.memory.buffer);
        buffer.setUint32(argc, self2.args.length, true);
        let buf_size = 0;
        for (const arg of self2.args) {
          buf_size += arg.length + 1;
        }
        buffer.setUint32(argv_buf_size, buf_size, true);
        debug.log(buffer.getUint32(argc, true), buffer.getUint32(argv_buf_size, true));
        return 0;
      }, args_get(argv, argv_buf) {
        const buffer = new DataView(self2.inst.exports.memory.buffer);
        const buffer8 = new Uint8Array(self2.inst.exports.memory.buffer);
        const orig_argv_buf = argv_buf;
        for (let i = 0; i < self2.args.length; i++) {
          buffer.setUint32(argv, argv_buf, true);
          argv += 4;
          const arg = new TextEncoder().encode(self2.args[i]);
          buffer8.set(arg, argv_buf);
          buffer.setUint8(argv_buf + arg.length, 0);
          argv_buf += arg.length + 1;
        }
        if (debug.enabled) {
          debug.log(new TextDecoder("utf-8").decode(buffer8.slice(orig_argv_buf, argv_buf)));
        }
        return 0;
      }, environ_sizes_get(environ_count, environ_size) {
        const buffer = new DataView(self2.inst.exports.memory.buffer);
        buffer.setUint32(environ_count, self2.env.length, true);
        let buf_size = 0;
        for (const environ of self2.env) {
          buf_size += new TextEncoder().encode(environ).length + 1;
        }
        buffer.setUint32(environ_size, buf_size, true);
        debug.log(buffer.getUint32(environ_count, true), buffer.getUint32(environ_size, true));
        return 0;
      }, environ_get(environ, environ_buf) {
        const buffer = new DataView(self2.inst.exports.memory.buffer);
        const buffer8 = new Uint8Array(self2.inst.exports.memory.buffer);
        const orig_environ_buf = environ_buf;
        for (let i = 0; i < self2.env.length; i++) {
          buffer.setUint32(environ, environ_buf, true);
          environ += 4;
          const e = new TextEncoder().encode(self2.env[i]);
          buffer8.set(e, environ_buf);
          buffer.setUint8(environ_buf + e.length, 0);
          environ_buf += e.length + 1;
        }
        if (debug.enabled) {
          debug.log(new TextDecoder("utf-8").decode(buffer8.slice(orig_environ_buf, environ_buf)));
        }
        return 0;
      }, clock_res_get(id, res_ptr) {
        let resolutionValue;
        switch (id) {
          case CLOCKID_MONOTONIC: {
            resolutionValue = 5000n;
            break;
          }
          case CLOCKID_REALTIME: {
            resolutionValue = 1000000n;
            break;
          }
          default:
            return ERRNO_NOSYS;
        }
        const view = new DataView(self2.inst.exports.memory.buffer);
        view.setBigUint64(res_ptr, resolutionValue, true);
        return ERRNO_SUCCESS;
      }, clock_time_get(id, precision, time) {
        const buffer = new DataView(self2.inst.exports.memory.buffer);
        if (id === CLOCKID_REALTIME) {
          buffer.setBigUint64(time, BigInt((/* @__PURE__ */ new Date()).getTime()) * 1000000n, true);
        } else if (id == CLOCKID_MONOTONIC) {
          let monotonic_time;
          try {
            monotonic_time = BigInt(Math.round(performance.now() * 1e6));
          } catch (e) {
            monotonic_time = 0n;
          }
          buffer.setBigUint64(time, monotonic_time, true);
        } else {
          buffer.setBigUint64(time, 0n, true);
        }
        return 0;
      }, fd_advise(fd, offset, len, advice) {
        if (self2.fds[fd] != void 0) {
          return ERRNO_SUCCESS;
        } else {
          return ERRNO_BADF;
        }
      }, fd_allocate(fd, offset, len) {
        if (self2.fds[fd] != void 0) {
          return self2.fds[fd].fd_allocate(offset, len);
        } else {
          return ERRNO_BADF;
        }
      }, fd_close(fd) {
        if (self2.fds[fd] != void 0) {
          const ret = self2.fds[fd].fd_close();
          self2.fds[fd] = void 0;
          return ret;
        } else {
          return ERRNO_BADF;
        }
      }, fd_datasync(fd) {
        if (self2.fds[fd] != void 0) {
          return self2.fds[fd].fd_sync();
        } else {
          return ERRNO_BADF;
        }
      }, fd_fdstat_get(fd, fdstat_ptr) {
        if (self2.fds[fd] != void 0) {
          const { ret, fdstat } = self2.fds[fd].fd_fdstat_get();
          if (fdstat != null) {
            fdstat.write_bytes(new DataView(self2.inst.exports.memory.buffer), fdstat_ptr);
          }
          return ret;
        } else {
          return ERRNO_BADF;
        }
      }, fd_fdstat_set_flags(fd, flags) {
        if (self2.fds[fd] != void 0) {
          return self2.fds[fd].fd_fdstat_set_flags(flags);
        } else {
          return ERRNO_BADF;
        }
      }, fd_fdstat_set_rights(fd, fs_rights_base, fs_rights_inheriting) {
        if (self2.fds[fd] != void 0) {
          return self2.fds[fd].fd_fdstat_set_rights(fs_rights_base, fs_rights_inheriting);
        } else {
          return ERRNO_BADF;
        }
      }, fd_filestat_get(fd, filestat_ptr) {
        if (self2.fds[fd] != void 0) {
          const { ret, filestat } = self2.fds[fd].fd_filestat_get();
          if (filestat != null) {
            filestat.write_bytes(new DataView(self2.inst.exports.memory.buffer), filestat_ptr);
          }
          return ret;
        } else {
          return ERRNO_BADF;
        }
      }, fd_filestat_set_size(fd, size) {
        if (self2.fds[fd] != void 0) {
          return self2.fds[fd].fd_filestat_set_size(size);
        } else {
          return ERRNO_BADF;
        }
      }, fd_filestat_set_times(fd, atim, mtim, fst_flags) {
        if (self2.fds[fd] != void 0) {
          return self2.fds[fd].fd_filestat_set_times(atim, mtim, fst_flags);
        } else {
          return ERRNO_BADF;
        }
      }, fd_pread(fd, iovs_ptr, iovs_len, offset, nread_ptr) {
        const buffer = new DataView(self2.inst.exports.memory.buffer);
        const buffer8 = new Uint8Array(self2.inst.exports.memory.buffer);
        if (self2.fds[fd] != void 0) {
          const iovecs = Iovec.read_bytes_array(buffer, iovs_ptr, iovs_len);
          let nread = 0;
          for (const iovec of iovecs) {
            const { ret, data } = self2.fds[fd].fd_pread(iovec.buf_len, offset);
            if (ret != ERRNO_SUCCESS) {
              buffer.setUint32(nread_ptr, nread, true);
              return ret;
            }
            buffer8.set(data, iovec.buf);
            nread += data.length;
            offset += BigInt(data.length);
            if (data.length != iovec.buf_len) {
              break;
            }
          }
          buffer.setUint32(nread_ptr, nread, true);
          return ERRNO_SUCCESS;
        } else {
          return ERRNO_BADF;
        }
      }, fd_prestat_get(fd, buf_ptr) {
        const buffer = new DataView(self2.inst.exports.memory.buffer);
        if (self2.fds[fd] != void 0) {
          const { ret, prestat } = self2.fds[fd].fd_prestat_get();
          if (prestat != null) {
            prestat.write_bytes(buffer, buf_ptr);
          }
          return ret;
        } else {
          return ERRNO_BADF;
        }
      }, fd_prestat_dir_name(fd, path_ptr, path_len) {
        if (self2.fds[fd] != void 0) {
          const { ret, prestat } = self2.fds[fd].fd_prestat_get();
          if (prestat == null) {
            return ret;
          }
          const prestat_dir_name = prestat.inner.pr_name;
          const buffer8 = new Uint8Array(self2.inst.exports.memory.buffer);
          buffer8.set(prestat_dir_name.slice(0, path_len), path_ptr);
          return prestat_dir_name.byteLength > path_len ? ERRNO_NAMETOOLONG : ERRNO_SUCCESS;
        } else {
          return ERRNO_BADF;
        }
      }, fd_pwrite(fd, iovs_ptr, iovs_len, offset, nwritten_ptr) {
        const buffer = new DataView(self2.inst.exports.memory.buffer);
        const buffer8 = new Uint8Array(self2.inst.exports.memory.buffer);
        if (self2.fds[fd] != void 0) {
          const iovecs = Ciovec.read_bytes_array(buffer, iovs_ptr, iovs_len);
          let nwritten = 0;
          for (const iovec of iovecs) {
            const data = buffer8.slice(iovec.buf, iovec.buf + iovec.buf_len);
            const { ret, nwritten: nwritten_part } = self2.fds[fd].fd_pwrite(data, offset);
            if (ret != ERRNO_SUCCESS) {
              buffer.setUint32(nwritten_ptr, nwritten, true);
              return ret;
            }
            nwritten += nwritten_part;
            offset += BigInt(nwritten_part);
            if (nwritten_part != data.byteLength) {
              break;
            }
          }
          buffer.setUint32(nwritten_ptr, nwritten, true);
          return ERRNO_SUCCESS;
        } else {
          return ERRNO_BADF;
        }
      }, fd_read(fd, iovs_ptr, iovs_len, nread_ptr) {
        const buffer = new DataView(self2.inst.exports.memory.buffer);
        const buffer8 = new Uint8Array(self2.inst.exports.memory.buffer);
        if (self2.fds[fd] != void 0) {
          const iovecs = Iovec.read_bytes_array(buffer, iovs_ptr, iovs_len);
          let nread = 0;
          for (const iovec of iovecs) {
            const { ret, data } = self2.fds[fd].fd_read(iovec.buf_len);
            if (ret != ERRNO_SUCCESS) {
              buffer.setUint32(nread_ptr, nread, true);
              return ret;
            }
            buffer8.set(data, iovec.buf);
            nread += data.length;
            if (data.length != iovec.buf_len) {
              break;
            }
          }
          buffer.setUint32(nread_ptr, nread, true);
          return ERRNO_SUCCESS;
        } else {
          return ERRNO_BADF;
        }
      }, fd_readdir(fd, buf, buf_len, cookie, bufused_ptr) {
        const buffer = new DataView(self2.inst.exports.memory.buffer);
        const buffer8 = new Uint8Array(self2.inst.exports.memory.buffer);
        if (self2.fds[fd] != void 0) {
          let bufused = 0;
          while (true) {
            const { ret, dirent } = self2.fds[fd].fd_readdir_single(cookie);
            if (ret != 0) {
              buffer.setUint32(bufused_ptr, bufused, true);
              return ret;
            }
            if (dirent == null) {
              break;
            }
            if (buf_len - bufused < dirent.head_length()) {
              bufused = buf_len;
              break;
            }
            const head_bytes = new ArrayBuffer(dirent.head_length());
            dirent.write_head_bytes(new DataView(head_bytes), 0);
            buffer8.set(new Uint8Array(head_bytes).slice(0, Math.min(head_bytes.byteLength, buf_len - bufused)), buf);
            buf += dirent.head_length();
            bufused += dirent.head_length();
            if (buf_len - bufused < dirent.name_length()) {
              bufused = buf_len;
              break;
            }
            dirent.write_name_bytes(buffer8, buf, buf_len - bufused);
            buf += dirent.name_length();
            bufused += dirent.name_length();
            cookie = dirent.d_next;
          }
          buffer.setUint32(bufused_ptr, bufused, true);
          return 0;
        } else {
          return ERRNO_BADF;
        }
      }, fd_renumber(fd, to) {
        if (self2.fds[fd] != void 0 && self2.fds[to] != void 0) {
          const ret = self2.fds[to].fd_close();
          if (ret != 0) {
            return ret;
          }
          self2.fds[to] = self2.fds[fd];
          self2.fds[fd] = void 0;
          return 0;
        } else {
          return ERRNO_BADF;
        }
      }, fd_seek(fd, offset, whence, offset_out_ptr) {
        const buffer = new DataView(self2.inst.exports.memory.buffer);
        if (self2.fds[fd] != void 0) {
          const { ret, offset: offset_out } = self2.fds[fd].fd_seek(offset, whence);
          buffer.setBigInt64(offset_out_ptr, offset_out, true);
          return ret;
        } else {
          return ERRNO_BADF;
        }
      }, fd_sync(fd) {
        if (self2.fds[fd] != void 0) {
          return self2.fds[fd].fd_sync();
        } else {
          return ERRNO_BADF;
        }
      }, fd_tell(fd, offset_ptr) {
        const buffer = new DataView(self2.inst.exports.memory.buffer);
        if (self2.fds[fd] != void 0) {
          const { ret, offset } = self2.fds[fd].fd_tell();
          buffer.setBigUint64(offset_ptr, offset, true);
          return ret;
        } else {
          return ERRNO_BADF;
        }
      }, fd_write(fd, iovs_ptr, iovs_len, nwritten_ptr) {
        const buffer = new DataView(self2.inst.exports.memory.buffer);
        const buffer8 = new Uint8Array(self2.inst.exports.memory.buffer);
        if (self2.fds[fd] != void 0) {
          const iovecs = Ciovec.read_bytes_array(buffer, iovs_ptr, iovs_len);
          let nwritten = 0;
          for (const iovec of iovecs) {
            const data = buffer8.slice(iovec.buf, iovec.buf + iovec.buf_len);
            const { ret, nwritten: nwritten_part } = self2.fds[fd].fd_write(data);
            if (ret != ERRNO_SUCCESS) {
              buffer.setUint32(nwritten_ptr, nwritten, true);
              return ret;
            }
            nwritten += nwritten_part;
            if (nwritten_part != data.byteLength) {
              break;
            }
          }
          buffer.setUint32(nwritten_ptr, nwritten, true);
          return ERRNO_SUCCESS;
        } else {
          return ERRNO_BADF;
        }
      }, path_create_directory(fd, path_ptr, path_len) {
        const buffer8 = new Uint8Array(self2.inst.exports.memory.buffer);
        if (self2.fds[fd] != void 0) {
          const path = new TextDecoder("utf-8").decode(buffer8.slice(path_ptr, path_ptr + path_len));
          return self2.fds[fd].path_create_directory(path);
        } else {
          return ERRNO_BADF;
        }
      }, path_filestat_get(fd, flags, path_ptr, path_len, filestat_ptr) {
        const buffer = new DataView(self2.inst.exports.memory.buffer);
        const buffer8 = new Uint8Array(self2.inst.exports.memory.buffer);
        if (self2.fds[fd] != void 0) {
          const path = new TextDecoder("utf-8").decode(buffer8.slice(path_ptr, path_ptr + path_len));
          const { ret, filestat } = self2.fds[fd].path_filestat_get(flags, path);
          if (filestat != null) {
            filestat.write_bytes(buffer, filestat_ptr);
          }
          return ret;
        } else {
          return ERRNO_BADF;
        }
      }, path_filestat_set_times(fd, flags, path_ptr, path_len, atim, mtim, fst_flags) {
        const buffer8 = new Uint8Array(self2.inst.exports.memory.buffer);
        if (self2.fds[fd] != void 0) {
          const path = new TextDecoder("utf-8").decode(buffer8.slice(path_ptr, path_ptr + path_len));
          return self2.fds[fd].path_filestat_set_times(flags, path, atim, mtim, fst_flags);
        } else {
          return ERRNO_BADF;
        }
      }, path_link(old_fd, old_flags, old_path_ptr, old_path_len, new_fd, new_path_ptr, new_path_len) {
        const buffer8 = new Uint8Array(self2.inst.exports.memory.buffer);
        if (self2.fds[old_fd] != void 0 && self2.fds[new_fd] != void 0) {
          const old_path = new TextDecoder("utf-8").decode(buffer8.slice(old_path_ptr, old_path_ptr + old_path_len));
          const new_path = new TextDecoder("utf-8").decode(buffer8.slice(new_path_ptr, new_path_ptr + new_path_len));
          const { ret, inode_obj } = self2.fds[old_fd].path_lookup(old_path, old_flags);
          if (inode_obj == null) {
            return ret;
          }
          return self2.fds[new_fd].path_link(new_path, inode_obj, false);
        } else {
          return ERRNO_BADF;
        }
      }, path_open(fd, dirflags, path_ptr, path_len, oflags, fs_rights_base, fs_rights_inheriting, fd_flags, opened_fd_ptr) {
        const buffer = new DataView(self2.inst.exports.memory.buffer);
        const buffer8 = new Uint8Array(self2.inst.exports.memory.buffer);
        if (self2.fds[fd] != void 0) {
          const path = new TextDecoder("utf-8").decode(buffer8.slice(path_ptr, path_ptr + path_len));
          debug.log(path);
          const { ret, fd_obj } = self2.fds[fd].path_open(dirflags, path, oflags, fs_rights_base, fs_rights_inheriting, fd_flags);
          if (ret != 0) {
            return ret;
          }
          self2.fds.push(fd_obj);
          const opened_fd = self2.fds.length - 1;
          buffer.setUint32(opened_fd_ptr, opened_fd, true);
          return 0;
        } else {
          return ERRNO_BADF;
        }
      }, path_readlink(fd, path_ptr, path_len, buf_ptr, buf_len, nread_ptr) {
        const buffer = new DataView(self2.inst.exports.memory.buffer);
        const buffer8 = new Uint8Array(self2.inst.exports.memory.buffer);
        if (self2.fds[fd] != void 0) {
          const path = new TextDecoder("utf-8").decode(buffer8.slice(path_ptr, path_ptr + path_len));
          debug.log(path);
          const { ret, data } = self2.fds[fd].path_readlink(path);
          if (data != null) {
            const data_buf = new TextEncoder().encode(data);
            if (data_buf.length > buf_len) {
              buffer.setUint32(nread_ptr, 0, true);
              return ERRNO_BADF;
            }
            buffer8.set(data_buf, buf_ptr);
            buffer.setUint32(nread_ptr, data_buf.length, true);
          }
          return ret;
        } else {
          return ERRNO_BADF;
        }
      }, path_remove_directory(fd, path_ptr, path_len) {
        const buffer8 = new Uint8Array(self2.inst.exports.memory.buffer);
        if (self2.fds[fd] != void 0) {
          const path = new TextDecoder("utf-8").decode(buffer8.slice(path_ptr, path_ptr + path_len));
          return self2.fds[fd].path_remove_directory(path);
        } else {
          return ERRNO_BADF;
        }
      }, path_rename(fd, old_path_ptr, old_path_len, new_fd, new_path_ptr, new_path_len) {
        const buffer8 = new Uint8Array(self2.inst.exports.memory.buffer);
        if (self2.fds[fd] != void 0 && self2.fds[new_fd] != void 0) {
          const old_path = new TextDecoder("utf-8").decode(buffer8.slice(old_path_ptr, old_path_ptr + old_path_len));
          const new_path = new TextDecoder("utf-8").decode(buffer8.slice(new_path_ptr, new_path_ptr + new_path_len));
          let { ret, inode_obj } = self2.fds[fd].path_unlink(old_path);
          if (inode_obj == null) {
            return ret;
          }
          ret = self2.fds[new_fd].path_link(new_path, inode_obj, true);
          if (ret != ERRNO_SUCCESS) {
            if (self2.fds[fd].path_link(old_path, inode_obj, true) != ERRNO_SUCCESS) {
              throw "path_link should always return success when relinking an inode back to the original place";
            }
          }
          return ret;
        } else {
          return ERRNO_BADF;
        }
      }, path_symlink(old_path_ptr, old_path_len, fd, new_path_ptr, new_path_len) {
        const buffer8 = new Uint8Array(self2.inst.exports.memory.buffer);
        if (self2.fds[fd] != void 0) {
          const old_path = new TextDecoder("utf-8").decode(buffer8.slice(old_path_ptr, old_path_ptr + old_path_len));
          const new_path = new TextDecoder("utf-8").decode(buffer8.slice(new_path_ptr, new_path_ptr + new_path_len));
          return ERRNO_NOTSUP;
        } else {
          return ERRNO_BADF;
        }
      }, path_unlink_file(fd, path_ptr, path_len) {
        const buffer8 = new Uint8Array(self2.inst.exports.memory.buffer);
        if (self2.fds[fd] != void 0) {
          const path = new TextDecoder("utf-8").decode(buffer8.slice(path_ptr, path_ptr + path_len));
          return self2.fds[fd].path_unlink_file(path);
        } else {
          return ERRNO_BADF;
        }
      }, poll_oneoff(in_ptr, out_ptr, nsubscriptions) {
        if (nsubscriptions === 0) {
          return ERRNO_INVAL;
        }
        if (nsubscriptions > 1) {
          debug.log("poll_oneoff: only a single subscription is supported");
          return ERRNO_NOTSUP;
        }
        const buffer = new DataView(self2.inst.exports.memory.buffer);
        const s = Subscription.read_bytes(buffer, in_ptr);
        const eventtype = s.eventtype;
        const clockid = s.clockid;
        const timeout = s.timeout;
        if (eventtype !== EVENTTYPE_CLOCK) {
          debug.log("poll_oneoff: only clock subscriptions are supported");
          return ERRNO_NOTSUP;
        }
        let getNow = void 0;
        if (clockid === CLOCKID_MONOTONIC) {
          getNow = () => BigInt(Math.round(performance.now() * 1e6));
        } else if (clockid === CLOCKID_REALTIME) {
          getNow = () => BigInt((/* @__PURE__ */ new Date()).getTime()) * 1000000n;
        } else {
          return ERRNO_INVAL;
        }
        const endTime = (s.flags & SUBCLOCKFLAGS_SUBSCRIPTION_CLOCK_ABSTIME) !== 0 ? timeout : getNow() + timeout;
        while (endTime > getNow()) {
        }
        const event = new Event(s.userdata, ERRNO_SUCCESS, eventtype);
        event.write_bytes(buffer, out_ptr);
        return ERRNO_SUCCESS;
      }, proc_exit(exit_code) {
        throw new WASIProcExit(exit_code);
      }, proc_raise(sig) {
        throw "raised signal " + sig;
      }, sched_yield() {
      }, random_get(buf, buf_len) {
        const buffer8 = new Uint8Array(self2.inst.exports.memory.buffer).subarray(buf, buf + buf_len);
        if ("crypto" in globalThis && (typeof SharedArrayBuffer === "undefined" || !(self2.inst.exports.memory.buffer instanceof SharedArrayBuffer))) {
          for (let i = 0; i < buf_len; i += 65536) {
            crypto.getRandomValues(buffer8.subarray(i, i + 65536));
          }
        } else {
          for (let i = 0; i < buf_len; i++) {
            buffer8[i] = Math.random() * 256 | 0;
          }
        }
      }, sock_recv(fd, ri_data, ri_flags) {
        throw "sockets not supported";
      }, sock_send(fd, si_data, si_flags) {
        throw "sockets not supported";
      }, sock_shutdown(fd, how) {
        throw "sockets not supported";
      }, sock_accept(fd, flags) {
        throw "sockets not supported";
      } };
    }
  };

  // ../linux/node_modules/@bjorn3/browser_wasi_shim/dist/fd.js
  var Fd = class {
    fd_allocate(offset, len) {
      return ERRNO_NOTSUP;
    }
    fd_close() {
      return 0;
    }
    fd_fdstat_get() {
      return { ret: ERRNO_NOTSUP, fdstat: null };
    }
    fd_fdstat_set_flags(flags) {
      return ERRNO_NOTSUP;
    }
    fd_fdstat_set_rights(fs_rights_base, fs_rights_inheriting) {
      return ERRNO_NOTSUP;
    }
    fd_filestat_get() {
      return { ret: ERRNO_NOTSUP, filestat: null };
    }
    fd_filestat_set_size(size) {
      return ERRNO_NOTSUP;
    }
    fd_filestat_set_times(atim, mtim, fst_flags) {
      return ERRNO_NOTSUP;
    }
    fd_pread(size, offset) {
      return { ret: ERRNO_NOTSUP, data: new Uint8Array() };
    }
    fd_prestat_get() {
      return { ret: ERRNO_NOTSUP, prestat: null };
    }
    fd_pwrite(data, offset) {
      return { ret: ERRNO_NOTSUP, nwritten: 0 };
    }
    fd_read(size) {
      return { ret: ERRNO_NOTSUP, data: new Uint8Array() };
    }
    fd_readdir_single(cookie) {
      return { ret: ERRNO_NOTSUP, dirent: null };
    }
    fd_seek(offset, whence) {
      return { ret: ERRNO_NOTSUP, offset: 0n };
    }
    fd_sync() {
      return 0;
    }
    fd_tell() {
      return { ret: ERRNO_NOTSUP, offset: 0n };
    }
    fd_write(data) {
      return { ret: ERRNO_NOTSUP, nwritten: 0 };
    }
    path_create_directory(path) {
      return ERRNO_NOTSUP;
    }
    path_filestat_get(flags, path) {
      return { ret: ERRNO_NOTSUP, filestat: null };
    }
    path_filestat_set_times(flags, path, atim, mtim, fst_flags) {
      return ERRNO_NOTSUP;
    }
    path_link(path, inode, allow_dir) {
      return ERRNO_NOTSUP;
    }
    path_unlink(path) {
      return { ret: ERRNO_NOTSUP, inode_obj: null };
    }
    path_lookup(path, dirflags) {
      return { ret: ERRNO_NOTSUP, inode_obj: null };
    }
    path_open(dirflags, path, oflags, fs_rights_base, fs_rights_inheriting, fd_flags) {
      return { ret: ERRNO_NOTDIR, fd_obj: null };
    }
    path_readlink(path) {
      return { ret: ERRNO_NOTSUP, data: null };
    }
    path_remove_directory(path) {
      return ERRNO_NOTSUP;
    }
    path_rename(old_path, new_fd, new_path) {
      return ERRNO_NOTSUP;
    }
    path_unlink_file(path) {
      return ERRNO_NOTSUP;
    }
  };
  var Inode = class _Inode {
    static issue_ino() {
      return _Inode.next_ino++;
    }
    static root_ino() {
      return 0n;
    }
    constructor() {
      this.ino = _Inode.issue_ino();
    }
  };
  Inode.next_ino = 1n;

  // ../linux/node_modules/@bjorn3/browser_wasi_shim/dist/fs_mem.js
  var OpenFile = class extends Fd {
    fd_allocate(offset, len) {
      if (this.file.size > offset + len) {
      } else {
        const new_data = new Uint8Array(Number(offset + len));
        new_data.set(this.file.data, 0);
        this.file.data = new_data;
      }
      return ERRNO_SUCCESS;
    }
    fd_fdstat_get() {
      return { ret: 0, fdstat: new Fdstat(FILETYPE_REGULAR_FILE, 0) };
    }
    fd_filestat_set_size(size) {
      if (this.file.size > size) {
        this.file.data = new Uint8Array(this.file.data.buffer.slice(0, Number(size)));
      } else {
        const new_data = new Uint8Array(Number(size));
        new_data.set(this.file.data, 0);
        this.file.data = new_data;
      }
      return ERRNO_SUCCESS;
    }
    fd_read(size) {
      const slice = this.file.data.slice(Number(this.file_pos), Number(this.file_pos + BigInt(size)));
      this.file_pos += BigInt(slice.length);
      return { ret: 0, data: slice };
    }
    fd_pread(size, offset) {
      const slice = this.file.data.slice(Number(offset), Number(offset + BigInt(size)));
      return { ret: 0, data: slice };
    }
    fd_seek(offset, whence) {
      let calculated_offset;
      switch (whence) {
        case WHENCE_SET:
          calculated_offset = offset;
          break;
        case WHENCE_CUR:
          calculated_offset = this.file_pos + offset;
          break;
        case WHENCE_END:
          calculated_offset = BigInt(this.file.data.byteLength) + offset;
          break;
        default:
          return { ret: ERRNO_INVAL, offset: 0n };
      }
      if (calculated_offset < 0) {
        return { ret: ERRNO_INVAL, offset: 0n };
      }
      this.file_pos = calculated_offset;
      return { ret: 0, offset: this.file_pos };
    }
    fd_tell() {
      return { ret: 0, offset: this.file_pos };
    }
    fd_write(data) {
      if (this.file.readonly) return { ret: ERRNO_BADF, nwritten: 0 };
      if (this.file_pos + BigInt(data.byteLength) > this.file.size) {
        const old = this.file.data;
        this.file.data = new Uint8Array(Number(this.file_pos + BigInt(data.byteLength)));
        this.file.data.set(old);
      }
      this.file.data.set(data, Number(this.file_pos));
      this.file_pos += BigInt(data.byteLength);
      return { ret: 0, nwritten: data.byteLength };
    }
    fd_pwrite(data, offset) {
      if (this.file.readonly) return { ret: ERRNO_BADF, nwritten: 0 };
      if (offset + BigInt(data.byteLength) > this.file.size) {
        const old = this.file.data;
        this.file.data = new Uint8Array(Number(offset + BigInt(data.byteLength)));
        this.file.data.set(old);
      }
      this.file.data.set(data, Number(offset));
      return { ret: 0, nwritten: data.byteLength };
    }
    fd_filestat_get() {
      return { ret: 0, filestat: this.file.stat() };
    }
    constructor(file) {
      super();
      this.file_pos = 0n;
      this.file = file;
    }
  };
  var OpenDirectory = class extends Fd {
    fd_seek(offset, whence) {
      return { ret: ERRNO_BADF, offset: 0n };
    }
    fd_tell() {
      return { ret: ERRNO_BADF, offset: 0n };
    }
    fd_allocate(offset, len) {
      return ERRNO_BADF;
    }
    fd_fdstat_get() {
      return { ret: 0, fdstat: new Fdstat(FILETYPE_DIRECTORY, 0) };
    }
    fd_readdir_single(cookie) {
      if (debug.enabled) {
        debug.log("readdir_single", cookie);
        debug.log(cookie, this.dir.contents.keys());
      }
      if (cookie == 0n) {
        return { ret: ERRNO_SUCCESS, dirent: new Dirent(1n, this.dir.ino, ".", FILETYPE_DIRECTORY) };
      } else if (cookie == 1n) {
        return { ret: ERRNO_SUCCESS, dirent: new Dirent(2n, this.dir.parent_ino(), "..", FILETYPE_DIRECTORY) };
      }
      if (cookie >= BigInt(this.dir.contents.size) + 2n) {
        return { ret: 0, dirent: null };
      }
      const [name, entry] = Array.from(this.dir.contents.entries())[Number(cookie - 2n)];
      return { ret: 0, dirent: new Dirent(cookie + 1n, entry.ino, name, entry.stat().filetype) };
    }
    path_filestat_get(flags, path_str) {
      const { ret: path_err, path } = Path.from(path_str);
      if (path == null) {
        return { ret: path_err, filestat: null };
      }
      const { ret, entry } = this.dir.get_entry_for_path(path);
      if (entry == null) {
        return { ret, filestat: null };
      }
      return { ret: 0, filestat: entry.stat() };
    }
    path_lookup(path_str, dirflags) {
      const { ret: path_ret, path } = Path.from(path_str);
      if (path == null) {
        return { ret: path_ret, inode_obj: null };
      }
      const { ret, entry } = this.dir.get_entry_for_path(path);
      if (entry == null) {
        return { ret, inode_obj: null };
      }
      return { ret: ERRNO_SUCCESS, inode_obj: entry };
    }
    path_open(dirflags, path_str, oflags, fs_rights_base, fs_rights_inheriting, fd_flags) {
      const { ret: path_ret, path } = Path.from(path_str);
      if (path == null) {
        return { ret: path_ret, fd_obj: null };
      }
      let { ret, entry } = this.dir.get_entry_for_path(path);
      if (entry == null) {
        if (ret != ERRNO_NOENT) {
          return { ret, fd_obj: null };
        }
        if ((oflags & OFLAGS_CREAT) == OFLAGS_CREAT) {
          const { ret: ret2, entry: new_entry } = this.dir.create_entry_for_path(path_str, (oflags & OFLAGS_DIRECTORY) == OFLAGS_DIRECTORY);
          if (new_entry == null) {
            return { ret: ret2, fd_obj: null };
          }
          entry = new_entry;
        } else {
          return { ret: ERRNO_NOENT, fd_obj: null };
        }
      } else if ((oflags & OFLAGS_EXCL) == OFLAGS_EXCL) {
        return { ret: ERRNO_EXIST, fd_obj: null };
      }
      if ((oflags & OFLAGS_DIRECTORY) == OFLAGS_DIRECTORY && entry.stat().filetype !== FILETYPE_DIRECTORY) {
        return { ret: ERRNO_NOTDIR, fd_obj: null };
      }
      return entry.path_open(oflags, fs_rights_base, fd_flags);
    }
    path_create_directory(path) {
      return this.path_open(0, path, OFLAGS_CREAT | OFLAGS_DIRECTORY, 0n, 0n, 0).ret;
    }
    path_link(path_str, inode, allow_dir) {
      const { ret: path_ret, path } = Path.from(path_str);
      if (path == null) {
        return path_ret;
      }
      if (path.is_dir) {
        return ERRNO_NOENT;
      }
      const { ret: parent_ret, parent_entry, filename, entry } = this.dir.get_parent_dir_and_entry_for_path(path, true);
      if (parent_entry == null || filename == null) {
        return parent_ret;
      }
      if (entry != null) {
        const source_is_dir = inode.stat().filetype == FILETYPE_DIRECTORY;
        const target_is_dir = entry.stat().filetype == FILETYPE_DIRECTORY;
        if (source_is_dir && target_is_dir) {
          if (allow_dir && entry instanceof Directory) {
            if (entry.contents.size == 0) {
            } else {
              return ERRNO_NOTEMPTY;
            }
          } else {
            return ERRNO_EXIST;
          }
        } else if (source_is_dir && !target_is_dir) {
          return ERRNO_NOTDIR;
        } else if (!source_is_dir && target_is_dir) {
          return ERRNO_ISDIR;
        } else if (inode.stat().filetype == FILETYPE_REGULAR_FILE && entry.stat().filetype == FILETYPE_REGULAR_FILE) {
        } else {
          return ERRNO_EXIST;
        }
      }
      if (!allow_dir && inode.stat().filetype == FILETYPE_DIRECTORY) {
        return ERRNO_PERM;
      }
      parent_entry.contents.set(filename, inode);
      return ERRNO_SUCCESS;
    }
    path_unlink(path_str) {
      const { ret: path_ret, path } = Path.from(path_str);
      if (path == null) {
        return { ret: path_ret, inode_obj: null };
      }
      const { ret: parent_ret, parent_entry, filename, entry } = this.dir.get_parent_dir_and_entry_for_path(path, true);
      if (parent_entry == null || filename == null) {
        return { ret: parent_ret, inode_obj: null };
      }
      if (entry == null) {
        return { ret: ERRNO_NOENT, inode_obj: null };
      }
      parent_entry.contents.delete(filename);
      return { ret: ERRNO_SUCCESS, inode_obj: entry };
    }
    path_unlink_file(path_str) {
      const { ret: path_ret, path } = Path.from(path_str);
      if (path == null) {
        return path_ret;
      }
      const { ret: parent_ret, parent_entry, filename, entry } = this.dir.get_parent_dir_and_entry_for_path(path, false);
      if (parent_entry == null || filename == null || entry == null) {
        return parent_ret;
      }
      if (entry.stat().filetype === FILETYPE_DIRECTORY) {
        return ERRNO_ISDIR;
      }
      parent_entry.contents.delete(filename);
      return ERRNO_SUCCESS;
    }
    path_remove_directory(path_str) {
      const { ret: path_ret, path } = Path.from(path_str);
      if (path == null) {
        return path_ret;
      }
      const { ret: parent_ret, parent_entry, filename, entry } = this.dir.get_parent_dir_and_entry_for_path(path, false);
      if (parent_entry == null || filename == null || entry == null) {
        return parent_ret;
      }
      if (!(entry instanceof Directory) || entry.stat().filetype !== FILETYPE_DIRECTORY) {
        return ERRNO_NOTDIR;
      }
      if (entry.contents.size !== 0) {
        return ERRNO_NOTEMPTY;
      }
      if (!parent_entry.contents.delete(filename)) {
        return ERRNO_NOENT;
      }
      return ERRNO_SUCCESS;
    }
    fd_filestat_get() {
      return { ret: 0, filestat: this.dir.stat() };
    }
    fd_filestat_set_size(size) {
      return ERRNO_BADF;
    }
    fd_read(size) {
      return { ret: ERRNO_BADF, data: new Uint8Array() };
    }
    fd_pread(size, offset) {
      return { ret: ERRNO_BADF, data: new Uint8Array() };
    }
    fd_write(data) {
      return { ret: ERRNO_BADF, nwritten: 0 };
    }
    fd_pwrite(data, offset) {
      return { ret: ERRNO_BADF, nwritten: 0 };
    }
    constructor(dir) {
      super();
      this.dir = dir;
    }
  };
  var PreopenDirectory = class extends OpenDirectory {
    fd_prestat_get() {
      return { ret: 0, prestat: Prestat.dir(this.prestat_name) };
    }
    constructor(name, contents) {
      super(new Directory(contents));
      this.prestat_name = name;
    }
  };
  var File = class extends Inode {
    path_open(oflags, fs_rights_base, fd_flags) {
      if (this.readonly && (fs_rights_base & BigInt(RIGHTS_FD_WRITE)) == BigInt(RIGHTS_FD_WRITE)) {
        return { ret: ERRNO_PERM, fd_obj: null };
      }
      if ((oflags & OFLAGS_TRUNC) == OFLAGS_TRUNC) {
        if (this.readonly) return { ret: ERRNO_PERM, fd_obj: null };
        this.data = new Uint8Array([]);
      }
      const file = new OpenFile(this);
      if (fd_flags & FDFLAGS_APPEND) file.fd_seek(0n, WHENCE_END);
      return { ret: ERRNO_SUCCESS, fd_obj: file };
    }
    get size() {
      return BigInt(this.data.byteLength);
    }
    stat() {
      return new Filestat(this.ino, FILETYPE_REGULAR_FILE, this.size);
    }
    constructor(data, options) {
      super();
      this.data = new Uint8Array(data);
      this.readonly = !!options?.readonly;
    }
  };
  var Path = class Path2 {
    static from(path) {
      const self2 = new Path2();
      self2.is_dir = path.endsWith("/");
      if (path.startsWith("/")) {
        return { ret: ERRNO_NOTCAPABLE, path: null };
      }
      if (path.includes("\0")) {
        return { ret: ERRNO_INVAL, path: null };
      }
      for (const component of path.split("/")) {
        if (component === "" || component === ".") {
          continue;
        }
        if (component === "..") {
          if (self2.parts.pop() == void 0) {
            return { ret: ERRNO_NOTCAPABLE, path: null };
          }
          continue;
        }
        self2.parts.push(component);
      }
      return { ret: ERRNO_SUCCESS, path: self2 };
    }
    to_path_string() {
      let s = this.parts.join("/");
      if (this.is_dir) {
        s += "/";
      }
      return s;
    }
    constructor() {
      this.parts = [];
      this.is_dir = false;
    }
  };
  var Directory = class _Directory extends Inode {
    parent_ino() {
      if (this.parent == null) {
        return Inode.root_ino();
      }
      return this.parent.ino;
    }
    path_open(oflags, fs_rights_base, fd_flags) {
      return { ret: ERRNO_SUCCESS, fd_obj: new OpenDirectory(this) };
    }
    stat() {
      return new Filestat(this.ino, FILETYPE_DIRECTORY, 0n);
    }
    get_entry_for_path(path) {
      let entry = this;
      for (const component of path.parts) {
        if (!(entry instanceof _Directory)) {
          return { ret: ERRNO_NOTDIR, entry: null };
        }
        const child = entry.contents.get(component);
        if (child !== void 0) {
          entry = child;
        } else {
          debug.log(component);
          return { ret: ERRNO_NOENT, entry: null };
        }
      }
      if (path.is_dir) {
        if (entry.stat().filetype != FILETYPE_DIRECTORY) {
          return { ret: ERRNO_NOTDIR, entry: null };
        }
      }
      return { ret: ERRNO_SUCCESS, entry };
    }
    get_parent_dir_and_entry_for_path(path, allow_undefined) {
      const filename = path.parts.pop();
      if (filename === void 0) {
        return { ret: ERRNO_INVAL, parent_entry: null, filename: null, entry: null };
      }
      const { ret: entry_ret, entry: parent_entry } = this.get_entry_for_path(path);
      if (parent_entry == null) {
        return { ret: entry_ret, parent_entry: null, filename: null, entry: null };
      }
      if (!(parent_entry instanceof _Directory)) {
        return { ret: ERRNO_NOTDIR, parent_entry: null, filename: null, entry: null };
      }
      const entry = parent_entry.contents.get(filename);
      if (entry === void 0) {
        if (!allow_undefined) {
          return { ret: ERRNO_NOENT, parent_entry: null, filename: null, entry: null };
        } else {
          return { ret: ERRNO_SUCCESS, parent_entry, filename, entry: null };
        }
      }
      if (path.is_dir) {
        if (entry.stat().filetype != FILETYPE_DIRECTORY) {
          return { ret: ERRNO_NOTDIR, parent_entry: null, filename: null, entry: null };
        }
      }
      return { ret: ERRNO_SUCCESS, parent_entry, filename, entry };
    }
    create_entry_for_path(path_str, is_dir) {
      const { ret: path_ret, path } = Path.from(path_str);
      if (path == null) {
        return { ret: path_ret, entry: null };
      }
      let { ret: parent_ret, parent_entry, filename, entry } = this.get_parent_dir_and_entry_for_path(path, true);
      if (parent_entry == null || filename == null) {
        return { ret: parent_ret, entry: null };
      }
      if (entry != null) {
        return { ret: ERRNO_EXIST, entry: null };
      }
      debug.log("create", path);
      let new_child;
      if (!is_dir) {
        new_child = new File(new ArrayBuffer(0));
      } else {
        new_child = new _Directory(/* @__PURE__ */ new Map());
      }
      parent_entry.contents.set(filename, new_child);
      entry = new_child;
      return { ret: ERRNO_SUCCESS, entry };
    }
    constructor(contents) {
      super();
      this.parent = null;
      if (contents instanceof Array) {
        this.contents = new Map(contents);
      } else {
        this.contents = contents;
      }
      for (const entry of this.contents.values()) {
        if (entry instanceof _Directory) {
          entry.parent = this;
        }
      }
    }
  };
  var ConsoleStdout = class _ConsoleStdout extends Fd {
    fd_filestat_get() {
      const filestat = new Filestat(this.ino, FILETYPE_CHARACTER_DEVICE, BigInt(0));
      return { ret: 0, filestat };
    }
    fd_fdstat_get() {
      const fdstat = new Fdstat(FILETYPE_CHARACTER_DEVICE, 0);
      fdstat.fs_rights_base = BigInt(RIGHTS_FD_WRITE);
      return { ret: 0, fdstat };
    }
    fd_write(data) {
      this.write(data);
      return { ret: 0, nwritten: data.byteLength };
    }
    static lineBuffered(write) {
      const dec = new TextDecoder("utf-8", { fatal: false });
      let line_buf = "";
      return new _ConsoleStdout((buffer) => {
        line_buf += dec.decode(buffer, { stream: true });
        const lines = line_buf.split("\n");
        for (const [i, line] of lines.entries()) {
          if (i < lines.length - 1) {
            write(line);
          } else {
            line_buf = line;
          }
        }
      });
    }
    constructor(write) {
      super();
      this.ino = Inode.issue_ino();
      this.write = write;
    }
  };

  // ../linux/node_modules/@oligami/browser_wasi_shim-threads/dist/browser-wasi-shim-threads.es.js
  var ERRNO_SUCCESS2 = 0;
  var ERRNO_BADF2 = 8;
  var ERRNO_NAMETOOLONG2 = 37;
  var ERRNO_NOTSUP2 = 58;
  var ERRNO_OVERFLOW = 61;
  var Iovec2 = class _Iovec {
    static read_bytes(view, ptr) {
      const iovec = new _Iovec();
      iovec.buf = view.getUint32(ptr, true);
      iovec.buf_len = view.getUint32(ptr + 4, true);
      return iovec;
    }
    static read_bytes_array(view, ptr, len) {
      const iovecs = [];
      for (let i = 0; i < len; i++) {
        iovecs.push(_Iovec.read_bytes(view, ptr + 8 * i));
      }
      return iovecs;
    }
  };
  var SUBCLOCKFLAGS_SUBSCRIPTION_CLOCK_ABSTIME2 = 1 << 0;
  var Debug3 = class Debug4 {
    enable(enabled) {
      this.log = createLogger2(enabled === void 0 ? true : enabled, this.prefix);
    }
    get enabled() {
      return this.isEnabled;
    }
    constructor(isEnabled) {
      this.isEnabled = isEnabled;
      this.prefix = "wasi:";
      this.enable(isEnabled);
    }
  };
  function createLogger2(enabled, prefix) {
    if (enabled) {
      const a = console.log.bind(console, "%c%s", "color: #265BA0", prefix);
      return a;
    } else {
      return () => {
      };
    }
  }
  new Debug3(false);
  var WASIFarmPark = class {
    fds;
    stdin;
    stdout;
    stderr;
    default_allow_fds;
    constructor(fds, stdin, stdout, stderr, default_allow_fds) {
      this.fds = fds;
      this.stdin = stdin;
      this.stdout = stdout;
      this.stderr = stderr;
      this.default_allow_fds = default_allow_fds;
      this.fds_map = new Array(fds.length);
      for (let i = 0; i < fds.length; i++) {
        this.fds_map[i] = [];
      }
    }
    get_new_fd_lock = new Array();
    fds_map;
    async get_new_fd() {
      const promise = new Promise((resolve) => {
        const len = this.get_new_fd_lock.push(async () => {
          let ret = -1;
          for (let i = 0; i < this.fds.length; i++) {
            if (this.fds[i] === void 0) {
              ret = i;
              break;
            }
          }
          if (ret === -1) {
            ret = this.fds.length;
            this.fds.push(void 0);
            this.fds_map.push([]);
          }
          const [can, promise2] = this.can_set_new_fd(ret);
          if (!can) {
            await promise2;
          }
          resolve([async () => {
            this.get_new_fd_lock.shift();
            const fn = this.get_new_fd_lock[0];
            if (fn !== void 0) {
              fn();
            }
            await this.notify_set_fd(ret);
          }, ret]);
        });
        if (len === 1) {
          this.get_new_fd_lock[0]();
        }
      });
      return promise;
    }
    fd_advise(fd) {
      if (this.fds[fd] !== void 0) {
        return ERRNO_SUCCESS2;
      }
      return ERRNO_BADF2;
    }
    fd_allocate(fd, offset, len) {
      if (this.fds[fd] !== void 0) {
        return this.fds[fd].fd_allocate(offset, len);
      }
      return ERRNO_BADF2;
    }
    async fd_close(fd) {
      if (this.fds[fd] !== void 0) {
        const ret = this.fds[fd].fd_close();
        this.fds[fd] = void 0;
        await this.notify_rm_fd(fd);
        return ret;
      }
      return ERRNO_BADF2;
    }
    fd_datasync(fd) {
      if (this.fds[fd] !== void 0) {
        return this.fds[fd].fd_sync();
      }
      return ERRNO_BADF2;
    }
    fd_fdstat_get(fd) {
      if (this.fds[fd] !== void 0) {
        const { ret, fdstat } = this.fds[fd].fd_fdstat_get();
        if (fdstat != null) {
          return [fdstat, ret];
        }
        return [void 0, ret];
      }
      return [void 0, ERRNO_BADF2];
    }
    fd_fdstat_set_flags(fd, flags) {
      if (this.fds[fd] !== void 0) {
        return this.fds[fd].fd_fdstat_set_flags(flags);
      }
      return ERRNO_BADF2;
    }
    fd_fdstat_set_rights(fd, fs_rights_base, fs_rights_inheriting) {
      if (this.fds[fd] !== void 0) {
        return this.fds[fd].fd_fdstat_set_rights(fs_rights_base, fs_rights_inheriting);
      }
      return ERRNO_BADF2;
    }
    fd_filestat_get(fd) {
      if (this.fds[fd] !== void 0) {
        const { ret, filestat } = this.fds[fd].fd_filestat_get();
        if (filestat != null) {
          return [filestat, ret];
        }
        return [void 0, ret];
      }
      return [void 0, ERRNO_BADF2];
    }
    fd_filestat_set_size(fd, size) {
      if (this.fds[fd] !== void 0) {
        return this.fds[fd].fd_filestat_set_size(size);
      }
      return ERRNO_BADF2;
    }
    fd_filestat_set_times(fd, atim, mtim, fst_flags) {
      if (this.fds[fd] !== void 0) {
        return this.fds[fd].fd_filestat_set_times(atim, mtim, fst_flags);
      }
      return ERRNO_BADF2;
    }
    fd_pread(fd, iovecs, offset) {
      if (this.fds[fd] !== void 0) {
        let nread = 0;
        let buffer8 = new Uint8Array(0);
        for (const iovec of iovecs) {
          const { ret, data } = this.fds[fd].fd_pread(iovec.buf_len, offset);
          if (ret !== ERRNO_SUCCESS2) {
            return [[nread, buffer8], ret];
          }
          const new_buffer = new Uint8Array(buffer8.byteLength + data.byteLength);
          new_buffer.set(buffer8);
          new_buffer.set(data, buffer8.byteLength);
          buffer8 = new_buffer;
          nread += data.byteLength;
          if (data.byteLength !== iovec.buf_len) {
            break;
          }
        }
        return [[nread, buffer8], ERRNO_SUCCESS2];
      }
      return [void 0, ERRNO_BADF2];
    }
    fd_prestat_get(fd) {
      if (this.fds[fd] !== void 0) {
        const { ret, prestat } = this.fds[fd].fd_prestat_get();
        if (prestat != null) {
          return [prestat, ret];
        }
        return [void 0, ret];
      }
      return [void 0, ERRNO_BADF2];
    }
    fd_prestat_dir_name(fd, path_len) {
      if (this.fds[fd] !== void 0) {
        const { ret, prestat } = this.fds[fd].fd_prestat_get();
        if (prestat) {
          const prestat_dir_name = prestat.inner.pr_name;
          if (prestat_dir_name.length <= path_len) {
            return [prestat_dir_name, ret];
          }
          return [prestat_dir_name.slice(0, path_len), ERRNO_NAMETOOLONG2];
        }
        return [void 0, ret];
      }
      return [void 0, ERRNO_BADF2];
    }
    fd_pwrite(fd, write_data, offset) {
      if (this.fds[fd] !== void 0) {
        const { ret, nwritten } = this.fds[fd].fd_pwrite(write_data, offset);
        return [nwritten, ret];
      }
      return [void 0, ERRNO_BADF2];
    }
    fd_read(fd, iovecs) {
      if (this.fds[fd] !== void 0) {
        let nread = 0;
        let buffer8 = new Uint8Array(0);
        for (const iovec of iovecs) {
          const { ret, data } = this.fds[fd].fd_read(iovec.buf_len);
          if (ret !== ERRNO_SUCCESS2) {
            return [[nread, buffer8], ret];
          }
          const new_buffer = new Uint8Array(buffer8.byteLength + data.byteLength);
          new_buffer.set(buffer8);
          new_buffer.set(data, buffer8.byteLength);
          buffer8 = new_buffer;
          nread += data.byteLength;
          if (data.byteLength !== iovec.buf_len) {
            break;
          }
        }
        return [[nread, buffer8], ERRNO_SUCCESS2];
      }
      return [void 0, ERRNO_BADF2];
    }
    fd_readdir(fd, buf_len, cookie) {
      if (this.fds[fd] !== void 0) {
        const array = new Uint8Array(buf_len);
        let buf_used = 0;
        let offset = 0;
        while (true) {
          const { ret, dirent } = this.fds[fd].fd_readdir_single(cookie);
          if (ret !== ERRNO_SUCCESS2) {
            return [[array, buf_used], ret];
          }
          if (dirent == null) {
            break;
          }
          if (buf_len - buf_used < dirent.head_length()) {
            buf_used = buf_len;
            break;
          }
          const head_bytes = new ArrayBuffer(dirent.head_length());
          dirent.write_head_bytes(new DataView(head_bytes), 0);
          array.set(new Uint8Array(head_bytes).slice(0, Math.min(head_bytes.byteLength, buf_len - buf_used)), offset);
          offset += head_bytes.byteLength;
          buf_used += head_bytes.byteLength;
          if (buf_len - buf_used < dirent.name_length()) {
            buf_used = buf_len;
            break;
          }
          dirent.write_name_bytes(array, offset, buf_len - buf_used);
          offset += dirent.name_length();
          buf_used += dirent.name_length();
          cookie = dirent.d_next;
        }
        return [[array, buf_used], ERRNO_SUCCESS2];
      }
      return [void 0, ERRNO_BADF2];
    }
    fd_seek(fd, offset, whence) {
      if (this.fds[fd] !== void 0) {
        const { ret, offset: new_offset } = this.fds[fd].fd_seek(offset, whence);
        return [new_offset, ret];
      }
      return [void 0, ERRNO_BADF2];
    }
    fd_sync(fd) {
      if (this.fds[fd] !== void 0) {
        return this.fds[fd].fd_sync();
      }
      return ERRNO_BADF2;
    }
    fd_tell(fd) {
      if (this.fds[fd] !== void 0) {
        const { ret, offset } = this.fds[fd].fd_tell();
        return [offset, ret];
      }
      return [void 0, ERRNO_BADF2];
    }
    async fd_write(fd, write_data) {
      if (this.fds[fd] !== void 0) {
        const fd_ret = this.fds[fd].fd_write(write_data);
        let ret;
        let nwritten;
        if (fd_ret instanceof Promise) {
          ({ ret, nwritten } = await fd_ret);
        } else {
          ({ ret, nwritten } = fd_ret);
        }
        return [nwritten, ret];
      }
      return [void 0, ERRNO_BADF2];
    }
    path_create_directory(fd, path) {
      if (this.fds[fd] !== void 0) {
        return this.fds[fd].path_create_directory(path);
      }
      return ERRNO_BADF2;
    }
    path_filestat_get(fd, flags, path) {
      if (this.fds[fd] !== void 0) {
        const { ret, filestat } = this.fds[fd].path_filestat_get(flags, path);
        if (filestat != null) {
          return [filestat, ret];
        }
        return [void 0, ret];
      }
      return [void 0, ERRNO_BADF2];
    }
    path_filestat_set_times(fd, flags, path, atim, mtim, fst_flags) {
      if (this.fds[fd] !== void 0) {
        return this.fds[fd].path_filestat_set_times(flags, path, atim, mtim, fst_flags);
      }
      return ERRNO_BADF2;
    }
    path_link(old_fd, old_flags, old_path, new_fd, new_path) {
      if (this.fds[old_fd] !== void 0 && this.fds[new_fd] !== void 0) {
        const { ret, inode_obj } = this.fds[old_fd].path_lookup(old_path, old_flags);
        if (inode_obj == null) {
          return ret;
        }
        return this.fds[new_fd].path_link(new_path, inode_obj, false);
      }
      return ERRNO_BADF2;
    }
    async path_open(fd, dirflags, path, oflags, fs_rights_base, fs_rights_inheriting, fs_flags) {
      if (this.fds[fd] !== void 0) {
        const { ret, fd_obj } = this.fds[fd].path_open(dirflags, path, oflags, fs_rights_base, fs_rights_inheriting, fs_flags);
        if (ret !== ERRNO_SUCCESS2) {
          return [void 0, ret];
        }
        const [resolve, opened_fd] = await this.get_new_fd();
        if (!fd_obj) {
          throw "fd_obj should not be null";
        }
        this.fds[opened_fd] = fd_obj;
        await resolve();
        return [opened_fd, ERRNO_SUCCESS2];
      }
      return [void 0, ERRNO_BADF2];
    }
    path_readlink(fd, path, buf_len) {
      if (this.fds[fd] !== void 0) {
        const { ret, data } = this.fds[fd].path_readlink(path);
        if (data != null) {
          const data_buf = new TextEncoder().encode(data);
          if (data_buf.byteLength > buf_len) {
            return [data_buf.slice(0, buf_len), ERRNO_OVERFLOW];
          }
          return [data_buf, ret];
        }
        return [void 0, ret];
      }
      return [void 0, ERRNO_BADF2];
    }
    path_remove_directory(fd, path) {
      if (this.fds[fd] !== void 0) {
        return this.fds[fd].path_remove_directory(path);
      }
      return ERRNO_BADF2;
    }
    path_rename(old_fd, old_path, new_fd, new_path) {
      if (this.fds[old_fd] !== void 0 && this.fds[new_fd] !== void 0) {
        let { ret, inode_obj } = this.fds[old_fd].path_unlink(old_path);
        if (inode_obj == null) {
          return ret;
        }
        ret = this.fds[new_fd].path_link(new_path, inode_obj, true);
        if (ret !== ERRNO_SUCCESS2) {
          if (this.fds[old_fd].path_link(old_path, inode_obj, true) !== ERRNO_SUCCESS2) {
            throw "path_link should always return success when relinking an inode back to the original place";
          }
        }
        return ret;
      }
      return ERRNO_BADF2;
    }
    path_symlink(_old_path, fd, _new_path) {
      if (this.fds[fd] !== void 0) {
        return ERRNO_NOTSUP2;
      }
      return ERRNO_BADF2;
    }
    path_unlink_file(fd, path) {
      if (this.fds[fd] !== void 0) {
        return this.fds[fd].path_unlink_file(path);
      }
      return ERRNO_BADF2;
    }
  };
  var AllocatorUseArrayBuffer = class _AllocatorUseArrayBuffer {
    share_arrays_memory;
    constructor(share_arrays_memory = new SharedArrayBuffer(10 * 1024 * 1024)) {
      this.share_arrays_memory = share_arrays_memory;
      const view = new Int32Array(this.share_arrays_memory);
      Atomics.store(view, 0, 0);
      Atomics.store(view, 1, 0);
      Atomics.store(view, 2, 12);
    }
    static init_self(sl) {
      return new _AllocatorUseArrayBuffer(sl.share_arrays_memory);
    }
    async async_write(data, memory, ret_ptr) {
      const view = new Int32Array(this.share_arrays_memory);
      while (true) {
        let lock;
        const { value } = Atomics.waitAsync(view, 0, 1);
        if (value instanceof Promise) {
          lock = await value;
        } else {
          lock = value;
        }
        if (lock === "timed-out") {
          throw new Error("timed-out lock");
        }
        const old = Atomics.compareExchange(view, 0, 0, 1);
        if (old !== 0) {
          continue;
        }
        const ret = this.write_inner(data, memory, ret_ptr);
        Atomics.store(view, 0, 0);
        Atomics.notify(view, 0, 1);
        return ret;
      }
    }
    block_write(data, memory, ret_ptr) {
      while (true) {
        const view = new Int32Array(this.share_arrays_memory);
        const lock = Atomics.wait(view, 0, 1);
        if (lock === "timed-out") {
          throw new Error("timed-out lock");
        }
        const old = Atomics.compareExchange(view, 0, 0, 1);
        if (old !== 0) {
          continue;
        }
        const ret = this.write_inner(data, memory, ret_ptr);
        Atomics.store(view, 0, 0);
        Atomics.notify(view, 0, 1);
        return ret;
      }
    }
    write_inner(data, memory, ret_ptr) {
      const view = new Int32Array(this.share_arrays_memory);
      const view8 = new Uint8Array(this.share_arrays_memory);
      const old_num = Atomics.add(view, 1, 1);
      let share_arrays_memory_kept;
      if (old_num === 0) {
        share_arrays_memory_kept = Atomics.store(view, 2, 12);
      } else {
        share_arrays_memory_kept = Atomics.load(view, 2);
      }
      const memory_len = this.share_arrays_memory.byteLength;
      const len = data.byteLength;
      const new_memory_len = share_arrays_memory_kept + len;
      if (memory_len < new_memory_len) {
        throw new Error("size is bigger than memory. \nTODO! fix memory limit. support big size another way.");
      }
      let data8;
      if (data instanceof Uint8Array) {
        data8 = data;
      } else if (data instanceof Uint32Array) {
        const tmp = new ArrayBuffer(data.byteLength);
        new Uint32Array(tmp).set(data);
        data8 = new Uint8Array(tmp);
      }
      view8.set(new Uint8Array(data8), share_arrays_memory_kept);
      Atomics.store(view, 2, new_memory_len);
      const memory_view = new Int32Array(memory);
      Atomics.store(memory_view, ret_ptr, share_arrays_memory_kept);
      Atomics.store(memory_view, ret_ptr + 1, len);
      return [share_arrays_memory_kept, len];
    }
    free(_pointer, _len) {
      Atomics.sub(new Int32Array(this.share_arrays_memory), 1, 1);
    }
    get_memory(ptr, len) {
      const data = new ArrayBuffer(len);
      const view = new Uint8Array(data);
      view.set(new Uint8Array(this.share_arrays_memory).slice(ptr, ptr + len));
      return data;
    }
    use_defined_memory(ptr, len, data) {
      const memory = new Uint8Array(this.share_arrays_memory);
      memory.set(new Uint8Array(data).slice(0, len), ptr);
    }
    get_object() {
      return { share_arrays_memory: this.share_arrays_memory };
    }
  };
  var ToRefSenderUseArrayBuffer = class {
    share_arrays_memory;
    data_size;
    constructor(data_size, max_share_arrays_memory = 100 * 1024, share_arrays_memory) {
      this.data_size = data_size;
      if (share_arrays_memory) {
        this.share_arrays_memory = share_arrays_memory;
      } else {
        this.share_arrays_memory = new SharedArrayBuffer(max_share_arrays_memory);
      }
      const view = new Int32Array(this.share_arrays_memory);
      Atomics.store(view, 0, 0);
      Atomics.store(view, 1, 0);
      Atomics.store(view, 2, 12);
    }
    static init_self_inner(sl) {
      return { data_size: sl.data_size, max_share_arrays_memory: sl.share_arrays_memory.byteLength, share_arrays_memory: sl.share_arrays_memory };
    }
    async async_lock() {
      const view = new Int32Array(this.share_arrays_memory);
      while (true) {
        let lock;
        const { value } = Atomics.waitAsync(view, 0, 1);
        if (value instanceof Promise) {
          lock = await value;
        } else {
          lock = value;
        }
        if (lock === "timed-out") {
          throw new Error("timed-out lock");
        }
        const old = Atomics.compareExchange(view, 0, 0, 1);
        if (old !== 0) {
          continue;
        }
        break;
      }
    }
    block_lock() {
      while (true) {
        const view = new Int32Array(this.share_arrays_memory);
        const lock = Atomics.wait(view, 0, 1);
        if (lock === "timed-out") {
          throw new Error("timed-out lock");
        }
        const old = Atomics.compareExchange(view, 0, 0, 1);
        if (old !== 0) {
          continue;
        }
        break;
      }
    }
    release_lock() {
      const view = new Int32Array(this.share_arrays_memory);
      Atomics.store(view, 0, 0);
      Atomics.notify(view, 0, 1);
    }
    async async_send(targets, data) {
      await this.async_lock();
      const view = new Int32Array(this.share_arrays_memory);
      const used_len = Atomics.load(view, 2);
      const data_len = data.byteLength;
      if (data_len !== this.data_size) {
        throw new Error(`invalid data size: ${data_len} !== ${this.data_size}`);
      }
      const new_used_len = used_len + data_len + 8 + targets.length * 4;
      if (new_used_len > this.share_arrays_memory.byteLength) {
        throw new Error("over memory");
      }
      Atomics.store(view, 2, new_used_len);
      const header = new Int32Array(this.share_arrays_memory, used_len);
      header[0] = targets.length;
      header[1] = targets.length;
      header.set(targets, 2);
      const data_view = new Uint32Array(this.share_arrays_memory, used_len + 8 + targets.length * 4);
      data_view.set(data);
      Atomics.add(view, 1, 1);
      this.release_lock();
    }
    get_data(id) {
      const view = new Int32Array(this.share_arrays_memory);
      const data_num_tmp = Atomics.load(view, 1);
      if (data_num_tmp === 0) {
        return void 0;
      }
      this.block_lock();
      const data_num = Atomics.load(view, 1);
      const return_data = [];
      let offset = 12;
      for (let i = 0; i < data_num; i++) {
        const header = new Int32Array(this.share_arrays_memory, offset);
        const target_num = header[1];
        const targets = new Int32Array(this.share_arrays_memory, offset + 8, target_num);
        const data_len = this.data_size;
        if (targets.includes(id)) {
          const data = new Uint32Array(this.share_arrays_memory, offset + 8 + target_num * 4, data_len / 4);
          return_data.push(new Uint32Array([...data]));
          const target_index = targets.indexOf(id);
          Atomics.store(targets, target_index, -1);
          const old_left_targets_num = Atomics.sub(header, 0, 1);
          if (old_left_targets_num === 1) {
            Atomics.sub(view, 1, 1);
            const used_len = Atomics.load(view, 2);
            const new_used_len = used_len - data_len - 8 - target_num * 4;
            Atomics.store(view, 2, new_used_len);
            const next_data_offset = offset + data_len + 8 + target_num * 4;
            const next_tail = new Int32Array(this.share_arrays_memory, next_data_offset);
            const now_tail = new Int32Array(this.share_arrays_memory, offset);
            now_tail.set(next_tail);
          } else {
            offset += data_len + 8 + target_num * 4;
          }
        } else {
          offset += data_len + 8 + target_num * 4;
        }
      }
      if (offset !== Atomics.load(view, 2)) {
        throw new Error(`invalid offset: ${offset} !== ${Atomics.load(view, 2)}`);
      }
      this.release_lock();
      return return_data;
    }
  };
  var FdCloseSenderUseArrayBuffer = class _FdCloseSenderUseArrayBuffer extends ToRefSenderUseArrayBuffer {
    constructor(max_share_arrays_memory, share_arrays_memory) {
      super(4, max_share_arrays_memory, share_arrays_memory);
    }
    async send(targets, fd) {
      if (targets === void 0 || targets.length === 0) {
        throw new Error("targets is empty");
      }
      await this.async_send(targets, new Uint32Array([fd]));
    }
    get(id) {
      const data = this.get_data(id);
      if (data === void 0) {
        return void 0;
      }
      const array = [];
      for (const i of data) {
        array.push(i[0]);
      }
      return array;
    }
    static init_self(sl) {
      const sel = ToRefSenderUseArrayBuffer.init_self_inner(sl);
      return new _FdCloseSenderUseArrayBuffer(sel.max_share_arrays_memory, sel.share_arrays_memory);
    }
  };
  var fd_func_sig_u32_size = 18;
  var fd_func_sig_bytes = fd_func_sig_u32_size * 4;
  var WASIFarmParkUseArrayBuffer = class extends WASIFarmPark {
    allocator;
    lock_fds;
    fds_len_and_num;
    listen_fds = [];
    fd_func_sig;
    listen_base_handle;
    base_func_util;
    fd_close_receiver;
    constructor(fds, stdin, stdout, stderr, default_allow_fds, allocator_size, max_fds_len = 128) {
      super(fds, stdin, stdout, stderr, default_allow_fds);
      if (allocator_size === void 0) {
        this.allocator = new AllocatorUseArrayBuffer();
      } else {
        this.allocator = new AllocatorUseArrayBuffer(new SharedArrayBuffer(allocator_size));
      }
      this.lock_fds = new SharedArrayBuffer(4 * max_fds_len * 3);
      this.fd_func_sig = new SharedArrayBuffer(fd_func_sig_u32_size * 4 * max_fds_len);
      this.fds_len_and_num = new SharedArrayBuffer(8);
      const view = new Int32Array(this.fds_len_and_num);
      Atomics.store(view, 0, fds.length);
      Atomics.store(view, 1, 0);
      this.fd_close_receiver = new FdCloseSenderUseArrayBuffer();
      this.base_func_util = new SharedArrayBuffer(28);
    }
    get_ref() {
      return { allocator: this.allocator, lock_fds: this.lock_fds, fds_len_and_num: this.fds_len_and_num, fd_func_sig: this.fd_func_sig, base_func_util: this.base_func_util, fd_close_receiver: this.fd_close_receiver, stdin: this.stdin, stdout: this.stdout, stderr: this.stderr, default_fds: this.default_allow_fds };
    }
    async notify_set_fd(fd) {
      if (this.fds[fd] === void 0) {
        throw new Error("fd is not defined");
      }
      if (fd >= 128) {
        throw new Error("fd is too big. expand is not supported yet");
      }
      if (this.listen_fds[fd] !== void 0) {
        if (this.listen_fds[fd] instanceof Promise) {
          console.warn("fd is already set yet");
          await this.listen_fds[fd];
        }
      }
      this.listen_fds[fd] = this.listen_fd(fd);
      const view = new Int32Array(this.fds_len_and_num);
      Atomics.store(view, 0, this.fds.length);
    }
    async notify_rm_fd(fd) {
      (async () => {
        await this.listen_fds[fd];
        this.listen_fds[fd] = void 0;
      })();
      await this.fd_close_receiver.send(this.fds_map[fd], fd);
      this.fds_map[fd] = [];
    }
    can_set_new_fd(fd) {
      if (this.listen_fds[fd] instanceof Promise) {
        return [false, this.listen_fds[fd]];
      }
      return [true, void 0];
    }
    listen() {
      this.listen_fds = [];
      for (let n = 0; n < this.fds.length; n++) {
        this.listen_fds.push(this.listen_fd(n));
      }
      this.listen_base_handle = this.listen_base();
    }
    async listen_base() {
      const lock_view = new Int32Array(this.base_func_util);
      Atomics.store(lock_view, 0, 0);
      Atomics.store(lock_view, 1, 1);
      while (true) {
        const { value } = Atomics.waitAsync(lock_view, 1, 1);
        if (await value === "timed-out") {
          throw new Error("timed-out");
        }
        const func_number = Atomics.load(lock_view, 3);
        switch (func_number) {
          case 0: {
            const ptr = Atomics.load(lock_view, 4);
            const len = Atomics.load(lock_view, 5);
            const data = new Uint32Array(this.allocator.get_memory(ptr, len));
            this.allocator.free(ptr, len);
            const wasi_farm_ref_id = Atomics.load(lock_view, 6);
            for (let i = 0; i < len / 4; i++) {
              const fd = data[i];
              if (this.fds_map[fd] === void 0) {
                this.fds_map[fd] = [];
                console.error("listen_base fd is not defined");
              }
              this.fds_map[fd].push(wasi_farm_ref_id);
            }
            break;
          }
        }
        Atomics.store(lock_view, 1, 1);
        Atomics.store(lock_view, 2, 0);
        const num = Atomics.notify(lock_view, 2, 1);
        if (num !== 1) {
          if (num === 0) {
            console.warn("notify failed, waiter is late");
            continue;
          }
          throw new Error(`notify failed: ${num}`);
        }
      }
    }
    async listen_fd(fd_n) {
      const lock_view = new Int32Array(this.lock_fds, fd_n * 12);
      const bytes_offset = fd_n * fd_func_sig_bytes;
      const func_sig_view_u8 = new Uint8Array(this.fd_func_sig, bytes_offset);
      const func_sig_view_u16 = new Uint16Array(this.fd_func_sig, bytes_offset);
      const func_sig_view_i32 = new Int32Array(this.fd_func_sig, bytes_offset);
      const func_sig_view_u32 = new Int32Array(this.fd_func_sig, bytes_offset);
      const func_sig_view_u64 = new BigUint64Array(this.fd_func_sig, bytes_offset);
      const errno_offset = fd_func_sig_u32_size - 1;
      Atomics.store(lock_view, 0, 0);
      Atomics.store(lock_view, 1, 1);
      Atomics.store(func_sig_view_i32, errno_offset, -1);
      while (true) {
        const { value } = Atomics.waitAsync(lock_view, 1, 1);
        if (await value === "timed-out") {
          throw new Error("timed-out");
        }
        const set_error = (errno) => {
          Atomics.store(func_sig_view_i32, errno_offset, errno);
        };
        const func_number = Atomics.load(func_sig_view_u32, 0);
        switch (func_number) {
          case 7: {
            const fd = Atomics.load(func_sig_view_u32, 1);
            const error = this.fd_advise(fd);
            set_error(error);
            break;
          }
          case 8: {
            const fd = Atomics.load(func_sig_view_u32, 1);
            const offset = Atomics.load(func_sig_view_u64, 1);
            const len = Atomics.load(func_sig_view_u64, 2);
            const error = this.fd_allocate(fd, offset, len);
            set_error(error);
            break;
          }
          case 9: {
            const fd = Atomics.load(func_sig_view_u32, 1);
            const error = await this.fd_close(fd);
            set_error(error);
            break;
          }
          case 10: {
            const fd = Atomics.load(func_sig_view_u32, 1);
            const error = this.fd_datasync(fd);
            set_error(error);
            break;
          }
          case 11: {
            const fd = Atomics.load(func_sig_view_u32, 1);
            const [fdstat, ret] = this.fd_fdstat_get(fd);
            if (fdstat) {
              Atomics.store(func_sig_view_u8, 0, fdstat.fs_filetype);
              Atomics.store(func_sig_view_u16, 2, fdstat.fs_flags);
              Atomics.store(func_sig_view_u64, 1, fdstat.fs_rights_base);
              Atomics.store(func_sig_view_u64, 2, fdstat.fs_rights_inherited);
            }
            set_error(ret);
            break;
          }
          case 12: {
            const fd = Atomics.load(func_sig_view_u32, 1);
            const flags = Atomics.load(func_sig_view_u16, 4);
            const error = this.fd_fdstat_set_flags(fd, flags);
            set_error(error);
            break;
          }
          case 13: {
            const fd = Atomics.load(func_sig_view_u32, 1);
            const fs_rights_base = Atomics.load(func_sig_view_u64, 1);
            const fs_rights_inheriting = Atomics.load(func_sig_view_u64, 2);
            const error = this.fd_fdstat_set_rights(fd, fs_rights_base, fs_rights_inheriting);
            set_error(error);
            break;
          }
          case 14: {
            const fd = Atomics.load(func_sig_view_u32, 1);
            const [filestat, ret] = this.fd_filestat_get(fd);
            if (filestat) {
              Atomics.store(func_sig_view_u64, 0, filestat.dev);
              Atomics.store(func_sig_view_u64, 1, filestat.ino);
              Atomics.store(func_sig_view_u8, 16, filestat.filetype);
              Atomics.store(func_sig_view_u64, 3, filestat.nlink);
              Atomics.store(func_sig_view_u64, 4, filestat.size);
              Atomics.store(func_sig_view_u64, 5, filestat.atim);
              Atomics.store(func_sig_view_u64, 6, filestat.mtim);
              Atomics.store(func_sig_view_u64, 7, filestat.ctim);
            }
            set_error(ret);
            break;
          }
          case 15: {
            const fd = Atomics.load(func_sig_view_u32, 1);
            const size = Atomics.load(func_sig_view_u64, 1);
            const error = this.fd_filestat_set_size(fd, size);
            set_error(error);
            break;
          }
          case 16: {
            const fd = Atomics.load(func_sig_view_u32, 1);
            const atim = Atomics.load(func_sig_view_u64, 1);
            const mtim = Atomics.load(func_sig_view_u64, 2);
            const fst_flags = Atomics.load(func_sig_view_u16, 12);
            const error = this.fd_filestat_set_times(fd, atim, mtim, fst_flags);
            set_error(error);
            break;
          }
          case 17: {
            const fd = Atomics.load(func_sig_view_u32, 1);
            const iovs_ptr = Atomics.load(func_sig_view_u32, 2);
            const iovs_ptr_len = Atomics.load(func_sig_view_u32, 3);
            const offset = Atomics.load(func_sig_view_u64, 2);
            const data = new Uint32Array(this.allocator.get_memory(iovs_ptr, iovs_ptr_len));
            this.allocator.free(iovs_ptr, iovs_ptr_len);
            const iovecs = new Array();
            for (let i = 0; i < iovs_ptr_len; i += 8) {
              const iovec = new Iovec2();
              iovec.buf = data[i * 2];
              iovec.buf_len = data[i * 2 + 1];
              iovecs.push(iovec);
            }
            const [nread_and_buffer, error] = this.fd_pread(fd, iovecs, offset);
            const [nread, buffer8] = nread_and_buffer ?? [void 0, void 0];
            if (nread !== void 0) {
              Atomics.store(func_sig_view_u32, 0, nread);
            }
            if (buffer8) {
              await this.allocator.async_write(buffer8, this.fd_func_sig, fd * fd_func_sig_u32_size + 1);
            }
            set_error(error);
            break;
          }
          case 18: {
            const fd = Atomics.load(func_sig_view_u32, 1);
            const [prestat, ret] = this.fd_prestat_get(fd);
            if (prestat) {
              Atomics.store(func_sig_view_u32, 0, prestat.tag);
              Atomics.store(func_sig_view_u32, 1, prestat.inner.pr_name.byteLength);
            }
            set_error(ret);
            break;
          }
          case 19: {
            const fd = Atomics.load(func_sig_view_u32, 1);
            const path_len = Atomics.load(func_sig_view_u32, 2);
            const [prestat_dir_name, ret] = this.fd_prestat_dir_name(fd, path_len);
            if (prestat_dir_name && (ret === ERRNO_SUCCESS2 || ret === ERRNO_NAMETOOLONG2)) {
              await this.allocator.async_write(prestat_dir_name, this.fd_func_sig, fd * fd_func_sig_u32_size);
            }
            set_error(ret);
            break;
          }
          case 20: {
            const fd = Atomics.load(func_sig_view_u32, 1);
            const write_data_ptr = Atomics.load(func_sig_view_u32, 2);
            const write_data_len = Atomics.load(func_sig_view_u32, 3);
            const offset = Atomics.load(func_sig_view_u64, 2);
            const data = new Uint8Array(this.allocator.get_memory(write_data_ptr, write_data_len));
            this.allocator.free(write_data_ptr, write_data_len);
            const [nwritten, error] = this.fd_pwrite(fd, data, offset);
            if (nwritten !== void 0) {
              Atomics.store(func_sig_view_u32, 0, nwritten);
            }
            set_error(error);
            break;
          }
          case 21: {
            const fd = Atomics.load(func_sig_view_u32, 1);
            const iovs_ptr = Atomics.load(func_sig_view_u32, 2);
            const iovs_ptr_len = Atomics.load(func_sig_view_u32, 3);
            const iovs = new Uint32Array(this.allocator.get_memory(iovs_ptr, iovs_ptr_len));
            this.allocator.free(iovs_ptr, iovs_ptr_len);
            const iovecs = new Array();
            for (let i = 0; i < iovs_ptr_len; i += 8) {
              const iovec = new Iovec2();
              iovec.buf = iovs[i * 2];
              iovec.buf_len = iovs[i * 2 + 1];
              iovecs.push(iovec);
            }
            const [nread_and_buffer, error] = this.fd_read(fd, iovecs);
            const [nread, buffer8] = nread_and_buffer ?? [void 0, void 0];
            if (nread !== void 0) {
              Atomics.store(func_sig_view_u32, 0, nread);
            }
            if (buffer8) {
              await this.allocator.async_write(buffer8, this.fd_func_sig, fd * fd_func_sig_u32_size + 1);
            }
            set_error(error);
            break;
          }
          case 22: {
            const fd = Atomics.load(func_sig_view_u32, 1);
            const buf_len = Atomics.load(func_sig_view_u32, 2);
            const cookie = Atomics.load(func_sig_view_u64, 2);
            const [array_and_buf_used, error] = this.fd_readdir(fd, buf_len, cookie);
            const [array, buf_used] = array_and_buf_used ?? [void 0, void 0];
            if (array) {
              await this.allocator.async_write(array, this.fd_func_sig, fd * fd_func_sig_u32_size);
            }
            if (buf_used !== void 0) {
              Atomics.store(func_sig_view_u32, 2, buf_used);
            }
            set_error(error);
            break;
          }
          case 24: {
            const fd = Atomics.load(func_sig_view_u32, 1);
            const offset = Atomics.load(func_sig_view_u64, 1);
            const whence = Atomics.load(func_sig_view_u8, 16);
            const [new_offset, error] = this.fd_seek(fd, offset, whence);
            if (new_offset !== void 0) {
              Atomics.store(func_sig_view_u64, 0, new_offset);
            }
            set_error(error);
            break;
          }
          case 25: {
            const fd = Atomics.load(func_sig_view_u32, 1);
            const error = this.fd_sync(fd);
            set_error(error);
            break;
          }
          case 26: {
            const fd = Atomics.load(func_sig_view_u32, 1);
            const [offset, error] = this.fd_tell(fd);
            if (offset !== void 0) {
              Atomics.store(func_sig_view_u64, 0, offset);
            }
            set_error(error);
            break;
          }
          case 27: {
            const fd = Atomics.load(func_sig_view_u32, 1);
            const write_data_ptr = Atomics.load(func_sig_view_u32, 2);
            const write_data_len = Atomics.load(func_sig_view_u32, 3);
            const data = new Uint8Array(this.allocator.get_memory(write_data_ptr, write_data_len));
            this.allocator.free(write_data_ptr, write_data_len);
            const [nwritten, error] = await this.fd_write(fd, data);
            if (nwritten !== void 0) {
              Atomics.store(func_sig_view_u32, 0, nwritten);
            }
            set_error(error);
            break;
          }
          case 28: {
            const fd = Atomics.load(func_sig_view_u32, 1);
            const path_ptr = Atomics.load(func_sig_view_u32, 2);
            const path_len = Atomics.load(func_sig_view_u32, 3);
            const path = new Uint8Array(this.allocator.get_memory(path_ptr, path_len));
            const path_str = new TextDecoder().decode(path);
            this.allocator.free(path_ptr, path_len);
            const error = this.path_create_directory(fd, path_str);
            set_error(error);
            break;
          }
          case 29: {
            const fd = Atomics.load(func_sig_view_u32, 1);
            const flags = Atomics.load(func_sig_view_u32, 2);
            const path_ptr = Atomics.load(func_sig_view_u32, 3);
            const path_len = Atomics.load(func_sig_view_u32, 4);
            const path = new Uint8Array(this.allocator.get_memory(path_ptr, path_len));
            const path_str = new TextDecoder().decode(path);
            this.allocator.free(path_ptr, path_len);
            const [filestat, ret] = this.path_filestat_get(fd, flags, path_str);
            if (filestat) {
              Atomics.store(func_sig_view_u64, 0, filestat.dev);
              Atomics.store(func_sig_view_u64, 1, filestat.ino);
              Atomics.store(func_sig_view_u8, 16, filestat.filetype);
              Atomics.store(func_sig_view_u64, 3, filestat.nlink);
              Atomics.store(func_sig_view_u64, 4, filestat.size);
              Atomics.store(func_sig_view_u64, 5, filestat.atim);
              Atomics.store(func_sig_view_u64, 6, filestat.mtim);
              Atomics.store(func_sig_view_u64, 7, filestat.ctim);
            }
            set_error(ret);
            break;
          }
          case 30: {
            const fd = Atomics.load(func_sig_view_u32, 1);
            const flags = Atomics.load(func_sig_view_u32, 2);
            const path_ptr = Atomics.load(func_sig_view_u32, 3);
            const path_len = Atomics.load(func_sig_view_u32, 4);
            const atim = Atomics.load(func_sig_view_u64, 3);
            const mtim = Atomics.load(func_sig_view_u64, 4);
            const fst_flags = Atomics.load(func_sig_view_u16, 12);
            const path = new Uint8Array(this.allocator.get_memory(path_ptr, path_len));
            const path_str = new TextDecoder().decode(path);
            this.allocator.free(path_ptr, path_len);
            const error = this.path_filestat_set_times(fd, flags, path_str, atim, mtim, fst_flags);
            set_error(error);
            break;
          }
          case 31: {
            const old_fd = Atomics.load(func_sig_view_u32, 1);
            const old_flags = Atomics.load(func_sig_view_u32, 2);
            const old_path_ptr = Atomics.load(func_sig_view_u32, 3);
            const old_path_len = Atomics.load(func_sig_view_u32, 4);
            const new_fd = Atomics.load(func_sig_view_u32, 5);
            const new_path_ptr = Atomics.load(func_sig_view_u32, 6);
            const new_path_len = Atomics.load(func_sig_view_u32, 7);
            const old_path = new Uint8Array(this.allocator.get_memory(old_path_ptr, old_path_len));
            const old_path_str = new TextDecoder().decode(old_path);
            this.allocator.free(old_path_ptr, old_path_len);
            const new_path = new Uint8Array(this.allocator.get_memory(new_path_ptr, new_path_len));
            const new_path_str = new TextDecoder().decode(new_path);
            this.allocator.free(new_path_ptr, new_path_len);
            const error = this.path_link(old_fd, old_flags, old_path_str, new_fd, new_path_str);
            set_error(error);
            break;
          }
          case 32: {
            const fd = Atomics.load(func_sig_view_u32, 1);
            const dirflags = Atomics.load(func_sig_view_u32, 2);
            const path_ptr = Atomics.load(func_sig_view_u32, 3);
            const path_len = Atomics.load(func_sig_view_u32, 4);
            const oflags = Atomics.load(func_sig_view_u32, 5);
            const fs_rights_base = Atomics.load(func_sig_view_u64, 3);
            const fs_rights_inheriting = Atomics.load(func_sig_view_u64, 4);
            const fd_flags = Atomics.load(func_sig_view_u16, 20);
            const path = new Uint8Array(this.allocator.get_memory(path_ptr, path_len));
            const path_str = new TextDecoder().decode(path);
            this.allocator.free(path_ptr, path_len);
            const [opened_fd, error] = await this.path_open(fd, dirflags, path_str, oflags, fs_rights_base, fs_rights_inheriting, fd_flags);
            if (opened_fd !== void 0) {
              Atomics.store(func_sig_view_u32, 0, opened_fd);
            }
            set_error(error);
            break;
          }
          case 33: {
            const fd = Atomics.load(func_sig_view_u32, 1);
            const path_ptr = Atomics.load(func_sig_view_u32, 2);
            const path_len = Atomics.load(func_sig_view_u32, 3);
            const buf_len = Atomics.load(func_sig_view_u32, 4);
            const path = new Uint8Array(this.allocator.get_memory(path_ptr, path_len));
            const path_str = new TextDecoder().decode(path);
            this.allocator.free(path_ptr, path_len);
            const [buf, error] = this.path_readlink(fd, path_str, buf_len);
            if (buf) {
              await this.allocator.async_write(buf, this.fd_func_sig, fd * fd_func_sig_u32_size + 1);
              Atomics.store(func_sig_view_u32, 0, buf.byteLength);
            }
            set_error(error);
            break;
          }
          case 34: {
            const fd = Atomics.load(func_sig_view_u32, 1);
            const path_ptr = Atomics.load(func_sig_view_u32, 2);
            const path_len = Atomics.load(func_sig_view_u32, 3);
            const path = new Uint8Array(this.allocator.get_memory(path_ptr, path_len));
            const path_str = new TextDecoder().decode(path);
            this.allocator.free(path_ptr, path_len);
            const error = this.path_remove_directory(fd, path_str);
            set_error(error);
            break;
          }
          case 35: {
            const fd = Atomics.load(func_sig_view_u32, 1);
            const old_path_ptr = Atomics.load(func_sig_view_u32, 2);
            const old_path_len = Atomics.load(func_sig_view_u32, 3);
            const new_fd = Atomics.load(func_sig_view_u32, 4);
            const new_path_ptr = Atomics.load(func_sig_view_u32, 5);
            const new_path_len = Atomics.load(func_sig_view_u32, 6);
            const old_path = new Uint8Array(this.allocator.get_memory(old_path_ptr, old_path_len));
            const old_path_str = new TextDecoder().decode(old_path);
            this.allocator.free(old_path_ptr, old_path_len);
            const new_path = new Uint8Array(this.allocator.get_memory(new_path_ptr, new_path_len));
            const new_path_str = new TextDecoder().decode(new_path);
            this.allocator.free(new_path_ptr, new_path_len);
            const error = this.path_rename(fd, old_path_str, new_fd, new_path_str);
            set_error(error);
            break;
          }
          case 36: {
            const old_path_ptr = Atomics.load(func_sig_view_u32, 1);
            const old_path_len = Atomics.load(func_sig_view_u32, 2);
            const fd = Atomics.load(func_sig_view_u32, 3);
            const new_path_ptr = Atomics.load(func_sig_view_u32, 4);
            const new_path_len = Atomics.load(func_sig_view_u32, 5);
            const old_path = new Uint8Array(this.allocator.get_memory(old_path_ptr, old_path_len));
            const old_path_str = new TextDecoder().decode(old_path);
            this.allocator.free(old_path_ptr, old_path_len);
            const new_path = new Uint8Array(this.allocator.get_memory(new_path_ptr, new_path_len));
            const new_path_str = new TextDecoder().decode(new_path);
            this.allocator.free(new_path_ptr, new_path_len);
            set_error(this.path_symlink(old_path_str, fd, new_path_str));
            break;
          }
          case 37: {
            const fd = Atomics.load(func_sig_view_u32, 1);
            const path_ptr = Atomics.load(func_sig_view_u32, 2);
            const path_len = Atomics.load(func_sig_view_u32, 3);
            const path = new Uint8Array(this.allocator.get_memory(path_ptr, path_len));
            const path_str = new TextDecoder().decode(path);
            this.allocator.free(path_ptr, path_len);
            set_error(this.path_unlink_file(fd, path_str));
            break;
          }
          default: {
            throw new Error(`Unknown function number: ${func_number}`);
          }
        }
        Atomics.store(lock_view, 1, 1);
        Atomics.store(lock_view, 2, 0);
        const n = Atomics.notify(lock_view, 2);
        if (n !== 1) {
          if (n === 0) {
            console.warn("notify number is 0. ref is late?");
          } else {
            console.warn(`notify number is not 1: ${n}`);
          }
        }
        if (this.fds[fd_n] === void 0) {
          break;
        }
      }
    }
  };
  var WASIFarm = class {
    fds;
    park;
    can_array_buffer;
    constructor(stdin, stdout, stderr, fds = [], options = {}) {
      const new_fds = [];
      let stdin_ = void 0;
      let stdout_ = void 0;
      let stderr_ = void 0;
      if (stdin) {
        new_fds.push(stdin);
        stdin_ = new_fds.length - 1;
      }
      if (stdout) {
        new_fds.push(stdout);
        stdout_ = new_fds.length - 1;
      }
      if (stderr) {
        new_fds.push(stderr);
        stderr_ = new_fds.length - 1;
      }
      new_fds.push(...fds);
      const default_allow_fds = [];
      for (let i = 0; i < new_fds.length; i++) {
        default_allow_fds.push(i);
      }
      this.fds = new_fds;
      try {
        new SharedArrayBuffer(4);
        this.can_array_buffer = true;
      } catch (e) {
        this.can_array_buffer = false;
        console.warn("SharedArrayBuffer is not supported:", e);
        if (!globalThis.crossOriginIsolated) {
          console.warn("SharedArrayBuffer is not supported because crossOriginIsolated is not enabled.");
        }
      }
      if (typeof Atomics.waitAsync !== "function") {
        throw new Error("Atomics.waitAsync is not supported. Please use a polyfill.");
      }
      if (this.can_array_buffer) {
        this.park = new WASIFarmParkUseArrayBuffer(this.fds_ref(), stdin_, stdout_, stderr_, default_allow_fds, options?.allocator_size, options?.max_fds_limit);
      } else {
        throw new Error("Non SharedArrayBuffer is not supported yet");
      }
      this.park.listen();
    }
    fds_ref() {
      const fds = new Proxy([], { get: (_, prop) => {
        if (prop === "push") {
          return (fd) => {
            const len = this.fds.push(fd);
            return len;
          };
        }
        return this.fds[prop];
      }, set: (_, prop, value) => {
        this.fds[prop] = value;
        return true;
      } });
      return fds;
    }
    get_ref() {
      return this.park.get_ref();
    }
  };

  // src/build-worker.js
  var linux = "x86_64-unknown-linux-musl";
  var mac = "aarch64-apple-darwin";
  async function asset(name) {
    const publicBuild = new URL(location.href).searchParams.has("playground-assets");
    if (publicBuild && Object.hasOwn(playground_assets_default, name)) {
      const base = "https://raw.githubusercontent.com/andrea-sdl/wp-rust-ide/main/playground/toolchain/v0.2.0/";
      const response2 = await fetch(base + name + ".gz", {
        credentials: "omit",
        cache: "force-cache",
        integrity: playground_assets_default[name]
      });
      if (!response2.ok) throw Error("Could not download " + name + " (" + response2.status + ")");
      return new Response(response2.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
    }
    const response = await fetch(new URL(name, location.href));
    if (!response.ok)
      throw new Error("Could not load " + name + " (" + response.status + ")");
    return response.arrayBuffer();
  }
  function libraries(buffer) {
    const bytes = new Uint8Array(buffer);
    const decoder = new TextDecoder();
    const libs = new Directory([]);
    const text = (start, length) => decoder.decode(bytes.subarray(start, start + length)).split("\0")[0];
    for (let offset = 0; offset + 512 <= bytes.length && bytes[offset]; ) {
      const name = text(offset, 100);
      const size = parseInt(text(offset + 124, 12), 8);
      const parts = name.split("/").filter(Boolean);
      let dir = libs;
      for (const part of parts.slice(0, -1)) {
        if (!dir.contents.has(part)) dir.contents.set(part, new Directory([]));
        dir = dir.contents.get(part);
      }
      const leaf = parts.at(-1);
      if (bytes[offset + 156] === 53) dir.contents.set(leaf, new Directory([]));
      else
        dir.contents.set(
          leaf,
          new File(bytes.subarray(offset + 512, offset + 512 + size))
        );
      offset += 512 + Math.ceil(size / 512) * 512;
    }
    return libs;
  }
  async function runRustc(farm, compiler, args, env) {
    const runner = new Worker(new URL("rustc.js", location.href));
    try {
      return await new Promise((resolve, reject) => {
        runner.onerror = (event) => reject(new Error(event.message));
        runner.onmessage = ({ data }) => data.error ? reject(new Error(data.error)) : resolve(data.code);
        runner.postMessage({ farm: farm.get_ref(), compiler, args, env });
      });
    } finally {
      runner.terminate();
    }
  }
  var wasiTarget = "wasm32-wasip1";
  function projectTree(files) {
    const root = new Directory([]);
    for (const [path, content] of Object.entries(files)) {
      if (!sourcePath(path)) throw Error("Invalid project path: " + path);
      const parts = path.split("/");
      let folder = root;
      for (const part of parts.slice(0, -1)) {
        if (!folder.contents.has(part))
          folder.contents.set(part, new Directory([]));
        folder = folder.contents.get(part);
      }
      folder.contents.set(
        parts.at(-1),
        new File(new TextEncoder().encode(content))
      );
    }
    return root;
  }
  async function linkMac(command, root, output) {
    const quoted = command.slice(command.indexOf('"ld64.lld"')).match(/"(?:[^"\\]|\\.)*"/g);
    const args = quoted.map((arg) => JSON.parse(arg));
    if (args[1] !== "-flavor" || args[2] !== "darwin")
      throw Error("Unexpected Mach-O linker command.");
    const runtime = new WASI(
      ["llvm", "ld64.lld", ...args.slice(3)],
      [],
      [new Fd(), output, output, root]
    );
    const module = await WebAssembly.instantiate(await asset("llvm_opt.wasm"), {
      wasi_snapshot_preview1: runtime.wasiImport
    });
    return runtime.start(module.instance);
  }
  function nativeFormat(bytes, target) {
    if (!bytes || bytes.byteLength < 64) return false;
    const header = new DataView(bytes.buffer, bytes.byteOffset);
    if (target === mac)
      return header.getUint32(0, true) === 4277009103 && header.getUint32(4, true) === 16777228 && header.getUint32(12, true) === 2;
    return header.getUint32(0) === 2135247942 && bytes[4] === 2 && bytes[5] === 1 && header.getUint16(18, true) === 62;
  }
  function rustcArgs(job, target) {
    const args = [
      "rustc",
      "/project/" + job.path,
      "--crate-name",
      job.name,
      "--edition=" + job.edition,
      "--sysroot",
      "/sysroot",
      "--target",
      target,
      "-Ccodegen-units=1",
      "-Ldependency=/tmp",
      "-o",
      job.output
    ];
    for (const [name, path] of job.dependencies)
      args.push("--extern", name + "=" + path);
    if (job.library) return [...args, "--crate-type=rlib"];
    if (job.test) args.push("--test");
    if (target === mac)
      return [
        ...args,
        "-Csave-temps",
        "--print=link-args",
        "-Clinker=ld64.lld",
        "-Clinker-flavor=ld64.lld",
        "-Clink-arg=-L/sdk/usr/lib"
      ];
    if (target === linux) return [...args, "-Clinker=lld"];
    return [...args, "-Clinker=wasm-ld", "-Clinker-flavor=wasm-ld"];
  }
  async function runProgram(bytes, testing) {
    const decoder = new TextDecoder();
    let text = "";
    const output = new ConsoleStdout((chunk) => {
      if (text.length < 1048576) text += decoder.decode(chunk, { stream: true });
    });
    const runtime = new WASI(
      testing ? ["program", "--test-threads=1"] : ["program"],
      [],
      [new Fd(), output, output]
    );
    const module = await WebAssembly.instantiate(bytes, {
      wasi_snapshot_preview1: runtime.wasiImport
    });
    const code = runtime.start(module.instance);
    text += decoder.decode();
    if (text.length >= 1048576)
      text = text.slice(0, 1048576) + "\n[Output truncated]";
    if (code) throw Error(text + "\nExit code " + code);
    return text;
  }
  async function build({ files, target, mode }) {
    if (![linux, mac, wasiTarget].includes(target))
      throw Error("Unsupported target.");
    const jobs = compilationPlan(files, mode === "test");
    const [compiler, archive] = await Promise.all([
      asset("rustc_opt.wasm").then(WebAssembly.compile),
      asset(target + ".tar")
    ]);
    const tmp = new Directory([]);
    const dir = (name, entry) => new Directory([[name, entry]]);
    const sysroot = dir(
      "lib",
      dir("rustlib", dir(target, dir("lib", libraries(archive))))
    );
    const root = new PreopenDirectory(
      "/",
      /* @__PURE__ */ new Map([
        ["sysroot", sysroot],
        ["tmp", tmp],
        ["project", projectTree(files)]
      ])
    );
    if (target === mac) {
      const stub = new File(new Uint8Array(await asset("libSystem.tbd")));
      const lib = new Directory([
        ["libSystem.tbd", stub],
        ["libc.tbd", stub],
        ["libm.tbd", stub]
      ]);
      root.dir.contents.set("sdk", dir("usr", dir("lib", lib)));
    }
    const warnings = [];
    for (const job of jobs) {
      const logs = [];
      const output = ConsoleStdout.lineBuffered((line) => logs.push(line));
      const farm = new WASIFarm(new Fd(), output, output, [root], {
        allocator_size: 128 * 1024 * 1024
      });
      postMessage({ status: "Compiling " + job.name + "\u2026" });
      const args = rustcArgs(job, target);
      let code, runtimeError;
      try {
        code = await runRustc(
          farm,
          compiler,
          args,
          target === mac ? ["SDKROOT=/sdk", "MACOSX_DEPLOYMENT_TARGET=11.0"] : []
        );
      } catch (error) {
        runtimeError = error;
      }
      if (target === mac && logs.some((line) => line.includes("could not exec the linker `ld64.lld`"))) {
        const command = logs.find(
          (line) => line.includes('"ld64.lld" "-flavor"')
        );
        if (command) {
          const firstError = logs.findIndex(
            (line) => line.startsWith("error: could not exec")
          );
          logs.splice(firstError);
          code = await linkMac(command, root, output);
          runtimeError = null;
        }
      }
      const message = logs.filter(
        (line) => !line.includes('"ld64.lld" "-flavor"') && !line.startsWith("Linking using ")
      ).join("\n");
      if (code !== 0 || runtimeError)
        throw Error(message || runtimeError?.message || "rustc failed");
      if (job.library && !tmp.contents.has(job.output.slice(5)))
        throw Error("Missing compiled library " + job.name);
      if (message) warnings.push(message);
    }
    const bytes = tmp.contents.get("program")?.data;
    if (target === wasiTarget) {
      const runs = [];
      for (const job of jobs.filter((job2) => !job2.library))
        runs.push(
          await runProgram(tmp.contents.get(job.output.slice(5)).data, job.test)
        );
      return { stdout: runs.join("\n"), warnings: warnings.join("\n") };
    }
    if (!nativeFormat(bytes, target))
      throw Error("Compiler did not produce an executable for " + target);
    return { bytes, warnings: warnings.join("\n") };
  }
  self.onmessage = async ({ data }) => {
    try {
      const result = await build(data);
      postMessage(result, result.bytes ? [result.bytes.buffer] : []);
    } catch (error) {
      postMessage({ error: error.message });
    }
  };
})();
/*! Bundled license information:

smol-toml/dist/error.js:
smol-toml/dist/primitive.js:
smol-toml/dist/date.js:
smol-toml/dist/extract.js:
smol-toml/dist/util.js:
smol-toml/dist/struct.js:
smol-toml/dist/parse.js:
smol-toml/dist/stringify.js:
smol-toml/dist/index.js:
  (*!
   * Copyright (c) Squirrel Chat et al., All rights reserved.
   * SPDX-License-Identifier: BSD-3-Clause
   *
   * Redistribution and use in source and binary forms, with or without
   * modification, are permitted provided that the following conditions are met:
   *
   * 1. Redistributions of source code must retain the above copyright notice, this
   *    list of conditions and the following disclaimer.
   * 2. Redistributions in binary form must reproduce the above copyright notice,
   *    this list of conditions and the following disclaimer in the
   *    documentation and/or other materials provided with the distribution.
   * 3. Neither the name of the copyright holder nor the names of its contributors
   *    may be used to endorse or promote products derived from this software without
   *    specific prior written permission.
   *
   * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
   * ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
   * WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
   * DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
   * FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
   * DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
   * SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
   * CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
   * OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
   * OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
   *)
*/
