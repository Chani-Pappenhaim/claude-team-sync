import { execFile, spawn } from "node:child_process";
import path from "node:path";
import { createHash, randomBytes, randomInt } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import { setTimeout as setTimeout$1 } from "node:timers/promises";
import tls from "node:tls";
import { createServer } from "node:http";
// node_modules/zod/v4/core/util.js
function getEnumValues(entries) {
	const numericValues = Object.values(entries).filter((v) => typeof v === "number");
	return Object.entries(entries).filter(([k, _]) => numericValues.indexOf(+k) === -1).map(([_, v]) => v);
}
function joinValues(array, separator = "|") {
	return array.map((val) => stringifyPrimitive(val)).join(separator);
}
function jsonStringifyReplacer(_, value) {
	if (typeof value === "bigint") return value.toString();
	return value;
}
var Cached = class {
	constructor(getter) {
		this._getter = getter;
		this._value = void 0;
	}
	get value() {
		const getter = this._getter;
		if (getter !== void 0) {
			this._value = getter();
			this._getter = void 0;
		}
		return this._value;
	}
};
function cached(getter) {
	return new Cached(getter);
}
function nullish(input) {
	return input === null || input === void 0;
}
function cleanRegex(source) {
	const start = source.startsWith("^") ? 1 : 0;
	const end = source.endsWith("$") ? source.length - 1 : source.length;
	return source.slice(start, end);
}
function floatSafeRemainder(val, step) {
	const ratio = val / step;
	const roundedRatio = Math.round(ratio);
	const tolerance = 4 * Number.EPSILON * Math.max(Math.abs(ratio), 1);
	if (Math.abs(ratio - roundedRatio) < tolerance) return 0;
	return ratio - roundedRatio;
}
const EVALUATING = /* @__PURE__*/ Symbol("evaluating");
function defineLazy(object, key, getter) {
	let value = void 0;
	Object.defineProperty(object, key, {
		get() {
			if (value === EVALUATING) return;
			if (value === void 0) {
				value = EVALUATING;
				value = getter();
			}
			return value;
		},
		set(v) {
			Object.defineProperty(object, key, { value: v });
		},
		configurable: true
	});
}
function assignProp(target, prop, value) {
	Object.defineProperty(target, prop, {
		value,
		writable: true,
		enumerable: true,
		configurable: true
	});
}
/**
* Whichever object a def's `shape` currently answers from: the one the caller passed until the first read, the frozen copy after it.
*
* Its keys and descriptors read without invoking anything, which is what lets a discriminated union check its discriminator, and the cycle walk read a shape, without resolving a getter that references the schema being constructed. A def that answers `shape` from an accessor of its own has none.
*/
function rawShape(def) {
	const desc = Object.getOwnPropertyDescriptor(def, "shape");
	return desc?.get ? desc.get.raw : desc?.value;
}
function sourceShape(schema) {
	return rawShape(schema._zod.def) ?? schema._zod.def.shape;
}
function deferProp(target, key, getter) {
	Object.defineProperty(target, key, {
		get() {
			const value = getter();
			assignProp(this, key, value);
			return value;
		},
		enumerable: true,
		configurable: true
	});
}
function putProp(target, key, value) {
	if (key in target) assignProp(target, key, value);
	else target[key] = value;
}
/**
* Copies `keys` of `source`'s shape onto `target`, each value passed through `wrap`.
*
* A key the source has resolved is copied through now, so the derived shape states it outright and nothing has to resolve it to learn what it holds. A key the source still defers stays deferred, and reads back through the source's own `shape`, so it resolves once and both shapes get that one schema.
*/
function mirrorShape(target, source, keys, wrap) {
	const raw = sourceShape(source);
	for (const key of keys) {
		const desc = Object.getOwnPropertyDescriptor(raw, key);
		if (!desc.enumerable) continue;
		if (desc.get) deferProp(target, key, () => {
			const value = source._zod.def.shape[key];
			return wrap ? wrap(value, key) : value;
		});
		else putProp(target, key, wrap ? wrap(desc.value, key) : desc.value);
	}
}
function mirrorProps(target, source) {
	for (const key of Reflect.ownKeys(source)) {
		const desc = Object.getOwnPropertyDescriptor(source, key);
		if (!desc.enumerable) continue;
		if (desc.get) deferProp(target, key, () => source[key]);
		else putProp(target, key, desc.value);
	}
}
function mergeDefs(...defs) {
	const mergedDescriptors = {};
	for (const def of defs) {
		const descriptors = Object.getOwnPropertyDescriptors(def);
		Object.assign(mergedDescriptors, descriptors);
	}
	return Object.defineProperties({}, mergedDescriptors);
}
function esc(str) {
	return JSON.stringify(str);
}
function slugify(input) {
	return input.toLowerCase().trim().replace(/[^\w\s-]/g, "").replace(/[\s_-]+/g, "-").replace(/^-+|-+$/g, "");
}
const captureStackTrace = "captureStackTrace" in Error ? Error.captureStackTrace : (..._args) => {};
function isObject(data) {
	return typeof data === "object" && data !== null && !Array.isArray(data);
}
const allowsEval = /* @__PURE__*/ cached(() => {
	if (globalConfig.jitless) return false;
	if (typeof navigator !== "undefined" && navigator?.userAgent?.includes("Cloudflare")) return false;
	try {
		new Function("");
		return true;
	} catch (_) {
		return false;
	}
});
function isPlainObject(o) {
	if (isObject(o) === false) return false;
	const ctor = o.constructor;
	if (ctor === void 0) return true;
	if (typeof ctor !== "function") return true;
	const prot = ctor.prototype;
	if (isObject(prot) === false) return false;
	if (Object.prototype.hasOwnProperty.call(prot, "isPrototypeOf") === false) return false;
	return true;
}
function shallowClone(o) {
	if (isPlainObject(o)) return { ...o };
	if (Array.isArray(o)) return [...o];
	if (o instanceof Map) return new Map(o);
	if (o instanceof Set) return new Set(o);
	return o;
}
const propertyKeyTypes = /* @__PURE__*/ new Set([
	"string",
	"number",
	"symbol"
]);
function escapeRegex(str) {
	return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function clone(inst, def, params) {
	const cl = new inst._zod.constr(def ?? inst._zod.def);
	if (!def || params?.parent) cl._zod.parent = inst;
	return cl;
}
function normalizeParams(_params) {
	const params = _params;
	if (!params) return {};
	if (typeof params === "string") return { error: () => params };
	if (params?.message !== void 0) {
		if (params?.error !== void 0) throw new Error("Cannot specify both `message` and `error` params");
		params.error = params.message;
	}
	delete params.message;
	if (typeof params.error === "string") return {
		...params,
		error: () => params.error
	};
	return params;
}
function stringifyPrimitive(value) {
	if (typeof value === "bigint") return value.toString() + "n";
	if (typeof value === "string") return `"${value}"`;
	return `${value}`;
}
function optionalKeys(shape) {
	return Object.keys(shape).filter((k) => {
		return shape[k]._zod.optin !== void 0 && shape[k]._zod.optout === "optional";
	});
}
const NUMBER_FORMAT_RANGES = /*@__PURE__*/ (() => ({
	safeint: [Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER],
	int32: [-0x80000000, 0x7fffffff],
	uint32: [0, 0xffffffff],
	float32: [-34028234663852886e22, 34028234663852886e22],
	float64: [-Number.MAX_VALUE, Number.MAX_VALUE]
}))();
const BIGINT_FORMAT_RANGES = {
	int64: [/* @__PURE__*/ BigInt("-9223372036854775808"), /* @__PURE__*/ BigInt("9223372036854775807")],
	uint64: [/* @__PURE__*/ BigInt(0), /* @__PURE__*/ BigInt("18446744073709551615")]
};
function pick(schema, mask) {
	const currDef = schema._zod.def;
	const checks = currDef.checks;
	if (checks && checks.length > 0) throw new Error(".pick() cannot be used on object schemas containing refinements");
	const newShape = {};
	mirrorShape(newShape, schema, maskedKeys(schema, mask));
	return clone(schema, mergeDefs(currDef, {
		shape: newShape,
		checks: []
	}));
}
function maskedKeys(schema, mask) {
	const raw = sourceShape(schema);
	const keys = [];
	for (const key of Reflect.ownKeys(mask)) {
		if (!Object.getOwnPropertyDescriptor(raw, key)?.enumerable) throw new Error(`Unrecognized key: "${String(key)}"`);
		if (mask[key]) keys.push(key);
	}
	return keys;
}
function omit(schema, mask) {
	const currDef = schema._zod.def;
	const checks = currDef.checks;
	if (checks && checks.length > 0) throw new Error(".omit() cannot be used on object schemas containing refinements");
	const omitted = new Set(maskedKeys(schema, mask));
	const newShape = {};
	mirrorShape(newShape, schema, Reflect.ownKeys(sourceShape(schema)).filter((key) => !omitted.has(key)));
	return clone(schema, mergeDefs(currDef, {
		shape: newShape,
		checks: []
	}));
}
function extend(schema, shape) {
	if (!isPlainObject(shape)) throw new Error("Invalid input to extend: expected a plain object");
	const checks = schema._zod.def.checks;
	if (checks && checks.length > 0) {
		const existingShape = sourceShape(schema);
		for (const key of Reflect.ownKeys(shape)) if (Object.getOwnPropertyDescriptor(existingShape, key) !== void 0) throw new Error("Cannot overwrite keys on object schemas containing refinements. Use `.safeExtend()` instead.");
	}
	return clone(schema, mergeDefs(schema._zod.def, { shape: extended(schema, shape) }));
}
function extended(schema, shape) {
	const newShape = {};
	mirrorShape(newShape, schema, Reflect.ownKeys(sourceShape(schema)));
	mirrorProps(newShape, shape);
	return newShape;
}
function safeExtend(schema, shape) {
	if (!isPlainObject(shape)) throw new Error("Invalid input to safeExtend: expected a plain object");
	return clone(schema, mergeDefs(schema._zod.def, { shape: extended(schema, shape) }));
}
function merge(a, b) {
	if (!b?._zod?.def) throw new Error("Invalid input to merge: expected an object schema. To merge a plain shape, use `.extend()`.");
	if (a._zod.def.checks?.length) throw new Error(".merge() cannot be used on object schemas containing refinements. Use .safeExtend() instead.");
	const newShape = {};
	mirrorShape(newShape, a, Reflect.ownKeys(sourceShape(a)));
	mirrorShape(newShape, b, Reflect.ownKeys(sourceShape(b)));
	return clone(a, mergeDefs(a._zod.def, {
		shape: newShape,
		get catchall() {
			return b._zod.def.catchall;
		},
		checks: b._zod.def.checks ?? []
	}));
}
function partial(Class, schema, mask, name = "partial") {
	const checks = schema._zod.def.checks;
	if (checks && checks.length > 0) throw new Error(`.${name}() cannot be used on object schemas containing refinements`);
	const selected = mask ? new Set(maskedKeys(schema, mask)) : void 0;
	const newShape = {};
	mirrorShape(newShape, schema, Reflect.ownKeys(sourceShape(schema)), Class && ((value, key) => selected && !selected.has(key) ? value : new Class({
		type: "optional",
		innerType: value
	})));
	return clone(schema, mergeDefs(schema._zod.def, {
		shape: newShape,
		checks: []
	}));
}
function required(Class, schema, mask) {
	const selected = mask ? new Set(maskedKeys(schema, mask)) : void 0;
	const newShape = {};
	mirrorShape(newShape, schema, Reflect.ownKeys(sourceShape(schema)), (value, key) => selected && !selected.has(key) ? value : new Class({
		type: "nonoptional",
		innerType: value
	}));
	return clone(schema, mergeDefs(schema._zod.def, { shape: newShape }));
}
function aborted(x, startIndex = 0) {
	if (x.aborted === true) return true;
	for (let i = startIndex; i < x.issues.length; i++) if (x.issues[i]?.continue !== true) return true;
	return false;
}
function explicitlyAborted(x, startIndex = 0) {
	if (x.aborted === true) return true;
	for (let i = startIndex; i < x.issues.length; i++) if (x.issues[i]?.continue === false) return true;
	return false;
}
function prefixIssues(path, issues) {
	return issues.map((iss) => {
		var _a;
		(_a = iss).path ?? (_a.path = []);
		iss.path.unshift(path);
		return iss;
	});
}
function unwrapMessage(message) {
	return typeof message === "string" ? message : message?.message;
}
/** The leading size checks of `defChecks` that set an upper bound, each paired with it. */
function sizeCaps(defChecks) {
	const caps = [];
	for (const ch of defChecks ?? []) {
		const d = ch._zod.def;
		if (!/_(length|size)$|_equals$/.test(d.check)) break;
		const max = d.maximum ?? d.length ?? d.size;
		if (max >= 0) caps.push([max, ch]);
	}
	return caps;
}
function attachSchema(issues, start, inst) {
	var _a;
	for (let i = start; i < issues.length; i++) (_a = issues[i]).schema ?? (_a.schema = inst);
}
function finalizeIssue(iss, ctx, config) {
	var _a;
	const traits = iss.inst?._zod?.traits;
	if (traits?.has("$ZodType")) {
		if (traits.has("$ZodCheck")) (_a = iss).schema ?? (_a.schema = iss.inst);
		else iss.schema = iss.inst;
	}
	const schemaError = iss.schema !== iss.inst ? iss.schema?._zod.def?.error : void 0;
	const message = iss.message ? iss.message : unwrapMessage(iss.inst?._zod.def?.error?.(iss)) ?? unwrapMessage(schemaError?.(iss)) ?? unwrapMessage(ctx?.error?.(iss)) ?? unwrapMessage(config.customError?.(iss)) ?? unwrapMessage(config.localeError?.(iss)) ?? "Invalid input";
	const full = {};
	for (const k of Object.keys(iss)) {
		if (k === "inst" || k === "schema" || k === "continue" || k === "input" || k === "__proto__") continue;
		full[k] = iss[k];
	}
	full.path ?? (full.path = []);
	full.message = message;
	if (ctx?.reportInput) full.input = iss.input;
	return full;
}
const highSurrogate = /[\uD800-\uDBFF]/;
function codePointLength(str) {
	const units = str.length;
	if (!highSurrogate.test(str)) return units;
	let count = units;
	for (let i = 0; i < units - 1; i++) if ((str.charCodeAt(i) & 64512) === 55296 && (str.charCodeAt(i + 1) & 64512) === 56320) {
		count--;
		i++;
	}
	return count;
}
function getLengthableOrigin(input) {
	if (Array.isArray(input)) return "array";
	if (typeof input === "string") return "string";
	return "unknown";
}
function parsedType(data) {
	const t = typeof data;
	switch (t) {
		case "number": return Number.isNaN(data) ? "nan" : "number";
		case "object": {
			if (data === null) return "null";
			if (Array.isArray(data)) return "array";
			const obj = data;
			if (obj && Object.getPrototypeOf(obj) !== Object.prototype && "constructor" in obj && obj.constructor) return obj.constructor.name;
		}
	}
	return t;
}
function issue(...args) {
	const [iss, input, inst] = args;
	if (typeof iss === "string") return {
		message: iss,
		code: "custom",
		input,
		inst
	};
	return { ...iss };
}
/**
* Installs a trait's members on its prototype. Each value builds that member for the instance on first read; the built value shadows the accessor as an own property, so a detached `const { parse } = schema` keeps working.
*
* Call this from a `proto` initializer, which runs once per prototype — never per instance.
*/
function members(proto, table) {
	for (const key in table) {
		const desc = Object.getOwnPropertyDescriptor(table, key);
		if (desc.get) Object.defineProperty(proto, key, {
			...desc,
			enumerable: false
		});
		else defineBound(proto, key, desc.value);
	}
}
/** Shadows a prototype member with an own value, so a getter that builds from the instance runs once. */
function own(inst, key, value, enumerable = true) {
	Object.defineProperty(inst, key, {
		configurable: true,
		writable: true,
		enumerable,
		value
	});
	return value;
}
/** Like {@link own}, for a member that was never an own data property and has to stay out of `Object.keys`. */
function hide(inst, key, value) {
	return own(inst, key, value, false);
}
/** Adds members a table derives from the instance: each builds on first read and shadows as own data, and assignment shadows the same way, as when these were own properties. */
/* @__NO_SIDE_EFFECTS__ */
function derived(computes, table) {
	for (const key in computes) {
		const compute = computes[key];
		Object.defineProperty(table, key, {
			configurable: true,
			enumerable: true,
			get() {
				return own(this, key, compute(this));
			},
			set(value) {
				own(this, key, value);
			}
		});
	}
	return table;
}
function defineBound(proto, key, fn) {
	Object.defineProperty(proto, key, {
		configurable: true,
		get() {
			return this == null ? fn : own(this, key, fn.bind(this));
		},
		set(value) {
			own(this, key, value);
		}
	});
}
/** Returns the prototype to install on, or `undefined` if this group is already installed on it. */
function claim(inst, sentinel) {
	const proto = Object.getPrototypeOf(inst);
	return sentinel in proto ? void 0 : proto;
}
let installing;
let broke = false;
const breaker = {
	configurable: true,
	get() {
		broke = true;
	}
};
/**
* Installs a lazily-derived internal on the `_zod` prototype of `inst`'s
* constructor, computed from the internals object itself and cached there on
* first read. One accessor per constructor rather than one per instance.
*/
function defineLazyInternal(inst, key, compute) {
	const proto = Object.getPrototypeOf(inst._zod);
	if (key in proto && installing !== inst._zod) {
		installing = void 0;
		return;
	}
	installing = inst._zod;
	Object.defineProperty(proto, key, {
		configurable: true,
		get() {
			Object.defineProperty(this, key, breaker);
			const outer = broke;
			broke = false;
			try {
				const value = compute(this);
				if (broke) delete this[key];
				else Object.defineProperty(this, key, {
					configurable: true,
					writable: true,
					value
				});
				broke = broke || outer;
				return value;
			} catch (err) {
				delete this[key];
				broke = broke || outer;
				throw err;
			}
		},
		set(value) {
			Object.defineProperty(this, key, {
				configurable: true,
				writable: true,
				value
			});
		}
	});
}
/**
* Installs `key` on `inst`'s prototype, computed by `make` on first read and cached there as an own
* data property. One accessor per constructor rather than one per instance, because an own accessor
* puts every instance after the first into v8 dictionary mode. The key doubles as the sentinel.
*/
function installLazyProp(inst, key, make, enumerable) {
	const proto = claim(inst, key);
	if (!proto) return;
	Object.defineProperty(proto, key, {
		configurable: true,
		get() {
			const desc = {
				configurable: true,
				writable: true,
				enumerable,
				value: void 0
			};
			Object.defineProperty(this, key, desc);
			desc.value = make(this);
			Object.defineProperty(this, key, desc);
			return desc.value;
		},
		set(value) {
			Object.defineProperty(this, key, {
				configurable: true,
				writable: true,
				enumerable,
				value
			});
		}
	});
}
/** Marks the thunk `_catch` synthesises for a constant catch value. `Function.length` cannot tell that thunk from a user callback — rest and defaulted parameters both report arity 0 — and a user callback reads `ctx.error`, whose issues only finalize correctly against the caller's per-parse error map. Provenance can say what arity cannot. A plain string key rather than `Symbol.for`, whose call at module scope no bundler can prove pure — the same shape that anchored `urlCanParse` into every build. */
const CONSTANT_CATCH = "~constantCatch";
/** Wraps a constant catch value in a thunk tagged with {@link CONSTANT_CATCH}. */
function constantCatch(value) {
	const fn = () => value;
	fn[CONSTANT_CATCH] = true;
	return fn;
}
// node_modules/zod/v4/core/core.js
var _a$1;
const _zodDesc = {
	value: void 0,
	enumerable: false
};
let _E = "captureStackTrace" in Error ? Error : null;
function newError(Definition) {
	const E = _E;
	if (E) {
		const saved = E.stackTraceLimit;
		if (typeof saved === "number") {
			try {
				E.stackTraceLimit = 0;
			} catch {
				_E = null;
				return new Definition();
			}
			try {
				return new Definition();
			} finally {
				E.stackTraceLimit = saved;
			}
		}
	}
	return new Definition();
}
/* @__NO_SIDE_EFFECTS__ */
function $constructor(name, initializer, proto, params) {
	function Internals(def) {
		this.def = def;
		this.constr = _;
		this.traits = /* @__PURE__ */ new Set();
	}
	Internals.prototype = {};
	const protoMembers = proto;
	const initialized = protoMembers && /* @__PURE__ */ new WeakSet();
	function init(inst, def) {
		if (!inst._zod) {
			_zodDesc.value = new Internals(def);
			try {
				Object.defineProperty(inst, "_zod", _zodDesc);
			} finally {
				_zodDesc.value = void 0;
			}
		} else if (inst._zod.traits.has(name)) return;
		inst._zod.traits.add(name);
		initializer(inst, def);
		if (initialized) {
			const own = Object.getPrototypeOf(inst);
			const ctorProto = inst._zod.constr.prototype;
			let up = own;
			while (up && up !== ctorProto) up = Object.getPrototypeOf(up);
			const target = up ?? own;
			if (!initialized.has(target)) {
				initialized.add(target);
				members(target, protoMembers);
			}
		}
		const proto = _.prototype;
		for (const k in proto) {
			if (!Object.prototype.hasOwnProperty.call(proto, k)) continue;
			if (!(k in inst)) inst[k] = proto[k].bind(inst);
		}
	}
	const Parent = params?.Parent ?? Object;
	class Definition extends Parent {}
	Object.defineProperty(Definition, "name", { value: name });
	function _(def) {
		const inst = params?.Parent ? newError(Definition) : this;
		init(inst, def);
		const deferred = inst._zod.deferred;
		if (deferred) {
			for (const fn of deferred) fn();
			inst._zod.deferred = void 0;
		}
		const pp = globalThis.__zod_globalConfig?.postProcessor;
		if (pp) pp(inst);
		return inst;
	}
	Object.defineProperty(_, "init", { value: init });
	Object.defineProperty(_, Symbol.hasInstance, { value: (inst) => {
		if (params?.Parent && inst instanceof params.Parent) return true;
		return inst?._zod?.traits?.has(name);
	} });
	Object.defineProperty(_, "name", { value: name });
	return _;
}
var $ZodAsyncError = class extends Error {
	constructor() {
		super(`Encountered Promise during synchronous parse. Use .parseAsync() instead.`);
	}
};
var $ZodEncodeError = class extends Error {
	constructor(name) {
		super(`Encountered unidirectional transform during encode: ${name}`);
		this.name = "ZodEncodeError";
	}
};
(_a$1 = globalThis).__zod_globalConfig ?? (_a$1.__zod_globalConfig = {});
const globalConfig = globalThis.__zod_globalConfig;
function config(newConfig) {
	if (newConfig) Object.assign(globalConfig, newConfig);
	return globalConfig;
}
// node_modules/zod/v4/core/errors.js
function _getMessage() {
	const internals = this._zod;
	internals.message ?? (internals.message = JSON.stringify(internals.def, jsonStringifyReplacer, 2));
	return internals.message;
}
function _setMessage(value) {
	this._zod.message = value;
}
const _messageDesc = {
	get: _getMessage,
	set: _setMessage,
	enumerable: true,
	configurable: true
};
const _issuesDesc = {
	value: void 0,
	enumerable: false
};
const _installedToString = /* @__PURE__ */ new WeakSet([Object.prototype, Error.prototype]);
const initializer$1 = (inst, def) => {
	inst.name = "$ZodError";
	_issuesDesc.value = def;
	Object.defineProperty(inst, "issues", _issuesDesc);
	_issuesDesc.value = void 0;
	Object.defineProperty(inst, "message", _messageDesc);
	const proto = Object.getPrototypeOf(inst);
	if (!_installedToString.has(proto)) {
		_installedToString.add(proto);
		Object.defineProperty(proto, "toString", {
			configurable: true,
			enumerable: false,
			get() {
				const value = () => this.message;
				Object.defineProperty(this, "toString", {
					value,
					configurable: true,
					writable: true
				});
				return value;
			},
			set(value) {
				Object.defineProperty(this, "toString", {
					value,
					configurable: true,
					writable: true
				});
			}
		});
	}
};
const $ZodError = /* @__PURE__ */ $constructor("$ZodError", initializer$1);
/** Get-or-create `obj[key]` as an own data property. A path segment naming an inherited member
* ("toString", "constructor") would otherwise read through to the prototype, and assigning
* "__proto__" would hit the setter instead of creating a key. */
function node(obj, key, make) {
	if (!Object.prototype.hasOwnProperty.call(obj, key)) {
		if (key === "__proto__") Object.defineProperty(obj, key, {
			value: make(),
			writable: true,
			enumerable: true,
			configurable: true
		});
		else obj[key] = make();
	}
	return obj[key];
}
function flattenError(error, mapper = (issue) => issue.message) {
	const fieldErrors = {};
	const formErrors = [];
	for (const sub of error.issues) if (sub.path.length > 0) node(fieldErrors, sub.path[0], () => []).push(mapper(sub));
	else formErrors.push(mapper(sub));
	return {
		formErrors,
		fieldErrors
	};
}
function formatError(error, mapper = (issue) => issue.message) {
	const fieldErrors = { _errors: [] };
	const processError = (error, path = []) => {
		for (const issue of error.issues) if (issue.code === "invalid_union" && issue.errors.length) issue.errors.map((issues) => processError({ issues }, [...path, ...issue.path]));
		else if (issue.code === "invalid_key") processError({ issues: issue.issues }, [...path, ...issue.path]);
		else if (issue.code === "invalid_element") processError({ issues: issue.issues }, [...path, ...issue.path]);
		else {
			const fullpath = [...path, ...issue.path];
			if (fullpath.length === 0) fieldErrors._errors.push(mapper(issue));
			else {
				let curr = fieldErrors;
				let i = 0;
				while (i < fullpath.length) {
					const el = fullpath[i];
					const terminal = i === fullpath.length - 1;
					if (el === "_errors") {
						if (terminal) curr._errors.push(mapper(issue));
						i++;
						continue;
					}
					if (!Object.prototype.hasOwnProperty.call(curr, el)) Object.defineProperty(curr, el, {
						value: { _errors: [] },
						enumerable: true,
						writable: true,
						configurable: true
					});
					const node = curr[el];
					if (terminal) node._errors.push(mapper(issue));
					curr = node;
					i++;
				}
			}
		}
	};
	processError(error);
	return fieldErrors;
}
// node_modules/zod/v4/core/parse.js
function finalizeParams(callee, params) {
	return {
		callee: params?.callee ?? callee,
		Err: params?.Err
	};
}
const _parse = (_Err) => {
	const fn = (schema, value, _ctx, _params) => {
		const ctx = _ctx ? {
			..._ctx,
			async: false
		} : { async: false };
		const result = schema._zod.run({
			value,
			issues: []
		}, ctx);
		if (result instanceof Promise) throw new $ZodAsyncError();
		if (result.issues.length) {
			const e = new ((_params?.Err) ?? _Err)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())));
			captureStackTrace(e, _params?.callee ?? fn);
			throw e;
		}
		return result.value;
	};
	return fn;
};
const _parseAsync = (_Err) => {
	const fn = async (schema, value, _ctx, params) => {
		const ctx = _ctx ? {
			..._ctx,
			async: true
		} : { async: true };
		let result = schema._zod.run({
			value,
			issues: []
		}, ctx);
		if (result instanceof Promise) result = await result;
		if (result.issues.length) {
			const e = new ((params?.Err) ?? _Err)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())));
			captureStackTrace(e, params?.callee ?? fn);
			throw e;
		}
		return result.value;
	};
	return fn;
};
const _safeParse = (_Err) => (schema, value, _ctx) => {
	const ctx = _ctx ? {
		..._ctx,
		async: false
	} : { async: false };
	const result = schema._zod.run({
		value,
		issues: []
	}, ctx);
	if (result instanceof Promise) throw new $ZodAsyncError();
	return result.issues.length ? failure(_Err, result.issues, ctx) : {
		success: true,
		data: result.value
	};
};
function failure(Err, issues, ctx) {
	let error;
	return {
		success: false,
		get error() {
			if (!error) {
				error = new Err(issues.map((iss) => finalizeIssue(iss, ctx, config())));
				issues = void 0;
				ctx = void 0;
			}
			return error;
		},
		set error(e) {
			error = e;
			issues = void 0;
			ctx = void 0;
		}
	};
}
const _safeParseAsync = (_Err) => async (schema, value, _ctx) => {
	const ctx = _ctx ? {
		..._ctx,
		async: true
	} : { async: true };
	let result = schema._zod.run({
		value,
		issues: []
	}, ctx);
	if (result instanceof Promise) result = await result;
	return result.issues.length ? failure(_Err, result.issues, ctx) : {
		success: true,
		data: result.value
	};
};
const COMPILE_INVALID = /* @__PURE__ */ Symbol.for("zod.compile.invalid");
const COMPILE_FALLBACK = /* @__PURE__ */ Symbol.for("zod.compile.fallback");
const validate = ((schema, value, _ctx) => {
	const validator = schema._zod.bag.validator;
	if (validator !== void 0) {
		if (validator(value) !== COMPILE_INVALID) return true;
		if (validator.definite === true && _ctx === void 0) return false;
	}
	return validateFallback(schema, value, _ctx);
});
function validateFallback(schema, value, _ctx) {
	const ctx = _ctx ? {
		..._ctx,
		async: false,
		abortEarly: true
	} : {
		async: false,
		abortEarly: true
	};
	const fallbackRun = schema._zod.bag.fallbackRun;
	let result;
	if (fallbackRun) {
		ctx[COMPILE_FALLBACK] = true;
		result = fallbackRun({
			value,
			issues: []
		}, ctx);
	} else result = schema._zod.run({
		value,
		issues: []
	}, ctx);
	if (result instanceof Promise) throw new $ZodAsyncError();
	return result.issues.length === 0;
}
const validateAsync$1 = async (schema, value, _ctx) => {
	const ctx = _ctx ? {
		..._ctx,
		async: true,
		abortEarly: true
	} : {
		async: true,
		abortEarly: true
	};
	let result = schema._zod.run({
		value,
		issues: []
	}, ctx);
	if (result instanceof Promise) result = await result;
	return result.issues.length === 0;
};
const _encode = (_Err) => {
	const parse = _parse(_Err);
	const fn = (schema, value, _ctx, _params) => {
		const ctx = _ctx ? {
			..._ctx,
			direction: "backward"
		} : { direction: "backward" };
		return parse(schema, value, ctx, finalizeParams(fn, _params));
	};
	return fn;
};
const _decode = (_Err) => {
	const parse = _parse(_Err);
	const fn = (schema, value, _ctx, _params) => {
		return parse(schema, value, _ctx, finalizeParams(fn, _params));
	};
	return fn;
};
const _encodeAsync = (_Err) => {
	const parseAsync = _parseAsync(_Err);
	const fn = async (schema, value, _ctx, _params) => {
		const ctx = _ctx ? {
			..._ctx,
			direction: "backward"
		} : { direction: "backward" };
		return await parseAsync(schema, value, ctx, finalizeParams(fn, _params));
	};
	return fn;
};
const _decodeAsync = (_Err) => {
	const parseAsync = _parseAsync(_Err);
	const fn = async (schema, value, _ctx, _params) => {
		return await parseAsync(schema, value, _ctx, finalizeParams(fn, _params));
	};
	return fn;
};
const _safeEncode = (_Err) => (schema, value, _ctx) => {
	const ctx = _ctx ? {
		..._ctx,
		direction: "backward"
	} : { direction: "backward" };
	return _safeParse(_Err)(schema, value, ctx);
};
const _safeDecode = (_Err) => (schema, value, _ctx) => {
	return _safeParse(_Err)(schema, value, _ctx);
};
const _safeEncodeAsync = (_Err) => async (schema, value, _ctx) => {
	const ctx = _ctx ? {
		..._ctx,
		direction: "backward"
	} : { direction: "backward" };
	return _safeParseAsync(_Err)(schema, value, ctx);
};
const _safeDecodeAsync = (_Err) => async (schema, value, _ctx) => {
	return _safeParseAsync(_Err)(schema, value, _ctx);
};
// node_modules/zod/v4/core/regexes.js
/**
* @deprecated CUID v1 is deprecated by its authors due to information leakage
* (timestamps embedded in the id). Use {@link cuid2} instead.
* See https://github.com/paralleldrive/cuid.
*/
const cuid = /^[cC][0-9a-z]{6,}$/;
const cuid2 = /^[0-9a-z]+$/;
const ulid = /^[0-7][0-9A-HJKMNP-TV-Za-hjkmnp-tv-z]{25}$/;
const xid = /^[0-9a-vA-V]{20}$/;
const ksuid = /^[A-Za-z0-9]{27}$/;
const nanoid = /^[a-zA-Z0-9_-]{21}$/;
function nanoidOfLength(length) {
	return new RegExp(`^[a-zA-Z0-9_-]{${length}}$`);
}
/** ISO 8601-1 duration regex. Does not support the 8601-2 extensions like negative durations or fractional/negative components. */
const duration = /^P(?:(\d+W)|(?!.*W)(?=\d|T\d)(\d+Y)?(\d+M)?(\d+D)?(T(?=\d)(\d+H)?(\d+M)?(\d+([.,]\d+)?S)?)?)$/;
/** A regex for any UUID-like identifier: 8-4-4-4-12 hex pattern */
const guid = /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$/;
/** Returns a regex for validating an RFC 9562/4122 UUID.
*
* @param version Optionally specify a version 1-8. If no version is specified, all versions are supported. */
const uuid = (version) => {
	if (!version) return /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$/;
	return new RegExp(`^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-${version}[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12})$`);
};
/** Practical email validation */
const email = /^(?:[A-Za-z0-9_'+\-]+\.)*[A-Za-z0-9_'+\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/;
const _emoji$1 = `^(?=[\\s\\S]*[\\p{Extended_Pictographic}\\p{Regional_Indicator}\\u20E3])[\\p{Extended_Pictographic}\\p{Emoji_Component}]+$`;
function emoji() {
	return new RegExp(_emoji$1, "u");
}
const ipv4 = /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])$/;
const ipv6 = /^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:))$/;
const cidrv4 = /^((25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\/([0-9]|[1-2][0-9]|3[0-2])$/;
const cidrv6 = /^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:))\/(12[0-8]|1[01][0-9]|[1-9]?[0-9])$/;
const base64 = /^$|^(?:[0-9a-zA-Z+/]{4})*(?:(?:[0-9a-zA-Z+/]{2}==)|(?:[0-9a-zA-Z+/]{3}=))?$/;
const base64url = /^(?:[A-Za-z0-9_-]{4})*(?:[A-Za-z0-9_-]{2,3})?$/;
const httpProtocol = /^https?$/;
const e164 = /^\+[1-9]\d{6,14}$/;
const dateSource = `(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))`;
/** Anchors a pattern source. The interpolation lives here rather than at the call site because
* esbuild will not drop a `@__PURE__` call whose own argument interpolates a variable, but it
* will drop `anchor(dateSource)`. Keeping it inline pinned `date` into every bundle. */
function anchor(source) {
	return new RegExp(`^${source}$`);
}
const date = /*@__PURE__*/ anchor(dateSource);
function timeSource(args) {
	const hhmm = `(?:[01]\\d|2[0-3]):[0-5]\\d`;
	return typeof args.precision === "number" ? args.precision === -1 ? `${hhmm}` : args.precision === 0 ? `${hhmm}:[0-5]\\d` : `${hhmm}:[0-5]\\d\\.\\d{${args.precision}}` : args.seconds ? `${hhmm}:[0-5]\\d(?:\\.\\d+)?` : `${hhmm}(?::[0-5]\\d(?:\\.\\d+)?)?`;
}
function time(args) {
	return new RegExp(`^${timeSource(args)}$`);
}
function datetime(args) {
	const opts = ["Z"];
	if (args.offset) opts.push(`([+-](?:[01]\\d|2[0-3]):[0-5]\\d)`);
	const qualified = `${timeSource({
		precision: args.precision,
		seconds: true
	})}(?:${opts.join("|")})`;
	const timeRegex = args.local ? `${qualified}|${timeSource({ precision: args.precision })}` : qualified;
	return new RegExp(`^${dateSource}T(?:${timeRegex})$`);
}
const anyString = /^[\s\S]{0,}$/;
const integer = /^-?\d+$/;
const number$1 = /^-?\d+(?:\.\d+)?$/;
const boolean$1 = /^(?:true|false)$/i;
const _null$2 = /^null$/i;
const lowercase = /^[^A-Z]*$/;
const uppercase = /^[^a-z]*$/;
// node_modules/zod/v4/core/checks.js
const $ZodCheck = /*@__PURE__*/ $constructor("$ZodCheck", (inst, def) => {
	var _a;
	inst._zod ?? (inst._zod = {});
	inst._zod.def = def;
	(_a = inst._zod).onattach ?? (_a.onattach = []);
});
/** Default `when` for length-based checks: run only on non-nullish values with a `length`. */
const _whenHasLength = (payload) => {
	const val = payload.value;
	return !nullish(val) && val.length !== void 0;
};
const numericOriginMap = {
	number: "number",
	bigint: "bigint",
	object: "date"
};
const $ZodCheckLessThan = /*@__PURE__*/ $constructor("$ZodCheckLessThan", (inst, def) => {
	$ZodCheck.init(inst, def);
	const origin = numericOriginMap[typeof def.value];
	inst._zod.check = (payload) => {
		if (def.inclusive ? payload.value <= def.value : payload.value < def.value) return;
		payload.issues.push({
			origin: numericOriginMap[typeof payload.value] ?? origin,
			code: "too_big",
			maximum: typeof def.value === "object" ? def.value.getTime() : def.value,
			input: payload.value,
			inclusive: def.inclusive,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCheckGreaterThan = /*@__PURE__*/ $constructor("$ZodCheckGreaterThan", (inst, def) => {
	$ZodCheck.init(inst, def);
	const origin = numericOriginMap[typeof def.value];
	inst._zod.check = (payload) => {
		if (def.inclusive ? payload.value >= def.value : payload.value > def.value) return;
		payload.issues.push({
			origin: numericOriginMap[typeof payload.value] ?? origin,
			code: "too_small",
			minimum: typeof def.value === "object" ? def.value.getTime() : def.value,
			input: payload.value,
			inclusive: def.inclusive,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCheckMultipleOf = /*@__PURE__*/ $constructor("$ZodCheckMultipleOf", (inst, def) => {
	$ZodCheck.init(inst, def);
	inst._zod.check = (payload) => {
		if (typeof payload.value !== typeof def.value) throw new Error("Cannot mix number and bigint in multiple_of check.");
		if (typeof payload.value === "bigint" ? def.value !== BigInt(0) && payload.value % def.value === BigInt(0) : floatSafeRemainder(payload.value, def.value) === 0) return;
		payload.issues.push({
			origin: typeof payload.value,
			code: "not_multiple_of",
			divisor: def.value,
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCheckNumberFormat = /*@__PURE__*/ $constructor("$ZodCheckNumberFormat", (inst, def) => {
	$ZodCheck.init(inst, def);
	def.format = def.format || "float64";
	const isInt = def.format?.includes("int");
	const origin = isInt ? "int" : "number";
	const [minimum, maximum] = NUMBER_FORMAT_RANGES[def.format];
	inst._zod.check = (payload) => {
		const input = payload.value;
		if (isInt) {
			if (!Number.isInteger(input)) {
				payload.issues.push({
					expected: origin,
					format: def.format,
					code: "invalid_type",
					continue: false,
					input,
					inst
				});
				return;
			}
			if (!Number.isSafeInteger(input)) {
				if (input > 0) payload.issues.push({
					input,
					code: "too_big",
					maximum: Number.MAX_SAFE_INTEGER,
					note: "Integers must be within the safe integer range.",
					inst,
					origin,
					inclusive: true,
					continue: !def.abort
				});
				else payload.issues.push({
					input,
					code: "too_small",
					minimum: Number.MIN_SAFE_INTEGER,
					note: "Integers must be within the safe integer range.",
					inst,
					origin,
					inclusive: true,
					continue: !def.abort
				});
				return;
			}
		}
		if (input < minimum) payload.issues.push({
			origin: "number",
			input,
			code: "too_small",
			minimum,
			inclusive: true,
			inst,
			continue: !def.abort
		});
		if (input > maximum) payload.issues.push({
			origin: "number",
			input,
			code: "too_big",
			maximum,
			inclusive: true,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCheckMaxLength = /*@__PURE__*/ $constructor("$ZodCheckMaxLength", (inst, def) => {
	var _a;
	$ZodCheck.init(inst, def);
	(_a = inst._zod.def).when ?? (_a.when = _whenHasLength);
	inst._zod.check = (payload) => {
		const input = payload.value;
		const units = input.length;
		if ((typeof input === "string" && units > def.maximum ? codePointLength(input) : units) <= def.maximum) return;
		const origin = getLengthableOrigin(input);
		payload.issues.push({
			origin,
			code: "too_big",
			maximum: def.maximum,
			inclusive: true,
			input,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCheckMinLength = /*@__PURE__*/ $constructor("$ZodCheckMinLength", (inst, def) => {
	var _a;
	$ZodCheck.init(inst, def);
	(_a = inst._zod.def).when ?? (_a.when = _whenHasLength);
	inst._zod.check = (payload) => {
		const input = payload.value;
		const units = input.length;
		if ((typeof input === "string" && units >= def.minimum && units < def.minimum * 2 ? codePointLength(input) : units) >= def.minimum) return;
		const origin = getLengthableOrigin(input);
		payload.issues.push({
			origin,
			code: "too_small",
			minimum: def.minimum,
			inclusive: true,
			input,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCheckLengthEquals = /*@__PURE__*/ $constructor("$ZodCheckLengthEquals", (inst, def) => {
	var _a;
	$ZodCheck.init(inst, def);
	(_a = inst._zod.def).when ?? (_a.when = _whenHasLength);
	inst._zod.check = (payload) => {
		const input = payload.value;
		const units = input.length;
		const length = typeof input === "string" && units >= def.length && units <= def.length * 2 ? codePointLength(input) : units;
		if (length === def.length) return;
		const origin = getLengthableOrigin(input);
		const tooBig = length > def.length;
		payload.issues.push({
			origin,
			...tooBig ? {
				code: "too_big",
				maximum: def.length
			} : {
				code: "too_small",
				minimum: def.length
			},
			inclusive: true,
			exact: true,
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCheckStringFormat = /*@__PURE__*/ $constructor("$ZodCheckStringFormat", (inst, def) => {
	var _a, _b;
	$ZodCheck.init(inst, def);
	if (def.pattern) (_a = inst._zod).check ?? (_a.check = (payload) => {
		def.pattern.lastIndex = 0;
		if (def.pattern.test(payload.value)) return;
		payload.issues.push({
			origin: "string",
			code: "invalid_format",
			format: def.format,
			input: payload.value,
			...def.pattern ? { pattern: def.pattern.toString() } : {},
			inst,
			continue: !def.abort
		});
	});
	else (_b = inst._zod).check ?? (_b.check = () => {});
});
const $ZodCheckRegex = /*@__PURE__*/ $constructor("$ZodCheckRegex", (inst, def) => {
	$ZodCheckStringFormat.init(inst, def);
	inst._zod.check = (payload) => {
		def.pattern.lastIndex = 0;
		if (def.pattern.test(payload.value)) return;
		payload.issues.push({
			origin: "string",
			code: "invalid_format",
			format: "regex",
			input: payload.value,
			pattern: def.pattern.toString(),
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCheckLowerCase = /*@__PURE__*/ $constructor("$ZodCheckLowerCase", (inst, def) => {
	def.pattern ?? (def.pattern = lowercase);
	$ZodCheckStringFormat.init(inst, def);
});
const $ZodCheckUpperCase = /*@__PURE__*/ $constructor("$ZodCheckUpperCase", (inst, def) => {
	def.pattern ?? (def.pattern = uppercase);
	$ZodCheckStringFormat.init(inst, def);
});
const $ZodCheckIncludes = /*@__PURE__*/ $constructor("$ZodCheckIncludes", (inst, def) => {
	$ZodCheck.init(inst, def);
	const escapedRegex = escapeRegex(def.includes);
	def.pattern = new RegExp(typeof def.position === "number" ? `^.{${def.position},}${escapedRegex}` : escapedRegex);
	inst._zod.check = (payload) => {
		if (payload.value.includes(def.includes, def.position)) return;
		payload.issues.push({
			origin: "string",
			code: "invalid_format",
			format: "includes",
			includes: def.includes,
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCheckStartsWith = /*@__PURE__*/ $constructor("$ZodCheckStartsWith", (inst, def) => {
	$ZodCheck.init(inst, def);
	const pattern = new RegExp(`^${escapeRegex(def.prefix)}.*`);
	def.pattern ?? (def.pattern = pattern);
	inst._zod.check = (payload) => {
		if (payload.value.startsWith(def.prefix)) return;
		payload.issues.push({
			origin: "string",
			code: "invalid_format",
			format: "starts_with",
			prefix: def.prefix,
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCheckEndsWith = /*@__PURE__*/ $constructor("$ZodCheckEndsWith", (inst, def) => {
	$ZodCheck.init(inst, def);
	const pattern = new RegExp(`.*${escapeRegex(def.suffix)}$`);
	def.pattern ?? (def.pattern = pattern);
	inst._zod.check = (payload) => {
		if (payload.value.endsWith(def.suffix)) return;
		payload.issues.push({
			origin: "string",
			code: "invalid_format",
			format: "ends_with",
			suffix: def.suffix,
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCheckOverwrite = /*@__PURE__*/ $constructor("$ZodCheckOverwrite", (inst, def) => {
	$ZodCheck.init(inst, def);
	inst._zod.check = (payload) => {
		payload.value = def.tx(payload.value);
	};
});
// node_modules/zod/v4/core/doc.js
var Doc = class {
	constructor(args = [], closed = {}) {
		this.content = [];
		this.indent = 0;
		this.args = args;
		this.closed = closed;
	}
	indented(fn) {
		this.indent += 1;
		try {
			fn(this);
		} finally {
			this.indent -= 1;
		}
	}
	write(arg) {
		if (typeof arg === "function") {
			arg(this, { execution: "sync" });
			arg(this, { execution: "async" });
			return;
		}
		const lines = arg.split("\n").filter((x) => x);
		const minIndent = Math.min(...lines.map((x) => x.length - x.trimStart().length));
		const dedented = lines.map((x) => x.slice(minIndent)).map((x) => " ".repeat(this.indent * 2) + x);
		for (const line of dedented) this.content.push(line);
	}
	compile() {
		const F = Function;
		const content = this?.content ?? [``];
		return new F(...Object.keys(this.closed), `return function (${this.args.join(", ")}) {\n${content.join("\n")}\n};`)(...Object.values(this.closed));
	}
};
// node_modules/zod/v4/core/versions.js
const version = {
	major: 4,
	minor: 6,
	patch: 7
};
// node_modules/zod/v4/core/schemas.js
const $ZodType = /*@__PURE__*/ $constructor("$ZodType", (inst, def) => {
	var _a;
	inst ?? (inst = {});
	inst._zod.def = def;
	inst._zod.bag = inst._zod.bag || {};
	inst._zod.version = version;
	const defChecks = inst._zod.def.checks;
	const checks = inst._zod.traits.has("$ZodCheck") ? [inst, ...defChecks ?? []] : defChecks?.length ? [...defChecks] : [];
	for (const ch of checks) for (const fn of ch._zod.onattach) fn(inst);
	if (checks.length === 0) {
		(_a = inst._zod).deferred ?? (_a.deferred = []);
		inst._zod.deferred?.push(() => {
			inst._zod.run = inst._zod.parse;
		});
	} else {
		const runChecks = (payload, checks, ctx) => {
			if (payload.memo) return payload;
			let isAborted = aborted(payload);
			let asyncResult;
			for (const ch of checks) {
				if (ch._zod.def.when) {
					if (explicitlyAborted(payload)) continue;
					if (!ch._zod.def.when(payload)) continue;
				} else if (isAborted) continue;
				const currLen = payload.issues.length;
				const _ = ch._zod.check(payload);
				if (_ instanceof Promise && ctx?.async === false) throw new $ZodAsyncError();
				if (asyncResult || _ instanceof Promise) asyncResult = (asyncResult ?? Promise.resolve()).then(async () => {
					await _;
					if (payload.issues.length === currLen) return;
					attachSchema(payload.issues, currLen, inst);
					if (!isAborted) isAborted = aborted(payload, currLen);
				});
				else {
					if (payload.issues.length === currLen) continue;
					attachSchema(payload.issues, currLen, inst);
					if (!isAborted) isAborted = aborted(payload, currLen);
				}
			}
			if (asyncResult) return asyncResult.then(() => {
				return payload;
			});
			return payload;
		};
		const handleCanaryResult = (canary, payload, ctx) => {
			if (aborted(canary)) {
				canary.aborted = true;
				return canary;
			}
			const checkResult = runChecks(payload, checks, ctx);
			if (checkResult instanceof Promise) {
				if (ctx.async === false) throw new $ZodAsyncError();
				return checkResult.then((checkResult) => inst._zod.parse(checkResult, ctx));
			}
			return inst._zod.parse(checkResult, ctx);
		};
		inst._zod.run = (payload, ctx) => {
			if (ctx.skipChecks) return inst._zod.parse(payload, ctx);
			if (ctx.direction === "backward") {
				const canary = inst._zod.parse({
					value: payload.value,
					issues: []
				}, {
					...ctx,
					skipChecks: true
				});
				if (canary instanceof Promise) return canary.then((canary) => {
					return handleCanaryResult(canary, payload, ctx);
				});
				return handleCanaryResult(canary, payload, ctx);
			}
			const result = inst._zod.parse(payload, ctx);
			if (result instanceof Promise) {
				if (ctx.async === false) throw new $ZodAsyncError();
				return result.then((result) => runChecks(result, checks, ctx));
			}
			return runChecks(result, checks, ctx);
		};
	}
}, {
	get "~standard"() {
		return hide(this, "~standard", standardProps(this));
	},
	set "~standard"(value) {
		own(this, "~standard", value);
	}
});
/** The Standard Schema surface for `inst`. Shared so wrappers can extend it without forcing it. */
const toStandardResult = (r, ctx) => r.issues.length ? { issues: r.issues.map((iss) => finalizeIssue(iss, ctx, config())) } : { value: r.value };
async function validateAsync(inst, value) {
	const ctx = { async: true };
	return toStandardResult(await inst._zod.run({
		value,
		issues: []
	}, ctx), ctx);
}
function standardProps(inst) {
	return {
		validate: (value) => {
			const ctx = { async: false };
			try {
				const r = inst._zod.run({
					value,
					issues: []
				}, ctx);
				if (!(r instanceof Promise)) return toStandardResult(r, ctx);
			} catch (_) {}
			return validateAsync(inst, value);
		},
		vendor: "zod",
		version: 1
	};
}
const $ZodString = /*@__PURE__*/ $constructor("$ZodString", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.pattern = def.pattern ?? anyString;
	inst._zod.parse = (payload, _) => {
		if (def.coerce) try {
			payload.value = String(payload.value);
		} catch (_) {}
		if (typeof payload.value === "string") return payload;
		payload.issues.push({
			expected: "string",
			code: "invalid_type",
			input: payload.value,
			inst
		});
		return payload;
	};
});
const $ZodStringFormat = /*@__PURE__*/ $constructor("$ZodStringFormat", (inst, def) => {
	$ZodCheckStringFormat.init(inst, def);
	$ZodString.init(inst, def);
});
const $ZodGUID = /*@__PURE__*/ $constructor("$ZodGUID", (inst, def) => {
	def.pattern ?? (def.pattern = guid);
	$ZodStringFormat.init(inst, def);
});
const $ZodUUID = /*@__PURE__*/ $constructor("$ZodUUID", (inst, def) => {
	if (def.version) {
		const v = {
			v1: 1,
			v2: 2,
			v3: 3,
			v4: 4,
			v5: 5,
			v6: 6,
			v7: 7,
			v8: 8
		}[def.version];
		if (v === void 0) throw new Error(`Invalid UUID version: "${def.version}"`);
		def.pattern ?? (def.pattern = uuid(v));
	} else def.pattern ?? (def.pattern = uuid());
	$ZodStringFormat.init(inst, def);
});
const $ZodEmail = /*@__PURE__*/ $constructor("$ZodEmail", (inst, def) => {
	def.pattern ?? (def.pattern = email);
	$ZodStringFormat.init(inst, def);
});
function canParseURL(input) {
	try {
		if (typeof URL !== "undefined" && typeof URL.canParse === "function") return URL.canParse(input);
		new URL(input);
		return true;
	} catch {
		return false;
	}
}
function validateURL(trimmed, def) {
	if (!("normalize" in def) && !("hostname" in def) && !("protocol" in def)) return canParseURL(trimmed) || 2;
	return parseURLObject(trimmed, def);
}
/** Parses a URL while preserving the non-normalizing HTTP guard. */
function parseURLObject(trimmed, def) {
	if (!def.normalize && def.protocol?.source === httpProtocol.source && !/^https?:\/\//i.test(trimmed)) return 1;
	try {
		if (typeof URL !== "undefined") {
			const URLStatic = URL;
			if (typeof URLStatic.parse === "function") return URLStatic.parse(trimmed) ?? 2;
		}
		return new URL(trimmed);
	} catch {
		return 2;
	}
}
const asciiTabOrNewline = /[\t\n\r]/g;
/** The URL parser deletes every ASCII tab, LF and CR from its input before it parses, so `new URL("https://exa\nmple.com")` reports on `example.com`. Applying the same deletion to the returned value closes the half of that divergence which can move the host; the parser's other rewrite, stripping C0 controls at the edges, cannot. */
function stripTabAndNewline(value) {
	return value.replace(asciiTabOrNewline, "");
}
function urlHostnameOk(url, hostname) {
	hostname.lastIndex = 0;
	return hostname.test(url.hostname);
}
function urlProtocolOk(url, protocol) {
	protocol.lastIndex = 0;
	return protocol.test(url.protocol.endsWith(":") ? url.protocol.slice(0, -1) : url.protocol);
}
const $ZodURL = /*@__PURE__*/ $constructor("$ZodURL", (inst, def) => {
	$ZodStringFormat.init(inst, def);
	inst._zod.check = (payload) => {
		try {
			const trimmed = payload.value.trim();
			const url = validateURL(trimmed, def);
			if (url === 1) {
				payload.issues.push({
					code: "invalid_format",
					format: "url",
					note: "Invalid URL format",
					input: payload.value,
					inst,
					continue: !def.abort
				});
				return;
			}
			if (url === 2) {
				payload.issues.push({
					code: "invalid_format",
					format: "url",
					input: payload.value,
					inst,
					continue: !def.abort
				});
				return;
			}
			if (url === true) {
				payload.value = stripTabAndNewline(trimmed);
				return;
			}
			if (def.hostname && !urlHostnameOk(url, def.hostname)) payload.issues.push({
				code: "invalid_format",
				format: "url",
				note: "Invalid hostname",
				pattern: def.hostname.source,
				input: payload.value,
				inst,
				continue: !def.abort
			});
			if (def.protocol && !urlProtocolOk(url, def.protocol)) payload.issues.push({
				code: "invalid_format",
				format: "url",
				note: "Invalid protocol",
				pattern: def.protocol.source,
				input: payload.value,
				inst,
				continue: !def.abort
			});
			payload.value = def.normalize ? url.href : stripTabAndNewline(trimmed);
			return;
		} catch (_) {
			payload.issues.push({
				code: "invalid_format",
				format: "url",
				input: payload.value,
				inst,
				continue: !def.abort
			});
		}
	};
});
const $ZodEmoji = /*@__PURE__*/ $constructor("$ZodEmoji", (inst, def) => {
	def.pattern ?? (def.pattern = emoji());
	$ZodStringFormat.init(inst, def);
});
const $ZodNanoID = /*@__PURE__*/ $constructor("$ZodNanoID", (inst, def) => {
	if (def.length !== void 0 && (!Number.isInteger(def.length) || def.length < 1)) throw new Error(`Invalid nanoid length: ${def.length}`);
	def.pattern ?? (def.pattern = def.length === void 0 ? nanoid : nanoidOfLength(def.length));
	$ZodStringFormat.init(inst, def);
});
/**
* @deprecated CUID v1 is deprecated by its authors due to information leakage
* (timestamps embedded in the id). Use {@link $ZodCUID2} instead.
* See https://github.com/paralleldrive/cuid.
*/
const $ZodCUID = /*@__PURE__*/ $constructor("$ZodCUID", (inst, def) => {
	def.pattern ?? (def.pattern = cuid);
	$ZodStringFormat.init(inst, def);
});
const $ZodCUID2 = /*@__PURE__*/ $constructor("$ZodCUID2", (inst, def) => {
	def.pattern ?? (def.pattern = cuid2);
	$ZodStringFormat.init(inst, def);
});
const $ZodULID = /*@__PURE__*/ $constructor("$ZodULID", (inst, def) => {
	def.pattern ?? (def.pattern = ulid);
	$ZodStringFormat.init(inst, def);
});
const $ZodXID = /*@__PURE__*/ $constructor("$ZodXID", (inst, def) => {
	def.pattern ?? (def.pattern = xid);
	$ZodStringFormat.init(inst, def);
});
const $ZodKSUID = /*@__PURE__*/ $constructor("$ZodKSUID", (inst, def) => {
	def.pattern ?? (def.pattern = ksuid);
	$ZodStringFormat.init(inst, def);
});
const $ZodISODateTime = /*@__PURE__*/ $constructor("$ZodISODateTime", (inst, def) => {
	def.pattern ?? (def.pattern = datetime(def));
	$ZodStringFormat.init(inst, def);
});
const $ZodISODate = /*@__PURE__*/ $constructor("$ZodISODate", (inst, def) => {
	def.pattern ?? (def.pattern = date);
	$ZodStringFormat.init(inst, def);
});
const $ZodISOTime = /*@__PURE__*/ $constructor("$ZodISOTime", (inst, def) => {
	def.pattern ?? (def.pattern = time(def));
	$ZodStringFormat.init(inst, def);
});
const $ZodISODuration = /*@__PURE__*/ $constructor("$ZodISODuration", (inst, def) => {
	def.pattern ?? (def.pattern = duration);
	$ZodStringFormat.init(inst, def);
});
const $ZodIPv4 = /*@__PURE__*/ $constructor("$ZodIPv4", (inst, def) => {
	def.pattern ?? (def.pattern = ipv4);
	$ZodStringFormat.init(inst, def);
});
/** An IPv6 address is written with hex digits, colons and dots, and nothing else. The guard is what makes the check below an IPv6 check: `new URL("http://[...]")` parses an authority, not an address, so `@` and `\` re-delimit it and `"::@1\\"` validates against the host `0.0.0.1`. The URL parser also deletes ASCII tab, LF and CR rather than failing, which is how `"::1\n"` validated as `::1`. */
const ipv6Alphabet = /^[0-9a-fA-F:.]+$/;
function isValidIPv6(value) {
	if (!ipv6Alphabet.test(value)) return false;
	return canParseURL(`http://[${value}]`);
}
const $ZodIPv6 = /*@__PURE__*/ $constructor("$ZodIPv6", (inst, def) => {
	def.pattern ?? (def.pattern = ipv6);
	$ZodStringFormat.init(inst, def);
	inst._zod.check = (payload) => {
		if (!isValidIPv6(payload.value)) payload.issues.push({
			code: "invalid_format",
			format: "ipv6",
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCIDRv4 = /*@__PURE__*/ $constructor("$ZodCIDRv4", (inst, def) => {
	def.pattern ?? (def.pattern = cidrv4);
	$ZodStringFormat.init(inst, def);
});
function isValidCIDRv6(value) {
	const parts = value.split("/");
	if (parts.length !== 2) return false;
	const [address, prefix] = parts;
	if (!prefix) return false;
	const prefixNum = Number(prefix);
	if (`${prefixNum}` !== prefix) return false;
	if (prefixNum < 0 || prefixNum > 128) return false;
	return isValidIPv6(address);
}
const $ZodCIDRv6 = /*@__PURE__*/ $constructor("$ZodCIDRv6", (inst, def) => {
	def.pattern ?? (def.pattern = cidrv6);
	$ZodStringFormat.init(inst, def);
	inst._zod.check = (payload) => {
		if (!isValidCIDRv6(payload.value)) payload.issues.push({
			code: "invalid_format",
			format: "cidrv6",
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
function isValidBase64(data) {
	if (data === "") return true;
	if (/\s/.test(data)) return false;
	if (data.length % 4 !== 0) return false;
	try {
		atob(data);
		return true;
	} catch {
		return false;
	}
}
const base64Charset = /^[0-9a-zA-Z+/]*={0,2}$/;
const $ZodBase64 = /*@__PURE__*/ $constructor("$ZodBase64", (inst, def) => {
	def.pattern ?? (def.pattern = base64Charset);
	$ZodStringFormat.init(inst, def);
	inst._zod.check = (payload) => {
		if (isValidBase64(payload.value)) return;
		payload.issues.push({
			code: "invalid_format",
			format: "base64",
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
const base64urlCharset = /^[A-Za-z0-9_-]*$/;
function isValidBase64URL(data) {
	if (!base64urlCharset.test(data)) return false;
	const base64 = data.replace(/[-_]/g, (c) => c === "-" ? "+" : "/");
	return isValidBase64(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
}
const $ZodBase64URL = /*@__PURE__*/ $constructor("$ZodBase64URL", (inst, def) => {
	def.pattern ?? (def.pattern = base64urlCharset);
	$ZodStringFormat.init(inst, def);
	inst._zod.check = (payload) => {
		if (isValidBase64URL(payload.value)) return;
		payload.issues.push({
			code: "invalid_format",
			format: "base64url",
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodE164 = /*@__PURE__*/ $constructor("$ZodE164", (inst, def) => {
	def.pattern ?? (def.pattern = e164);
	$ZodStringFormat.init(inst, def);
});
function isValidJWT(token, algorithm = null) {
	try {
		const tokensParts = token.split(".");
		if (tokensParts.length !== 3) return false;
		const [header] = tokensParts;
		if (!header) return false;
		const parsedHeader = JSON.parse(atob(header));
		if ("typ" in parsedHeader && parsedHeader?.typ !== "JWT") return false;
		if (!parsedHeader.alg) return false;
		if (algorithm && (!("alg" in parsedHeader) || parsedHeader.alg !== algorithm)) return false;
		return true;
	} catch {
		return false;
	}
}
const $ZodJWT = /*@__PURE__*/ $constructor("$ZodJWT", (inst, def) => {
	$ZodStringFormat.init(inst, def);
	inst._zod.check = (payload) => {
		if (isValidJWT(payload.value, def.alg)) return;
		payload.issues.push({
			code: "invalid_format",
			format: "jwt",
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodNumber = /*@__PURE__*/ $constructor("$ZodNumber", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.pattern = number$1;
	inst._zod.parse = (payload, _ctx) => {
		if (def.coerce) try {
			payload.value = Number(payload.value);
		} catch (_) {}
		const input = payload.value;
		if (typeof input === "number" && !Number.isNaN(input) && Number.isFinite(input)) return payload;
		const received = typeof input === "number" ? Number.isNaN(input) ? "NaN" : !Number.isFinite(input) ? String(input) : void 0 : void 0;
		payload.issues.push({
			expected: "number",
			code: "invalid_type",
			input,
			inst,
			...received ? { received } : {}
		});
		return payload;
	};
});
const $ZodNumberFormat = /*@__PURE__*/ $constructor("$ZodNumberFormat", (inst, def) => {
	$ZodCheckNumberFormat.init(inst, def);
	$ZodNumber.init(inst, def);
});
const $ZodBoolean = /*@__PURE__*/ $constructor("$ZodBoolean", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.pattern = boolean$1;
	inst._zod.parse = (payload, _ctx) => {
		if (def.coerce) try {
			payload.value = Boolean(payload.value);
		} catch (_) {}
		const input = payload.value;
		if (typeof input === "boolean") return payload;
		payload.issues.push({
			expected: "boolean",
			code: "invalid_type",
			input,
			inst
		});
		return payload;
	};
});
const $ZodNull = /*@__PURE__*/ $constructor("$ZodNull", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.pattern = _null$2;
	inst._zod.values = /* @__PURE__ */ new Set([null]);
	inst._zod.parse = (payload, _ctx) => {
		const input = payload.value;
		if (input === null) return payload;
		payload.issues.push({
			expected: "null",
			code: "invalid_type",
			input,
			inst
		});
		return payload;
	};
});
const $ZodAny = /*@__PURE__*/ $constructor("$ZodAny", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.parse = (payload) => payload;
});
const $ZodUnknown = /*@__PURE__*/ $constructor("$ZodUnknown", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.parse = (payload) => payload;
});
const $ZodNever = /*@__PURE__*/ $constructor("$ZodNever", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.parse = (payload, _ctx) => {
		payload.issues.push({
			expected: "never",
			code: "invalid_type",
			input: payload.value,
			inst
		});
		return payload;
	};
});
function capSize(inst, size) {
	const caps = sizeCaps(inst._zod.def.checks);
	if (!caps.length) return;
	const cap = Math.min(...caps.map((c) => c[0]));
	const parse = inst._zod.parse;
	inst._zod.parse = (payload, ctx) => {
		const n = size(payload.value);
		if (n > cap && !ctx?.skipChecks && ctx?.direction !== "backward") {
			for (const [max, ch] of sizeCaps(inst._zod.def.checks)) if (n > max && ch._zod.def.when(payload)) {
				const start = payload.issues.length;
				ch._zod.check(payload);
				payload.issues[start].continue = false;
				attachSchema(payload.issues, start, inst);
				return payload;
			}
		}
		return parse(payload, ctx);
	};
}
const arraySize = (input) => Array.isArray(input) ? input.length : -1;
function handleArrayResult(result, final, index) {
	if (result.issues.length) final.issues.push(...prefixIssues(index, result.issues));
	final.value[index] = result.value;
}
const $ZodArray = /*@__PURE__*/ $constructor("$ZodArray", (inst, def) => {
	$ZodType.init(inst, def);
	const memo = globalConfig.memoizer;
	memo?.attach(inst);
	inst._zod.parse = (payload, ctx) => {
		const input = payload.value;
		if (!Array.isArray(input)) {
			payload.issues.push({
				expected: "array",
				code: "invalid_type",
				input,
				inst
			});
			return payload;
		}
		payload.value = memo ? memo.alloc(inst, payload, Array(input.length), ctx) : Array(input.length);
		const proms = [];
		const abortEarly = ctx?.abortEarly;
		for (let i = 0; i < input.length; i++) {
			const item = input[i];
			const result = def.element._zod.run({
				value: item,
				issues: []
			}, ctx);
			if (result instanceof Promise) proms.push(result.then((result) => handleArrayResult(result, payload, i)));
			else {
				handleArrayResult(result, payload, i);
				if (abortEarly && result.issues.length !== 0 && aborted(result)) break;
			}
		}
		if (proms.length) return Promise.all(proms).then(() => payload);
		return payload;
	};
	capSize(inst, arraySize);
});
function handlePropertyResult(result, final, key, input, optin, optout) {
	const isPresent = key in input;
	const isOptionalOut = optout === "optional";
	if (!isPresent && isOptionalOut && optin === "optional") return;
	if (result.issues.length) {
		if (optin !== void 0 && isOptionalOut && !isPresent) return;
		final.issues.push(...prefixIssues(key, result.issues));
	}
	if (!isPresent && optin === void 0) {
		if (!result.issues.length) final.issues.push({
			code: "invalid_type",
			expected: "nonoptional",
			input: void 0,
			path: [key]
		});
		return;
	}
	if (result.value === void 0) {
		if (isPresent || optin === "defaulted" && !isOptionalOut) final.value[key] = void 0;
	} else final.value[key] = result.value;
}
const NO_SYMBOL_KEYS = [];
function normalizeDef(def) {
	const keys = Object.keys(def.shape);
	const ownSymbols = Object.getOwnPropertySymbols(def.shape);
	const symbolKeys = ownSymbols.length ? ownSymbols : NO_SYMBOL_KEYS;
	const allKeys = symbolKeys.length ? [...keys, ...symbolKeys] : keys;
	for (const k of allKeys) if (!def.shape?.[k]?._zod?.traits?.has("$ZodType")) throw new Error(`Invalid element at key "${String(k)}": expected a Zod schema`);
	const okeys = optionalKeys(def.shape);
	return {
		...def,
		allKeys,
		symbolKeys,
		keySet: new Set(keys),
		numKeys: keys.length,
		optionalKeys: new Set(okeys)
	};
}
function handleCatchall(proms, input, payload, ctx, def, inst, abortEarly) {
	const unrecognized = [];
	const keySet = def.keySet;
	const _catchall = def.catchall._zod;
	const t = _catchall.def.type;
	const optin = _catchall.optin;
	const optout = _catchall.optout;
	let seen = 0;
	for (const key in input) {
		if (abortEarly && payload.issues.length !== seen) {
			if (aborted(payload, seen)) break;
			seen = payload.issues.length;
		}
		if (keySet.has(key)) continue;
		if (key === "__proto__") {
			if (t === "never") unrecognized.push(key);
			continue;
		}
		if (t === "never") {
			unrecognized.push(key);
			continue;
		}
		const r = _catchall.run({
			value: input[key],
			issues: []
		}, ctx);
		if (r instanceof Promise) proms.push(r.then((r) => handlePropertyResult(r, payload, key, input, optin, optout)));
		else handlePropertyResult(r, payload, key, input, optin, optout);
	}
	if (unrecognized.length) payload.issues.push({
		code: "unrecognized_keys",
		keys: unrecognized,
		input,
		inst,
		continue: true
	});
	if (!proms.length) return payload;
	return Promise.all(proms).then(() => {
		return payload;
	});
}
const $ZodObject = /*@__PURE__*/ $constructor("$ZodObject", (inst, def) => {
	$ZodType.init(inst, def);
	const desc = Object.getOwnPropertyDescriptor(def, "shape");
	const sh = desc?.get ? desc.get.raw : def.shape ?? {};
	if (sh) {
		const get = () => {
			const newSh = { ...sh };
			Object.defineProperty(def, "shape", { value: newSh });
			get.raw = newSh;
			return newSh;
		};
		get.raw = sh;
		Object.defineProperty(def, "shape", { get });
	}
	const _normalized = cached(() => normalizeDef(def));
	defineLazyInternal(inst, "propValues", (zod) => {
		const shape = zod.def.shape;
		const propValues = {};
		for (const key in shape) {
			const field = shape[key]._zod;
			if (field.values) {
				if (!Object.prototype.hasOwnProperty.call(propValues, key)) assignProp(propValues, key, /* @__PURE__ */ new Set());
				for (const v of field.values) propValues[key].add(v);
				if (field.optin !== void 0) propValues[key].add(void 0);
			}
		}
		return propValues;
	});
	const isObject$1 = isObject;
	const catchall = def.catchall;
	let value;
	const memo = globalConfig.memoizer;
	memo?.attach(inst);
	inst._zod.parse = (payload, ctx) => {
		value ?? (value = _normalized.value);
		const input = payload.value;
		if (!isObject$1(input)) {
			payload.issues.push({
				expected: "object",
				code: "invalid_type",
				input,
				inst
			});
			return payload;
		}
		payload.value = memo ? memo.alloc(inst, payload, {}, ctx) : {};
		const proms = [];
		const shape = value.shape;
		const abortEarly = ctx?.abortEarly;
		let seen = payload.issues.length;
		for (const key of value.allKeys) {
			if (abortEarly && payload.issues.length !== seen) {
				if (aborted(payload, seen)) break;
				seen = payload.issues.length;
			}
			if (key === "__proto__") continue;
			const el = shape[key];
			const optin = el._zod.optin;
			const optout = el._zod.optout;
			const r = el._zod.run({
				value: input[key],
				issues: []
			}, ctx);
			if (r instanceof Promise) proms.push(r.then((r) => handlePropertyResult(r, payload, key, input, optin, optout)));
			else handlePropertyResult(r, payload, key, input, optin, optout);
		}
		if (!catchall) return proms.length ? Promise.all(proms).then(() => payload) : payload;
		return handleCatchall(proms, input, payload, ctx, _normalized.value, inst, abortEarly === true);
	};
});
const $ZodObjectJIT = /*@__PURE__*/ $constructor("$ZodObjectJIT", (inst, def) => {
	$ZodObject.init(inst, def);
	const superParse = inst._zod.parse;
	const _normalized = cached(() => normalizeDef(def));
	const memo = globalConfig.memoizer;
	const generateFastpass = (shape) => {
		const normalized = _normalized.value;
		const syms = normalized.symbolKeys;
		const doc = new Doc(["payload", "ctx"], {
			shape,
			inst,
			memo,
			syms
		});
		const parseStr = (k) => `shape[${k}]._zod.run({ value: input[${k}], issues: [] }, ctx)`;
		const prefixStr = (id, k) => `
          let ${id}_ab = false;
          for (let i = 0; i < ${id}.issues.length; i++) {
            const iss = ${id}.issues[i];
            iss.path = iss.path ? [${k}, ...iss.path] : [${k}];
            payload.issues.push(iss);
            if (iss.continue !== true) ${id}_ab = true;
          }
          if (${id}_ab && ctx && ctx.abortEarly) {
            payload.value = newResult;
            return payload;
          }`;
		doc.write(`const input = payload.value;`);
		const ids = Object.create(null);
		let counter = 0;
		for (const key of normalized.allKeys) ids[key] = `key_${counter++}`;
		doc.write(memo ? `const newResult = memo.alloc(inst, payload, {}, ctx);` : `const newResult = {};`);
		for (const key of normalized.allKeys) {
			if (key === "__proto__") continue;
			const id = ids[key];
			const k = typeof key === "symbol" ? `syms[${syms.indexOf(key)}]` : esc(key);
			const isPresent = `${k} in input`;
			const schema = shape[key];
			const optin = schema?._zod?.optin;
			const isOptionalIn = optin !== void 0;
			const isOptionalOut = schema?._zod?.optout === "optional";
			doc.write(`const ${id} = ${parseStr(k)};`);
			if (isOptionalIn && isOptionalOut) {
				const assign = optin === "optional" ? `${id}_present` : `${id}.value !== undefined || ${id}_present`;
				doc.write(`
        const ${id}_present = ${isPresent};
        if (!${id}.issues.length || ${id}_present) {
          if (${id}.issues.length) {${prefixStr(id, k)}
          }

          if (${assign}) {
            newResult[${k}] = ${id}.value;
          }
        }

      `);
			} else if (!isOptionalIn) doc.write(`
        const ${id}_present = ${isPresent};
        if (${id}.issues.length) {${prefixStr(id, k)}
        }
        if (!${id}_present && !${id}.issues.length) {
          payload.issues.push({
            code: "invalid_type",
            expected: "nonoptional",
            input: undefined,
            path: [${k}]
          });
          if (ctx && ctx.abortEarly) {
            payload.value = newResult;
            return payload;
          }
        }

        if (${id}_present) {
          newResult[${k}] = ${id}.value;
        }

      `);
			else {
				doc.write(`
        if (${id}.issues.length) {${prefixStr(id, k)}
        }
      `);
				if (optin === "defaulted") doc.write(`newResult[${k}] = ${id}.value;`);
				else doc.write(`
        if (${id}.value !== undefined || ${isPresent}) {
          newResult[${k}] = ${id}.value;
        }
      `);
			}
		}
		doc.write(`payload.value = newResult;`);
		doc.write(`return payload;`);
		return doc.compile();
	};
	let fastpass;
	const isObject$2 = isObject;
	const jit = !globalConfig.jitless;
	const fastEnabled = jit && allowsEval.value;
	const catchall = def.catchall;
	let value;
	inst._zod.parse = (payload, ctx) => {
		value ?? (value = _normalized.value);
		const input = payload.value;
		if (!isObject$2(input)) {
			payload.issues.push({
				expected: "object",
				code: "invalid_type",
				input,
				inst
			});
			return payload;
		}
		if (jit && fastEnabled && ctx?.async === false && ctx.jitless !== true) {
			if (!fastpass) fastpass = generateFastpass(def.shape);
			payload = fastpass(payload, ctx);
			if (!catchall) return payload;
			return handleCatchall([], input, payload, ctx, value, inst, ctx?.abortEarly === true);
		}
		return superParse(payload, ctx);
	};
});
function handleUnionResults(results, final, inst, ctx) {
	for (const result of results) if (result.issues.length === 0) {
		final.value = result.value;
		return final;
	}
	const nonaborted = results.filter((r) => !aborted(r));
	if (nonaborted.length === 1) {
		final.value = nonaborted[0].value;
		return nonaborted[0];
	}
	final.issues.push({
		code: "invalid_union",
		input: final.value,
		inst,
		errors: results.map((result) => result.issues.map((iss) => finalizeIssue(iss, ctx, config())))
	});
	return final;
}
const $ZodUnion = /*@__PURE__*/ $constructor("$ZodUnion", (inst, def) => {
	$ZodType.init(inst, def);
	defineLazyInternal(inst, "optin", (zod) => zod.def.options.some((o) => o._zod.optin === "defaulted") ? "defaulted" : zod.def.options.some((o) => o._zod.optin !== void 0) ? "optional" : void 0);
	defineLazyInternal(inst, "optout", (zod) => zod.def.options.some((o) => o._zod.optout === "optional") ? "optional" : void 0);
	defineLazyInternal(inst, "values", (zod) => {
		if (zod.def.options.every((o) => o._zod.values)) return new Set(zod.def.options.flatMap((option) => Array.from(option._zod.values)));
	});
	defineLazyInternal(inst, "pattern", (zod) => {
		if (zod.def.options.every((o) => o._zod.pattern)) {
			const patterns = zod.def.options.map((o) => o._zod.pattern);
			return new RegExp(`^(${patterns.map((p) => cleanRegex(p.source)).join("|")})$`);
		}
	});
	const first = def.options.length === 1 ? def.options[0]._zod.run : null;
	inst._zod.parse = (payload, ctx) => {
		if (first) return first(payload, ctx);
		let async = false;
		const results = [];
		for (const option of def.options) {
			const result = option._zod.run({
				value: payload.value,
				issues: []
			}, ctx);
			if (result instanceof Promise) {
				results.push(result);
				async = true;
			} else {
				if (result.issues.length === 0) return result;
				results.push(result);
			}
		}
		if (!async) return handleUnionResults(results, payload, inst, ctx);
		return Promise.all(results).then((results) => {
			return handleUnionResults(results, payload, inst, ctx);
		});
	};
});
function discriminatorMap(def) {
	const map = /* @__PURE__ */ new Map();
	for (const option of def.options) {
		const values = option._zod.propValues?.[def.discriminator];
		if (!values || values.size === 0) throw new Error(`Invalid discriminated union option at index "${def.options.indexOf(option)}"`);
		for (const value of values) if (map.has(value)) {
			if (value !== void 0) throw new Error(`Duplicate discriminator value "${String(value)}"`);
			map.set(value, null);
		} else map.set(value, option);
	}
	return map;
}
const $ZodDiscriminatedUnion = /*@__PURE__*/ $constructor("$ZodDiscriminatedUnion", (inst, def) => {
	def.inclusive = false;
	$ZodUnion.init(inst, def);
	const _super = inst._zod.parse;
	defineLazyInternal(inst, "propValues", (zod) => {
		const propValues = {};
		let undefinedCount = 0;
		for (const option of zod.def.options) {
			const pv = option._zod.propValues;
			if (!pv || Object.keys(pv).length === 0) throw new Error(`Invalid discriminated union option at index "${zod.def.options.indexOf(option)}"`);
			if (pv[zod.def.discriminator]?.has(void 0)) undefinedCount++;
			for (const [k, v] of Object.entries(pv)) {
				if (!Object.prototype.hasOwnProperty.call(propValues, k)) assignProp(propValues, k, /* @__PURE__ */ new Set());
				for (const val of v) propValues[k].add(val);
			}
		}
		if (!zod.def.unionFallback && undefinedCount > 1) propValues[zod.def.discriminator]?.delete(void 0);
		return propValues;
	});
	def.options.forEach((option, i) => {
		const propShape = rawShape(option._zod.def);
		if (propShape && !Object.prototype.hasOwnProperty.call(propShape, def.discriminator)) throw new Error(`Invalid discriminated union option at index "${i}"`);
	});
	const disc = cached(() => discriminatorMap(def));
	inst._zod.parse = (payload, ctx) => {
		const input = payload.value;
		if (!isObject(input)) {
			payload.issues.push({
				code: "invalid_type",
				expected: "object",
				input,
				inst
			});
			return payload;
		}
		const value = input?.[def.discriminator];
		const opt = disc.value.get(value);
		if (opt && (value !== void 0 || ctx.direction !== "backward")) return opt._zod.run(payload, ctx);
		if (def.unionFallback || ctx.direction === "backward") return _super(payload, ctx);
		payload.issues.push({
			code: "invalid_union",
			errors: [],
			note: "No matching discriminator",
			discriminator: def.discriminator,
			options: Array.from(disc.value.keys()).filter((value) => disc.value.get(value) !== null),
			input,
			path: [def.discriminator],
			inst
		});
		return payload;
	};
});
const $ZodIntersection = /*@__PURE__*/ $constructor("$ZodIntersection", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.parse = (payload, ctx) => {
		const input = payload.value;
		const left = def.left._zod.run({
			value: input,
			issues: []
		}, ctx);
		const right = def.right._zod.run({
			value: input,
			issues: []
		}, ctx);
		if (left instanceof Promise || right instanceof Promise) return Promise.all([left, right]).then(([left, right]) => {
			return handleIntersectionResults(payload, left, right);
		});
		return handleIntersectionResults(payload, left, right);
	};
});
function mergeValues(a, b) {
	if (a === b) return {
		valid: true,
		data: a
	};
	if (a instanceof Date && b instanceof Date && +a === +b) return {
		valid: true,
		data: a
	};
	if (isPlainObject(a) && isPlainObject(b)) {
		const bKeys = Object.keys(b);
		const sharedKeys = Object.keys(a).filter((key) => bKeys.indexOf(key) !== -1);
		const newObj = {
			...a,
			...b
		};
		if (Object.prototype.hasOwnProperty.call(newObj, "__proto__")) delete newObj.__proto__;
		for (const key of sharedKeys) {
			if (key === "__proto__") continue;
			const sharedValue = mergeValues(a[key], b[key]);
			if (!sharedValue.valid) return {
				valid: false,
				mergeErrorPath: [key, ...sharedValue.mergeErrorPath]
			};
			newObj[key] = sharedValue.data;
		}
		return {
			valid: true,
			data: newObj
		};
	}
	if (Array.isArray(a) && Array.isArray(b)) {
		if (a.length !== b.length) return {
			valid: false,
			mergeErrorPath: []
		};
		const newArray = [];
		for (let index = 0; index < a.length; index++) {
			const sharedValue = mergeValues(a[index], b[index]);
			if (!sharedValue.valid) return {
				valid: false,
				mergeErrorPath: [index, ...sharedValue.mergeErrorPath]
			};
			newArray.push(sharedValue.data);
		}
		return {
			valid: true,
			data: newArray
		};
	}
	return {
		valid: false,
		mergeErrorPath: []
	};
}
function handleIntersectionResults(result, left, right) {
	const unrecKeys = /* @__PURE__ */ new Map();
	let unrecIssue;
	const keyIssues = /* @__PURE__ */ new Map();
	const collect = (iss, side) => {
		let keys;
		if (iss.code === "unrecognized_keys" && !iss.path?.length) {
			unrecIssue ?? (unrecIssue = iss);
			keys = iss.keys;
		} else if (iss.code === "invalid_key" && iss.origin === "record" && iss.path?.length === 1) {
			const k = String(iss.path[0]);
			if (!keyIssues.has(k)) keyIssues.set(k, iss);
			keys = [k];
		} else return false;
		for (const k of keys) {
			if (!unrecKeys.has(k)) unrecKeys.set(k, {});
			unrecKeys.get(k)[side] = true;
		}
		return true;
	};
	for (const iss of left.issues) if (!collect(iss, "l")) result.issues.push(iss);
	for (const iss of right.issues) if (!collect(iss, "r")) result.issues.push(iss);
	const bothKeys = [...unrecKeys].filter(([, f]) => f.l && f.r).map(([k]) => k);
	if (bothKeys.length) {
		const aggregated = unrecIssue ? bothKeys.filter((k) => unrecIssue.keys.includes(k)) : [];
		if (aggregated.length) result.issues.push({
			...unrecIssue,
			keys: aggregated
		});
		for (const k of bothKeys) if (!aggregated.includes(k) && keyIssues.has(k)) result.issues.push(keyIssues.get(k));
	}
	const merged = mergeValues(left.value, right.value);
	if (!merged.valid) {
		if (aborted(result)) return result;
		throw new Error(`Unmergable intersection. Error path: ${JSON.stringify(merged.mergeErrorPath)}`);
	}
	result.value = merged.data;
	return result;
}
const $ZodRecord = /*@__PURE__*/ $constructor("$ZodRecord", (inst, def) => {
	$ZodType.init(inst, def);
	const memo = globalConfig.memoizer;
	memo?.attach(inst);
	inst._zod.parse = (payload, ctx) => {
		const input = payload.value;
		if (!isPlainObject(input)) {
			payload.issues.push({
				expected: "record",
				code: "invalid_type",
				input,
				inst
			});
			return payload;
		}
		const proms = [];
		const values = def.keyType._zod.values;
		if (values && !def.partial) {
			payload.value = memo ? memo.alloc(inst, payload, {}, ctx) : {};
			const recordKeys = /* @__PURE__ */ new Set();
			for (const key of values) if (typeof key === "string" || typeof key === "number" || typeof key === "symbol") {
				recordKeys.add(typeof key === "number" ? key.toString() : key);
				if (key === "__proto__") continue;
				const keyResult = def.keyType._zod.run({
					value: key,
					issues: []
				}, ctx);
				if (keyResult instanceof Promise) throw new Error("Async schemas not supported in object keys currently");
				if (keyResult.issues.length) {
					payload.issues.push({
						code: "invalid_key",
						origin: "record",
						issues: keyResult.issues.map((iss) => finalizeIssue(iss, ctx, config())),
						input: key,
						path: [key],
						inst
					});
					continue;
				}
				const outKey = keyResult.value;
				if (outKey === "__proto__") continue;
				const result = def.valueType._zod.run({
					value: input[key],
					issues: []
				}, ctx);
				if (result instanceof Promise) proms.push(result.then((result) => {
					if (result.issues.length) payload.issues.push(...prefixIssues(key, result.issues));
					payload.value[outKey] = result.value;
				}));
				else {
					if (result.issues.length) payload.issues.push(...prefixIssues(key, result.issues));
					payload.value[outKey] = result.value;
				}
			}
			let unrecognized;
			for (const key in input) if (!recordKeys.has(key)) {
				if (def.mode === "loose") {
					if (key === "__proto__") continue;
					payload.value[key] = input[key];
				} else {
					unrecognized = unrecognized ?? [];
					unrecognized.push(key);
				}
			}
			if (unrecognized && unrecognized.length > 0) payload.issues.push({
				code: "unrecognized_keys",
				input,
				inst,
				keys: unrecognized,
				continue: true
			});
		} else {
			payload.value = memo ? memo.alloc(inst, payload, {}, ctx) : {};
			let unrecognized;
			for (const key of Reflect.ownKeys(input)) {
				if (key === "__proto__") continue;
				if (!Object.prototype.propertyIsEnumerable.call(input, key)) continue;
				let keyResult = def.keyType._zod.run({
					value: key,
					issues: []
				}, ctx);
				if (keyResult instanceof Promise) throw new Error("Async schemas not supported in object keys currently");
				if (typeof key === "string" && number$1.test(key) && keyResult.issues.length) {
					const retryResult = def.keyType._zod.run({
						value: Number(key),
						issues: []
					}, ctx);
					if (retryResult instanceof Promise) throw new Error("Async schemas not supported in object keys currently");
					if (retryResult.issues.length === 0) keyResult = retryResult;
				}
				if (keyResult.issues.length) {
					if (def.mode === "loose") payload.value[key] = input[key];
					else if (values) {
						unrecognized = unrecognized ?? [];
						unrecognized.push(key);
					} else payload.issues.push({
						code: "invalid_key",
						origin: "record",
						issues: keyResult.issues.map((iss) => finalizeIssue(iss, ctx, config())),
						input: key,
						path: [key],
						inst
					});
					continue;
				}
				const outKey = keyResult.value;
				if (outKey === "__proto__") continue;
				const result = def.valueType._zod.run({
					value: input[key],
					issues: []
				}, ctx);
				if (result instanceof Promise) proms.push(result.then((result) => {
					if (result.issues.length) payload.issues.push(...prefixIssues(key, result.issues));
					payload.value[outKey] = result.value;
				}));
				else {
					if (result.issues.length) payload.issues.push(...prefixIssues(key, result.issues));
					payload.value[outKey] = result.value;
				}
			}
			if (unrecognized && unrecognized.length > 0) payload.issues.push({
				code: "unrecognized_keys",
				input,
				inst,
				keys: unrecognized,
				continue: true
			});
		}
		if (proms.length) return Promise.all(proms).then(() => payload);
		return payload;
	};
});
const $ZodEnum = /*@__PURE__*/ $constructor("$ZodEnum", (inst, def) => {
	$ZodType.init(inst, def);
	const values = getEnumValues(def.entries);
	const valuesSet = new Set(values);
	inst._zod.values = valuesSet;
	defineLazyInternal(inst, "pattern", (zod) => {
		const patternValues = getEnumValues(zod.def.entries).filter((k) => propertyKeyTypes.has(typeof k));
		return new RegExp(patternValues.length ? `^(${patternValues.map((o) => escapeRegex(o.toString())).join("|")})$` : "^[^\\s\\S]$");
	});
	inst._zod.parse = (payload, _ctx) => {
		const input = payload.value;
		if (valuesSet.has(input)) return payload;
		payload.issues.push({
			code: "invalid_value",
			values,
			input,
			inst
		});
		return payload;
	};
});
const $ZodLiteral = /*@__PURE__*/ $constructor("$ZodLiteral", (inst, def) => {
	$ZodType.init(inst, def);
	const values = new Set(def.values);
	inst._zod.values = values;
	defineLazyInternal(inst, "pattern", (zod) => {
		const vals = zod.def.values;
		return new RegExp(vals.length ? `^(${vals.map((o) => typeof o === "string" ? escapeRegex(o) : o ? escapeRegex(o.toString()) : String(o)).join("|")})$` : "^[^\\s\\S]$");
	});
	inst._zod.parse = (payload, _ctx) => {
		const input = payload.value;
		if (values.has(input)) return payload;
		payload.issues.push({
			code: "invalid_value",
			values: def.values,
			input,
			inst
		});
		return payload;
	};
});
const $ZodTransform = /*@__PURE__*/ $constructor("$ZodTransform", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.optin = "optional";
	globalConfig.memoizer?.guard(inst);
	inst._zod.parse = (payload, ctx) => {
		if (ctx.direction === "backward") throw new $ZodEncodeError(inst.constructor.name);
		const _out = def.transform(payload.value, payload);
		if (ctx.async) return (_out instanceof Promise ? _out : Promise.resolve(_out)).then((output) => {
			payload.value = output;
			return payload;
		});
		if (_out instanceof Promise) throw new $ZodAsyncError();
		payload.value = _out;
		return payload;
	};
});
function handleOptionalResult(payload, result) {
	payload.value = result.issues.length ? void 0 : result.value;
	return payload;
}
const $ZodOptional = /*@__PURE__*/ $constructor("$ZodOptional", (inst, def) => {
	$ZodType.init(inst, def);
	defineLazyInternal(inst, "optin", (zod) => zod.def.innerType._zod.optin === "defaulted" ? "defaulted" : "optional");
	inst._zod.optout = "optional";
	defineLazyInternal(inst, "values", (zod) => {
		const values = zod.def.innerType._zod.values;
		return values ? /* @__PURE__ */ new Set([...values, void 0]) : void 0;
	});
	defineLazyInternal(inst, "pattern", (zod) => {
		const pattern = zod.def.innerType._zod.pattern;
		return pattern ? new RegExp(`^(${cleanRegex(pattern.source)})?$`) : void 0;
	});
	inst._zod.parse = (payload, ctx) => {
		if (payload.value === void 0) {
			if (def.innerType._zod.optin !== "defaulted") return payload;
			const result = def.innerType._zod.run({
				value: payload.value,
				issues: []
			}, ctx);
			if (result instanceof Promise) return result.then((result) => handleOptionalResult(payload, result));
			return handleOptionalResult(payload, result);
		}
		return def.innerType._zod.run(payload, ctx);
	};
});
const $ZodExactOptional = /*@__PURE__*/ $constructor("$ZodExactOptional", (inst, def) => {
	$ZodOptional.init(inst, def);
	defineLazyInternal(inst, "values", (zod) => zod.def.innerType._zod.values);
	defineLazyInternal(inst, "pattern", (zod) => zod.def.innerType._zod.pattern);
	inst._zod.parse = (payload, ctx) => {
		return def.innerType._zod.run(payload, ctx);
	};
});
const $ZodNullable = /*@__PURE__*/ $constructor("$ZodNullable", (inst, def) => {
	$ZodType.init(inst, def);
	defineLazyInternal(inst, "optin", (zod) => zod.def.innerType._zod.optin);
	defineLazyInternal(inst, "optout", (zod) => zod.def.innerType._zod.optout);
	defineLazyInternal(inst, "pattern", (zod) => {
		const pattern = zod.def.innerType._zod.pattern;
		return pattern ? new RegExp(`^(${cleanRegex(pattern.source)}|null)$`) : void 0;
	});
	defineLazyInternal(inst, "values", (zod) => {
		return zod.def.innerType._zod.values ? /* @__PURE__ */ new Set([...zod.def.innerType._zod.values, null]) : void 0;
	});
	inst._zod.parse = (payload, ctx) => {
		if (payload.value === null) return payload;
		return def.innerType._zod.run(payload, ctx);
	};
});
const $ZodDefault = /*@__PURE__*/ $constructor("$ZodDefault", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.optin = "defaulted";
	defineLazyInternal(inst, "values", (zod) => zod.def.innerType._zod.values);
	inst._zod.parse = (payload, ctx) => {
		if (ctx.direction === "backward") return def.innerType._zod.run(payload, ctx);
		if (payload.value === void 0) {
			payload.value = def.defaultValue;
			/**
			* $ZodDefault returns the default value immediately in forward direction.
			* It doesn't pass the default value into the validator ("prefault"). There's no reason to pass the default value through validation. The validity of the default is enforced by TypeScript statically. Otherwise, it's the responsibility of the user to ensure the default is valid. In the case of pipes with divergent in/out types, you can specify the default on the `in` schema of your ZodPipe to set a "prefault" for the pipe.   */
			return payload;
		}
		const result = def.innerType._zod.run(payload, ctx);
		if (result instanceof Promise) return result.then((result) => handleDefaultResult(result, def));
		return handleDefaultResult(result, def);
	};
});
function handleDefaultResult(payload, def) {
	if (payload.value === void 0) payload.value = def.defaultValue;
	return payload;
}
const $ZodPrefault = /*@__PURE__*/ $constructor("$ZodPrefault", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.optin = "defaulted";
	defineLazyInternal(inst, "values", (zod) => zod.def.innerType._zod.values);
	inst._zod.parse = (payload, ctx) => {
		if (ctx.direction === "backward") return def.innerType._zod.run(payload, ctx);
		if (payload.value === void 0) payload.value = def.defaultValue;
		return def.innerType._zod.run(payload, ctx);
	};
});
const $ZodNonOptional = /*@__PURE__*/ $constructor("$ZodNonOptional", (inst, def) => {
	$ZodType.init(inst, def);
	defineLazyInternal(inst, "values", (zod) => {
		const v = zod.def.innerType._zod.values;
		return v ? new Set([...v].filter((x) => x !== void 0)) : void 0;
	});
	inst._zod.parse = (payload, ctx) => {
		const result = def.innerType._zod.run(payload, ctx);
		if (result instanceof Promise) return result.then((result) => handleNonOptionalResult(result, inst));
		return handleNonOptionalResult(result, inst);
	};
});
function handleNonOptionalResult(payload, inst) {
	if (!payload.issues.length && payload.value === void 0) payload.issues.push({
		code: "invalid_type",
		expected: "nonoptional",
		input: payload.value,
		inst
	});
	return payload;
}
function handleCatchResult(payload, result, def, ctx) {
	if (!result.issues.length) {
		payload.value = result.value;
		if (result.memo) payload.memo = true;
		return payload;
	}
	payload.value = def.catchValue({
		...result,
		value: payload.value,
		error: { issues: result.issues.map((iss) => finalizeIssue(iss, ctx, config())) },
		input: payload.value
	});
	return payload;
}
const $ZodCatch = /*@__PURE__*/ $constructor("$ZodCatch", (inst, def) => {
	$ZodType.init(inst, def);
	defineLazyInternal(inst, "optin", (zod) => zod.def.innerType._zod.optin === "defaulted" ? "defaulted" : "optional");
	defineLazyInternal(inst, "optout", (zod) => zod.def.innerType._zod.optout);
	defineLazyInternal(inst, "values", (zod) => zod.def.innerType._zod.values);
	inst._zod.parse = (payload, ctx) => {
		if (ctx.direction === "backward") return def.innerType._zod.run(payload, ctx);
		const result = def.innerType._zod.run({
			value: payload.value,
			issues: []
		}, ctx);
		if (result instanceof Promise) return result.then((result) => handleCatchResult(payload, result, def, ctx));
		return handleCatchResult(payload, result, def, ctx);
	};
});
const $ZodPipe = /*@__PURE__*/ $constructor("$ZodPipe", (inst, def) => {
	$ZodType.init(inst, def);
	defineLazyInternal(inst, "values", (zod) => zod.def.in._zod.values);
	defineLazyInternal(inst, "optin", (zod) => zod.def.in._zod.optin);
	defineLazyInternal(inst, "optout", (zod) => zod.def.out._zod.optout);
	defineLazyInternal(inst, "propValues", (zod) => zod.def.in._zod.propValues);
	inst._zod.parse = (payload, ctx) => {
		if (ctx.direction === "backward") {
			const right = def.out._zod.run(payload, ctx);
			if (right instanceof Promise) return right.then((right) => handlePipeResult(right, def.in, ctx));
			return handlePipeResult(right, def.in, ctx);
		}
		const left = def.in._zod.run(payload, ctx);
		if (left instanceof Promise) return left.then((left) => handlePipeResult(left, def.out, ctx));
		return handlePipeResult(left, def.out, ctx);
	};
});
function handlePipeResult(left, next, ctx) {
	if (left.issues.some((iss) => iss.code !== "unrecognized_keys")) {
		left.aborted = true;
		return left;
	}
	return next._zod.run({
		value: left.value,
		issues: left.issues
	}, ctx);
}
const $ZodPreprocess = /*@__PURE__*/ $constructor("$ZodPreprocess", (inst, def) => {
	$ZodPipe.init(inst, def);
});
const $ZodReadonly = /*@__PURE__*/ $constructor("$ZodReadonly", (inst, def) => {
	$ZodType.init(inst, def);
	defineLazyInternal(inst, "propValues", (zod) => zod.def.innerType._zod.propValues);
	defineLazyInternal(inst, "values", (zod) => zod.def.innerType._zod.values);
	defineLazyInternal(inst, "optin", (zod) => zod.def.innerType?._zod?.optin);
	defineLazyInternal(inst, "optout", (zod) => zod.def.innerType?._zod?.optout);
	inst._zod.parse = (payload, ctx) => {
		if (ctx.direction === "backward") return def.innerType._zod.run(payload, ctx);
		const result = def.innerType._zod.run(payload, ctx);
		if (result instanceof Promise) return result.then(handleReadonlyResult);
		return handleReadonlyResult(result);
	};
});
function handleReadonlyResult(payload) {
	if (!payload.memo) payload.value = Object.freeze(payload.value);
	return payload;
}
const $ZodLazy = /*@__PURE__*/ $constructor("$ZodLazy", (inst, def) => {
	$ZodType.init(inst, def);
	defineLazy(inst._zod, "innerType", () => {
		const d = def;
		if (!d._cachedInner) d._cachedInner = def.getter();
		return d._cachedInner;
	});
	defineLazyInternal(inst, "pattern", (zod) => zod.innerType?._zod?.pattern);
	defineLazyInternal(inst, "propValues", (zod) => zod.innerType?._zod?.propValues);
	defineLazyInternal(inst, "optin", (zod) => zod.innerType?._zod?.optin ?? void 0);
	defineLazyInternal(inst, "optout", (zod) => zod.innerType?._zod?.optout ?? void 0);
	inst._zod.parse = (payload, ctx) => {
		return inst._zod.innerType._zod.run(payload, ctx);
	};
});
const $ZodCustom = /*@__PURE__*/ $constructor("$ZodCustom", (inst, def) => {
	$ZodCheck.init(inst, def);
	$ZodType.init(inst, def);
	inst._zod.parse = (payload, _) => {
		return payload;
	};
	inst._zod.check = (payload) => {
		const input = payload.value;
		const r = def.fn(input);
		if (r instanceof Promise) return r.then((r) => handleRefineResult(r, payload, input, inst));
		handleRefineResult(r, payload, input, inst);
	};
});
function handleRefineResult(result, payload, input, inst) {
	if (!result) {
		const _iss = {
			code: "custom",
			input,
			inst,
			path: [...inst._zod.def.path ?? []],
			continue: !inst._zod.def.abort
		};
		if (inst._zod.def.params) _iss.params = inst._zod.def.params;
		payload.issues.push(issue(_iss));
	}
}
// node_modules/zod/v4/core/memoizer.js
var $ZodCyclicError = class extends Error {
	constructor() {
		super(`Cannot parse a reference cycle that closes through a transform`);
		this.name = "ZodCyclicError";
	}
};
/** Keyed off the context object every schema in one parse call already shares. */
const STATE = "~memo";
const NO_ISSUES = [];
function isRef(value) {
	return value !== null && typeof value === "object";
}
function cloneIssues(issues) {
	return issues.map((iss) => iss.path ? {
		...iss,
		path: iss.path.slice()
	} : { ...iss });
}
const recursive = /*@__PURE__*/ new WeakMap();
/** What the walk established, in order of certainty: ordered so the strongest answer among children wins. */
const NONE = 0;
const ASSUMED = 1;
const PROVEN = 2;
/** Whether this schema's subtree contains a cycle, so one parse can re-enter it. */
function isRecursive(inst, stack, resolve) {
	const cached = recursive.get(inst);
	if (cached !== void 0) return cached ? PROVEN : NONE;
	if (stack.has(inst)) return PROVEN;
	stack.add(inst);
	let result = NONE;
	const check = (child) => {
		if (result !== PROVEN && child?._zod) {
			const answer = isRecursive(child, stack, resolve);
			if (answer > result) result = answer;
		}
	};
	const shape = (sh, spread) => {
		let answer = NONE;
		for (const key of Reflect.ownKeys(sh)) {
			const desc = Object.getOwnPropertyDescriptor(sh, key);
			if (spread && !desc.enumerable) continue;
			const child = desc.get ? ASSUMED : desc.value?._zod ? isRecursive(desc.value, stack, resolve) : NONE;
			if (child > answer) answer = child;
		}
		return answer;
	};
	const merge = (answer) => {
		if (answer > result) result = answer;
	};
	const def = inst._zod.def;
	switch (def.type) {
		case "object": {
			const raw = rawShape(def);
			merge(raw ? shape(raw, true) : ASSUMED);
			check(def.catchall);
			break;
		}
		case "array":
			check(def.element);
			break;
		case "tuple":
			for (const el of def.items) check(el);
			check(def.rest);
			break;
		case "record":
		case "map":
			check(def.keyType);
			check(def.valueType);
			break;
		case "set":
			check(def.valueType);
			break;
		case "union":
			for (const el of def.options) check(el);
			break;
		case "intersection":
			check(def.left);
			check(def.right);
			break;
		case "optional":
		case "nullable":
		case "default":
		case "prefault":
		case "catch":
		case "readonly":
		case "nonoptional":
		case "promise":
		case "success":
			check(def.innerType);
			break;
		case "pipe":
			check(def.in);
			check(def.out);
			break;
		case "function":
			check(def.input);
			check(def.output);
			break;
		case "lazy": {
			const inner = def._cachedInner ?? (resolve ? inst._zod.innerType : void 0);
			merge(inner ? isRecursive(inner, stack, false) : ASSUMED);
			break;
		}
		case "template_literal":
		case "string":
		case "number":
		case "int":
		case "boolean":
		case "bigint":
		case "symbol":
		case "undefined":
		case "null":
		case "void":
		case "never":
		case "any":
		case "unknown":
		case "date":
		case "nan":
		case "enum":
		case "literal":
		case "file":
		case "transform":
		case "custom": break;
		default: for (const key in def) {
			const desc = Object.getOwnPropertyDescriptor(def, key);
			if (!desc || desc.get) continue;
			const value = desc.value;
			if (!value || typeof value !== "object") continue;
			if (value._zod) check(value);
			else if (Array.isArray(value)) for (const el of value) check(el);
		}
	}
	stack.delete(inst);
	return settle(inst, result);
}
/** An assumed answer must not outlive the resolution that settles it, so only a certain one is cached. */
function settle(inst, answer) {
	if (answer !== ASSUMED) recursive.set(inst, answer === PROVEN);
	return answer;
}
function bucketFor(state, inst) {
	let bucket = state.buckets.get(inst);
	if (!bucket) {
		bucket = /* @__PURE__ */ new WeakMap();
		state.buckets.set(inst, bucket);
	}
	return bucket;
}
let handoff;
const open = [];
const memo = {
	alloc(_inst, payload, empty) {
		const bucket = handoff;
		if (!bucket) return empty;
		handoff = void 0;
		const entry = {
			value: empty,
			issues: null
		};
		bucket.set(payload.value, entry);
		open.push(entry);
		return empty;
	},
	guard(inst) {
		var _a;
		(_a = inst._zod).deferred ?? (_a.deferred = []);
		inst._zod.deferred.push(() => {
			const base = inst._zod.parse;
			const wrapped = (payload, ctx) => {
				if (ctx.direction !== "backward" && isBackEdge(ctx, payload.value)) throw new $ZodCyclicError();
				return base(payload, ctx);
			};
			inst._zod.parse = wrapped;
			if (inst._zod.run === base) inst._zod.run = wrapped;
		});
	},
	attach(inst) {
		var _a;
		let isRecursiveInst;
		let rechecked = false;
		let lastCtx;
		let lastBucket;
		(_a = inst._zod).deferred ?? (_a.deferred = []);
		inst._zod.deferred.push(() => {
			const base = inst._zod.parse;
			const wrapped = (payload, ctx) => {
				if (isRecursiveInst === void 0) {
					const walked = isRecursive(inst, /* @__PURE__ */ new Set(), false);
					if (walked === NONE) {
						inst._zod.parse = base;
						if (inst._zod.run === wrapped) inst._zod.run = base;
						return base(payload, ctx);
					}
					if (walked === PROVEN || rechecked) isRecursiveInst = true;
					else rechecked = true;
				}
				const input = payload.value;
				if (!isRef(input)) return base(payload, ctx);
				let state = ctx[STATE];
				if (!state) {
					state = {
						buckets: /* @__PURE__ */ new WeakMap(),
						backEdges: void 0
					};
					ctx[STATE] = state;
				}
				let bucket;
				if (lastCtx === ctx) bucket = lastBucket;
				else {
					bucket = bucketFor(state, inst);
					lastCtx = ctx;
					lastBucket = bucket;
				}
				const hit = bucket.get(input);
				if (hit) {
					payload.value = hit.value;
					if (hit.issues) {
						if (hit.issues.length) payload.issues.push(...cloneIssues(hit.issues));
					} else {
						payload.memo = true;
						state.backEdges ?? (state.backEdges = /* @__PURE__ */ new WeakSet());
						state.backEdges.add(hit.value);
					}
					return payload;
				}
				handoff = bucket;
				const depth = open.length;
				const result = base(payload, ctx);
				handoff = void 0;
				const entry = open.length > depth ? open.pop() : void 0;
				if (result instanceof Promise) return result.then((r) => {
					if (entry) entry.issues = r.issues.length ? cloneIssues(r.issues) : NO_ISSUES;
					return r;
				});
				if (entry) entry.issues = result.issues.length ? cloneIssues(result.issues) : NO_ISSUES;
				return result;
			};
			inst._zod.parse = wrapped;
			if (inst._zod.run === base) inst._zod.run = wrapped;
		});
	}
};
/** The memoizer that gives containers cycle support. `zod` installs it by default; `zod/mini` opts in with `config({ memoizer: memoizer() })`. */
function memoizer() {
	return memo;
}
/** Whether this value is a node a back-edge resolved to before it finished. */
function isBackEdge(ctx, value) {
	const backEdges = ctx[STATE]?.backEdges;
	return backEdges !== void 0 && isRef(value) && backEdges.has(value);
}
// node_modules/zod/v4/locales/en.js
const error = () => {
	const Sizable = {
		string: {
			unit: "characters",
			verb: "to have"
		},
		file: {
			unit: "bytes",
			verb: "to have"
		},
		array: {
			unit: "items",
			verb: "to have"
		},
		set: {
			unit: "items",
			verb: "to have"
		},
		map: {
			unit: "entries",
			verb: "to have"
		}
	};
	function getSizing(origin) {
		return Sizable[origin] ?? null;
	}
	const FormatDictionary = {
		regex: "input",
		email: "email address",
		url: "URL",
		emoji: "emoji",
		uuid: "UUID",
		uuidv4: "UUIDv4",
		uuidv6: "UUIDv6",
		nanoid: "nanoid",
		guid: "GUID",
		cuid: "cuid",
		cuid2: "cuid2",
		ulid: "ULID",
		xid: "XID",
		ksuid: "KSUID",
		datetime: "ISO datetime",
		date: "ISO date",
		time: "ISO time",
		duration: "ISO duration",
		ipv4: "IPv4 address",
		ipv6: "IPv6 address",
		mac: "MAC address",
		cidrv4: "IPv4 range",
		cidrv6: "IPv6 range",
		base64: "base64-encoded string",
		base64url: "base64url-encoded string",
		json_string: "JSON string",
		e164: "E.164 number",
		currency_code: "currency code",
		credit_card: "credit card number",
		iban: "IBAN",
		jwt: "JWT",
		template_literal: "input"
	};
	const TypeDictionary = { nan: "NaN" };
	function getTypeName(type, input) {
		if (type === "number" && typeof input === "number" && !Number.isFinite(input)) return String(input);
		return TypeDictionary[type] ?? type;
	}
	return (issue) => {
		switch (issue.code) {
			case "invalid_type": return `Invalid input: expected ${getTypeName(issue.expected)}, received ${getTypeName(parsedType(issue.input), issue.input)}`;
			case "invalid_value":
				if (issue.values.length === 1) return `Invalid input: expected ${stringifyPrimitive(issue.values[0])}`;
				return `Invalid option: expected one of ${joinValues(issue.values, "|")}`;
			case "too_big": {
				const adj = issue.exact ? "exactly " : issue.inclusive ? "<=" : "<";
				const sizing = getSizing(issue.origin);
				if (sizing) return `Too big: expected ${issue.origin ?? "value"} to have ${adj}${issue.maximum.toString()} ${sizing.unit ?? "elements"}`;
				return `Too big: expected ${issue.origin ?? "value"} to be ${adj}${issue.maximum.toString()}`;
			}
			case "too_small": {
				const adj = issue.exact ? "exactly " : issue.inclusive ? ">=" : ">";
				const sizing = getSizing(issue.origin);
				if (sizing) return `Too small: expected ${issue.origin} to have ${adj}${issue.minimum.toString()} ${sizing.unit}`;
				return `Too small: expected ${issue.origin} to be ${adj}${issue.minimum.toString()}`;
			}
			case "invalid_format": {
				const _issue = issue;
				if (_issue.format === "starts_with") return `Invalid string: must start with "${_issue.prefix}"`;
				if (_issue.format === "ends_with") return `Invalid string: must end with "${_issue.suffix}"`;
				if (_issue.format === "includes") return `Invalid string: must include "${_issue.includes}"`;
				if (_issue.format === "regex") return `Invalid string: must match pattern ${_issue.pattern}`;
				return `Invalid ${FormatDictionary[_issue.format] ?? issue.format}`;
			}
			case "not_multiple_of": return `Invalid number: must be a multiple of ${issue.divisor}`;
			case "unrecognized_keys": return `Unrecognized key${issue.keys.length > 1 ? "s" : ""}: ${joinValues(issue.keys, ", ")}`;
			case "invalid_key": return `Invalid key in ${issue.origin}`;
			case "invalid_union":
				if (issue.options && Array.isArray(issue.options) && issue.options.length > 0) return `Invalid discriminator value. Expected ${issue.options.map((o) => `'${o}'`).join(" | ")}`;
				if (issue.inclusive === false) return "Invalid input: more than one option matched";
				return "Invalid input";
			case "invalid_element": return `Invalid value in ${issue.origin}`;
			default: return `Invalid input`;
		}
	};
};
function en_default() {
	return { localeError: error() };
}
// node_modules/zod/v4/core/registries.js
var _a;
var $ZodRegistry = class {
	constructor() {
		this._map = /* @__PURE__ */ new WeakMap();
		this._idmap = /* @__PURE__ */ new Map();
	}
	add(schema, ..._meta) {
		const meta = _meta[0];
		this._map.set(schema, meta);
		if (meta && typeof meta === "object" && "id" in meta) this._idmap.set(meta.id, schema);
		return this;
	}
	clear() {
		this._map = /* @__PURE__ */ new WeakMap();
		this._idmap = /* @__PURE__ */ new Map();
		return this;
	}
	remove(schema) {
		const meta = this._map.get(schema);
		if (meta && typeof meta === "object" && "id" in meta) this._idmap.delete(meta.id);
		this._map.delete(schema);
		return this;
	}
	get(schema) {
		const p = schema._zod.parent;
		if (p) {
			const pm = { ...this.get(p) ?? {} };
			delete pm.id;
			const f = {
				...pm,
				...this._map.get(schema)
			};
			return Object.keys(f).length ? f : void 0;
		}
		return this._map.get(schema);
	}
	has(schema) {
		return this._map.has(schema);
	}
};
function registry() {
	return new $ZodRegistry();
}
(_a = globalThis).__zod_globalRegistry ?? (_a.__zod_globalRegistry = registry());
const globalRegistry = globalThis.__zod_globalRegistry;
// node_modules/zod/v4/core/api.js
function snapshotChecks(def) {
	if (def.checks) def.checks = [...def.checks];
	return def;
}
// @__NO_SIDE_EFFECTS__
function _string(Class, params) {
	return new Class(snapshotChecks({
		type: "string",
		...normalizeParams(params)
	}));
}
// @__NO_SIDE_EFFECTS__
function _email(Class, params) {
	return new Class({
		type: "string",
		format: "email",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _guid(Class, params) {
	return new Class({
		type: "string",
		format: "guid",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _uuid(Class, params) {
	return new Class({
		type: "string",
		format: "uuid",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _uuidv4(Class, params) {
	return new Class({
		type: "string",
		format: "uuid",
		check: "string_format",
		abort: false,
		version: "v4",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _uuidv6(Class, params) {
	return new Class({
		type: "string",
		format: "uuid",
		check: "string_format",
		abort: false,
		version: "v6",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _uuidv7(Class, params) {
	return new Class({
		type: "string",
		format: "uuid",
		check: "string_format",
		abort: false,
		version: "v7",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _url(Class, params) {
	return new Class({
		type: "string",
		format: "url",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _emoji(Class, params) {
	return new Class({
		type: "string",
		format: "emoji",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _nanoid(Class, params) {
	return new Class({
		type: "string",
		format: "nanoid",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
/**
* @deprecated CUID v1 is deprecated by its authors due to information leakage
* (timestamps embedded in the id). Use {@link _cuid2} instead.
* See https://github.com/paralleldrive/cuid.
*/
// @__NO_SIDE_EFFECTS__
function _cuid(Class, params) {
	return new Class({
		type: "string",
		format: "cuid",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _cuid2(Class, params) {
	return new Class({
		type: "string",
		format: "cuid2",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _ulid(Class, params) {
	return new Class({
		type: "string",
		format: "ulid",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _xid(Class, params) {
	return new Class({
		type: "string",
		format: "xid",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _ksuid(Class, params) {
	return new Class({
		type: "string",
		format: "ksuid",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _ipv4(Class, params) {
	return new Class({
		type: "string",
		format: "ipv4",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _ipv6(Class, params) {
	return new Class({
		type: "string",
		format: "ipv6",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _cidrv4(Class, params) {
	return new Class({
		type: "string",
		format: "cidrv4",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _cidrv6(Class, params) {
	return new Class({
		type: "string",
		format: "cidrv6",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _base64(Class, params) {
	return new Class({
		type: "string",
		format: "base64",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _base64url(Class, params) {
	return new Class({
		type: "string",
		format: "base64url",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _e164(Class, params) {
	return new Class({
		type: "string",
		format: "e164",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _jwt(Class, params) {
	return new Class({
		type: "string",
		format: "jwt",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _isoDateTime(Class, params) {
	return new Class({
		type: "string",
		format: "datetime",
		check: "string_format",
		offset: false,
		local: false,
		precision: null,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _isoDate(Class, params) {
	return new Class({
		type: "string",
		format: "date",
		check: "string_format",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _isoTime(Class, params) {
	return new Class({
		type: "string",
		format: "time",
		check: "string_format",
		precision: null,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _isoDuration(Class, params) {
	return new Class({
		type: "string",
		format: "duration",
		check: "string_format",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _number(Class, params) {
	return new Class(snapshotChecks({
		type: "number",
		checks: [],
		...normalizeParams(params)
	}));
}
// @__NO_SIDE_EFFECTS__
function _int(Class, params) {
	return new Class({
		type: "number",
		check: "number_format",
		abort: false,
		format: "safeint",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _boolean(Class, params) {
	return new Class({
		type: "boolean",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _null$1(Class, params) {
	return new Class({
		type: "null",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _any(Class) {
	return new Class({ type: "any" });
}
// @__NO_SIDE_EFFECTS__
function _unknown(Class) {
	return new Class({ type: "unknown" });
}
// @__NO_SIDE_EFFECTS__
function _never(Class, params) {
	return new Class({
		type: "never",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _lt(value, params) {
	return new $ZodCheckLessThan({
		check: "less_than",
		...normalizeParams(params),
		value,
		inclusive: false
	});
}
// @__NO_SIDE_EFFECTS__
function _lte(value, params) {
	return new $ZodCheckLessThan({
		check: "less_than",
		...normalizeParams(params),
		value,
		inclusive: true
	});
}
// @__NO_SIDE_EFFECTS__
function _gt(value, params) {
	return new $ZodCheckGreaterThan({
		check: "greater_than",
		...normalizeParams(params),
		value,
		inclusive: false
	});
}
// @__NO_SIDE_EFFECTS__
function _gte(value, params) {
	return new $ZodCheckGreaterThan({
		check: "greater_than",
		...normalizeParams(params),
		value,
		inclusive: true
	});
}
// @__NO_SIDE_EFFECTS__
function _multipleOf(value, params) {
	return new $ZodCheckMultipleOf({
		check: "multiple_of",
		...normalizeParams(params),
		value
	});
}
// @__NO_SIDE_EFFECTS__
function _maxLength(maximum, params) {
	return new $ZodCheckMaxLength({
		check: "max_length",
		...normalizeParams(params),
		maximum
	});
}
// @__NO_SIDE_EFFECTS__
function _minLength(minimum, params) {
	return new $ZodCheckMinLength({
		check: "min_length",
		...normalizeParams(params),
		minimum
	});
}
// @__NO_SIDE_EFFECTS__
function _length(length, params) {
	return new $ZodCheckLengthEquals({
		check: "length_equals",
		...normalizeParams(params),
		length
	});
}
// @__NO_SIDE_EFFECTS__
function _regex(pattern, params) {
	return new $ZodCheckRegex({
		check: "string_format",
		format: "regex",
		...normalizeParams(params),
		pattern
	});
}
// @__NO_SIDE_EFFECTS__
function _lowercase(params) {
	return new $ZodCheckLowerCase({
		check: "string_format",
		format: "lowercase",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _uppercase(params) {
	return new $ZodCheckUpperCase({
		check: "string_format",
		format: "uppercase",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _includes(includes, params) {
	return new $ZodCheckIncludes({
		check: "string_format",
		format: "includes",
		...normalizeParams(params),
		includes
	});
}
// @__NO_SIDE_EFFECTS__
function _startsWith(prefix, params) {
	return new $ZodCheckStartsWith({
		check: "string_format",
		format: "starts_with",
		...normalizeParams(params),
		prefix
	});
}
// @__NO_SIDE_EFFECTS__
function _endsWith(suffix, params) {
	return new $ZodCheckEndsWith({
		check: "string_format",
		format: "ends_with",
		...normalizeParams(params),
		suffix
	});
}
// @__NO_SIDE_EFFECTS__
function _overwrite(tx) {
	return new $ZodCheckOverwrite({
		check: "overwrite",
		tx
	});
}
// @__NO_SIDE_EFFECTS__
function _normalize(form) {
	return /* @__PURE__ */ _overwrite((input) => input.normalize(form));
}
// @__NO_SIDE_EFFECTS__
function _trim() {
	return /* @__PURE__ */ _overwrite((input) => input.trim());
}
// @__NO_SIDE_EFFECTS__
function _toLowerCase() {
	return /* @__PURE__ */ _overwrite((input) => input.toLowerCase());
}
// @__NO_SIDE_EFFECTS__
function _toUpperCase() {
	return /* @__PURE__ */ _overwrite((input) => input.toUpperCase());
}
// @__NO_SIDE_EFFECTS__
function _slugify() {
	return /* @__PURE__ */ _overwrite((input) => slugify(input));
}
// @__NO_SIDE_EFFECTS__
function _array(Class, element, params) {
	return new Class({
		type: "array",
		element,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _refine(Class, fn, _params) {
	return new Class({
		type: "custom",
		check: "custom",
		fn,
		...normalizeParams(_params)
	});
}
// @__NO_SIDE_EFFECTS__
function _superRefine(fn, params) {
	const ch = /* @__PURE__ */ _check((payload) => {
		payload.addIssue = (issue$2) => {
			if (typeof issue$2 === "string") payload.issues.push(issue(issue$2, payload.value, ch._zod.def));
			else {
				const _issue = issue$2;
				if (_issue.fatal) _issue.continue = false;
				_issue.code ?? (_issue.code = "custom");
				if (!("input" in _issue)) _issue.input = payload.value;
				_issue.inst ?? (_issue.inst = ch);
				_issue.continue ?? (_issue.continue = !ch._zod.def.abort);
				payload.issues.push(issue(_issue));
			}
		};
		return fn(payload.value, payload);
	}, params);
	return ch;
}
// @__NO_SIDE_EFFECTS__
function _check(fn, params) {
	const ch = new $ZodCheck({
		check: "custom",
		...normalizeParams(params)
	});
	ch._zod.check = fn;
	return ch;
}
// node_modules/zod/v4/core/to-json-schema.js
function assignProps(target, ...sources) {
	for (const source of sources) for (const key of Reflect.ownKeys(source)) if (Object.prototype.propertyIsEnumerable.call(source, key)) assignProp(target, key, source[key]);
	return target;
}
function initializeContext(params) {
	let target = params?.target ?? "draft-2020-12";
	if (target === "draft-4") target = "draft-04";
	if (target === "draft-7") target = "draft-07";
	return {
		processors: params.processors ?? {},
		metadataRegistry: params?.metadata ?? globalRegistry,
		target,
		unrepresentable: params?.unrepresentable ?? "throw",
		override: params?.override ?? (() => {}),
		io: params?.io ?? "output",
		counter: 0,
		seen: /* @__PURE__ */ new Map(),
		sharedDefsExtractedFor: void 0,
		sharedEmitDoneFor: void 0,
		cycles: params?.cycles ?? "ref",
		reused: params?.reused ?? "inline",
		intersections: [],
		deferred: [],
		external: params?.external ?? void 0
	};
}
/**
* Applies the `unrepresentable` setting at a site that has no JSON Schema equivalent. Throws
* `message` unless the setting (or the handler's return value) says otherwise. Returns `true` if a
* custom JSON Schema was written into `json`, in which case the caller must not write its own.
*/
function handleUnrepresentable(schema, ctx, json, params, message) {
	const result = typeof ctx.unrepresentable === "function" ? ctx.unrepresentable({
		zodSchema: schema,
		path: params.path,
		message
	}) : ctx.unrepresentable;
	if (result === "any") return false;
	if (result === void 0 || result === "throw") throw new Error(message);
	Object.assign(json, result);
	return true;
}
function processSchema(schema, ctx, _params = {
	path: [],
	schemaPath: []
}) {
	var _a;
	const def = schema._zod.def;
	const seen = ctx.seen.get(schema);
	if (seen) {
		seen.count++;
		if (_params.schemaPath.includes(schema)) seen.cycle = _params.path;
		return seen.schema;
	}
	const result = {
		schema: {},
		count: 1,
		cycle: void 0,
		path: _params.path
	};
	ctx.seen.set(schema, result);
	ctx.sharedDefsExtractedFor = void 0;
	ctx.sharedEmitDoneFor = void 0;
	const overrideSchema = schema._zod.toJSONSchema?.();
	if (overrideSchema) result.schema = overrideSchema;
	else {
		const params = {
			..._params,
			schemaPath: [..._params.schemaPath, schema],
			path: _params.path
		};
		if (schema._zod.processJSONSchema) schema._zod.processJSONSchema(ctx, result.schema, params);
		else {
			const _json = result.schema;
			const processor = ctx.processors[def.type];
			if (!processor) throw new Error(`[toJSONSchema]: Non-representable type encountered: ${def.type}`);
			processor(schema, ctx, _json, params);
		}
		const parent = schema._zod.parent;
		if (parent) {
			if (!result.ref) result.ref = parent;
			processSchema(parent, ctx, params);
			ctx.seen.get(parent).isParent = true;
		}
	}
	const meta = ctx.metadataRegistry.get(schema);
	if (meta) assignProps(result.schema, meta);
	if (ctx.io === "input" && isTransforming(schema)) {
		delete result.schema.examples;
		delete result.schema.default;
	}
	if (ctx.io === "input" && "_prefault" in result.schema) (_a = result.schema).default ?? (_a.default = result.schema._prefault);
	delete result.schema._prefault;
	return ctx.seen.get(schema).schema;
}
function encodeJSONPointerSegment(segment) {
	return segment.replace(/~/g, "~0").replace(/\//g, "~1");
}
function extractDefs(ctx, schema) {
	const root = ctx.seen.get(schema);
	if (!root) throw new Error("Unprocessed schema. This is a bug in Zod.");
	if (ctx.external && ctx.sharedDefsExtractedFor === ctx.external) return;
	const idToSchema = /* @__PURE__ */ new Map();
	for (const entry of ctx.seen.entries()) {
		const id = ctx.metadataRegistry.get(entry[0])?.id;
		if (id) {
			const existing = idToSchema.get(id);
			if (existing && existing !== entry[0]) throw new Error(`Duplicate schema id "${id}" detected during JSON Schema conversion. Two different schemas cannot share the same id when converted together.`);
			idToSchema.set(id, entry[0]);
		}
	}
	const makeURI = (entry) => {
		const defsSegment = ctx.target === "draft-2020-12" ? "$defs" : "definitions";
		if (ctx.external) {
			const externalId = ctx.external.registry.get(entry[0])?.id;
			const uriGenerator = ctx.external.uri ?? ((id) => id);
			if (externalId) return { ref: uriGenerator(externalId) };
			const id = entry[1].defId ?? entry[1].schema.id ?? `schema${ctx.counter++}`;
			entry[1].defId = id;
			return {
				defId: id,
				ref: `${uriGenerator("__shared")}#/${defsSegment}/${encodeJSONPointerSegment(id)}`
			};
		}
		const uriPrefix = `#`;
		const defUriPrefix = `${uriPrefix}/${defsSegment}/`;
		if (entry[1] === root && !entry[1].schema.id) return { ref: uriPrefix };
		const defId = entry[1].schema.id ?? `__schema${ctx.counter++}`;
		return {
			defId,
			ref: defUriPrefix + encodeJSONPointerSegment(defId)
		};
	};
	const extractToDef = (entry) => {
		if (entry[1].schema.$ref) return;
		const seen = entry[1];
		const { ref, defId } = makeURI(entry);
		seen.def = { ...seen.schema };
		if (defId) seen.defId = defId;
		const schema = seen.schema;
		for (const key in schema) delete schema[key];
		schema.$ref = ref;
	};
	if (ctx.cycles === "throw") for (const entry of ctx.seen.entries()) {
		const seen = entry[1];
		if (seen.cycle) throw new Error(`Cycle detected: #/${seen.cycle?.join("/")}/<root>

Set the \`cycles\` parameter to \`"ref"\` to resolve cyclical schemas with defs.`);
	}
	for (const entry of ctx.seen.entries()) {
		const seen = entry[1];
		if (schema === entry[0]) {
			extractToDef(entry);
			continue;
		}
		if (ctx.external) {
			const ext = ctx.external.registry.get(entry[0])?.id;
			if (schema !== entry[0] && ext) {
				extractToDef(entry);
				continue;
			}
		}
		if (ctx.metadataRegistry.get(entry[0])?.id) {
			extractToDef(entry);
			continue;
		}
		if (seen.cycle) {
			extractToDef(entry);
			continue;
		}
		if (seen.count > 1) {
			if (ctx.reused === "ref") extractToDef(entry);
		}
	}
	if (ctx.external) ctx.sharedDefsExtractedFor = ctx.external;
}
/** Rewrites `anyOf: [{type: "a"}, {type: "b"}]` to `type: ["a", "b"]`, which every JSON Schema draft treats as equivalent and most consumers render far better for the nullable case. Only branches that are a bare type assertion qualify — anything carrying a constraint, `$ref`, `const` or metadata is left alone. Runs after `flattenRef`, so a branch an override decorated or `$defs` extraction turned into a `$ref` is no longer bare and correctly stays in `anyOf`. `oneOf` is excluded: `integer` and `number` overlap, so "exactly one" and "at least one" are not the same there. OpenAPI 3.0 is excluded: its `type` must be a single string. */
function compactTypeUnion(schema) {
	const options = schema.anyOf;
	if (!Array.isArray(options) || options.length === 0 || schema.type !== void 0) return;
	const types = [];
	for (const option of options) {
		if (!option || typeof option !== "object") return;
		compactTypeUnion(option);
		const keys = Object.keys(option);
		if (keys.length !== 1 || keys[0] !== "type") return;
		const type = option.type;
		for (const member of Array.isArray(type) ? type : [type]) {
			if (typeof member !== "string") return;
			if (!types.includes(member)) types.push(member);
		}
	}
	delete schema.anyOf;
	schema.type = types.length === 1 ? types[0] : types;
}
/** Keywords `foldIntersection` knows how to combine. Anything else — `$ref`, `patternProperties`,
* an annotation like `description` — makes a member unfoldable, so a constraint this does not
* understand leaves the `allOf` alone instead of being silently dropped or misattributed. */
const FOLDABLE_KEYS = /* @__PURE__ */ new Set([
	"type",
	"properties",
	"required",
	"additionalProperties"
]);
const UNION_KEYS = ["oneOf", "anyOf"];
/** A member's constraint on a key it does not declare itself. A `catchall` states one; `false`, an absent `additionalProperties`, and the empty schema a loose object emits state nothing. */
function undeclaredConstraint(member) {
	const extra = member.additionalProperties;
	if (extra === void 0 || extra === false || typeof extra !== "object" || extra === null) return null;
	return Object.keys(extra).length ? extra : null;
}
/** Combines object members into the single object they describe together, or returns `null` if any of them carries a keyword outside {@link FOLDABLE_KEYS}. */
function foldObjects(members) {
	const objects = [];
	for (const member of members) {
		if (typeof member !== "object" || member.type !== "object") return null;
		for (const key in member) if (!FOLDABLE_KEYS.has(key)) return null;
		objects.push(member);
	}
	const properties = {};
	const required = /* @__PURE__ */ new Set();
	for (const object of objects) {
		for (const key in object.properties) {
			if (Object.prototype.hasOwnProperty.call(properties, key)) continue;
			const parts = [];
			for (const other of objects) {
				const part = other.properties?.[key] ?? undeclaredConstraint(other);
				if (part === null || part === void 0) continue;
				if (!parts.some((seen) => JSON.stringify(seen) === JSON.stringify(part))) parts.push(part);
			}
			assignProp(properties, key, parts.length === 1 ? parts[0] : foldObjects(parts) ?? { allOf: parts });
		}
		for (const key of object.required ?? []) required.add(key);
	}
	const folded = {
		type: "object",
		properties
	};
	if (required.size) folded.required = [...required];
	if (objects.every((object) => object.additionalProperties === false)) folded.additionalProperties = false;
	else {
		const constraints = [];
		for (const object of objects) {
			const constraint = undeclaredConstraint(object);
			if (constraint && !constraints.some((seen) => JSON.stringify(seen) === JSON.stringify(constraint))) constraints.push(constraint);
		}
		if (constraints.length === 1) folded.additionalProperties = constraints[0];
		else if (constraints.length > 1) folded.additionalProperties = { allOf: constraints };
	}
	return folded;
}
/** `additionalProperties` in an `allOf` member sees only that member's own `properties`, so two
* closed object members reject each other's keys and the schema validates nothing. Zod's parser
* pools the key sets instead — `handleIntersectionResults` reports a key as unrecognized only when
* *every* side rejects it — so the emitted schema has to pool them too, and folding the members
* into one object is the encoding that says so on every target.
*
* This runs from `finalize`, after `extractDefs`, which is what keeps it clear of the `$ref`
* machinery: a member extracted into `$defs` is already a `$ref` by now and declines to fold, so it
* keeps its reference and its own closedness rather than being inlined as a stale copy. */
function foldIntersection(json) {
	const allOf = json.allOf;
	if (!Array.isArray(allOf) || allOf.length < 2) return;
	for (const key of FOLDABLE_KEYS) if (key in json) return;
	const unions = allOf.filter((m) => UNION_KEYS.some((k) => Array.isArray(m[k])));
	let folded = null;
	if (!unions.length) folded = foldObjects(allOf);
	else {
		const union = unions[0];
		const keyword = UNION_KEYS.find((k) => Array.isArray(union[k]));
		if (Object.keys(union).length !== 1) return;
		const rest = allOf.filter((m) => m !== union);
		const branches = union[keyword].map((branch) => foldObjects([...rest, branch]));
		if (branches.some((b) => !b)) return;
		folded = { [keyword]: branches };
	}
	if (!folded) return;
	delete json.allOf;
	assignProps(json, folded);
}
function finalize(ctx, schema) {
	const root = ctx.seen.get(schema);
	if (!root) throw new Error("Unprocessed schema. This is a bug in Zod.");
	const flattenRef = (zodSchema) => {
		const seen = ctx.seen.get(zodSchema);
		if (seen.ref === null) return;
		const schema = seen.def ?? seen.schema;
		const _cached = { ...schema };
		const ref = seen.ref;
		seen.ref = null;
		if (ref) {
			flattenRef(ref);
			const refSeen = ctx.seen.get(ref);
			const refSchema = refSeen.schema;
			if (refSchema.$ref && (ctx.target === "draft-07" || ctx.target === "draft-04" || ctx.target === "openapi-3.0")) {
				schema.allOf = schema.allOf ?? [];
				schema.allOf.push(refSchema);
			} else assignProps(schema, refSchema);
			assignProps(schema, _cached);
			if (zodSchema._zod.parent === ref) for (const key in schema) {
				if (key === "$ref" || key === "allOf") continue;
				if (!(key in _cached)) delete schema[key];
			}
			if (refSchema.$ref && refSeen.def) for (const key in schema) {
				if (key === "$ref" || key === "allOf") continue;
				if (key in refSeen.def && JSON.stringify(schema[key]) === JSON.stringify(refSeen.def[key])) delete schema[key];
			}
		}
		const parent = zodSchema._zod.parent;
		if (parent && parent !== ref) {
			flattenRef(parent);
			const parentSeen = ctx.seen.get(parent);
			if (parentSeen?.schema.$ref) {
				schema.$ref = parentSeen.schema.$ref;
				if (parentSeen.def) for (const key in schema) {
					if (key === "$ref" || key === "allOf") continue;
					if (key in parentSeen.def && JSON.stringify(schema[key]) === JSON.stringify(parentSeen.def[key])) delete schema[key];
				}
			}
		}
		ctx.override({
			zodSchema,
			jsonSchema: schema,
			path: seen.path ?? []
		});
	};
	if (!ctx.external || ctx.sharedEmitDoneFor !== ctx.external) {
		for (const entry of [...ctx.seen.entries()].reverse()) flattenRef(entry[0]);
		if (ctx.target !== "openapi-3.0") for (const entry of ctx.seen.entries()) compactTypeUnion(entry[1].def ?? entry[1].schema);
		for (const rewrite of ctx.deferred) rewrite();
		if (ctx.intersections.length) {
			const carriers = /* @__PURE__ */ new Map();
			for (const seen of ctx.seen.values()) for (const json of [seen.schema, seen.def]) {
				const allOf = json?.allOf;
				if (!Array.isArray(allOf)) continue;
				const existing = carriers.get(allOf);
				if (existing) existing.push(json);
				else carriers.set(allOf, [json]);
			}
			for (const allOf of ctx.intersections) for (const json of carriers.get(allOf) ?? []) foldIntersection(json);
		}
	}
	const result = {};
	if (ctx.target === "draft-2020-12") result.$schema = "https://json-schema.org/draft/2020-12/schema";
	else if (ctx.target === "draft-07") result.$schema = "http://json-schema.org/draft-07/schema#";
	else if (ctx.target === "draft-04") result.$schema = "http://json-schema.org/draft-04/schema#";
	else ctx.target;
	if (ctx.external?.uri) {
		const id = ctx.external.registry.get(schema)?.id;
		if (!id) throw new Error("Schema is missing an `id` property");
		result.$id = ctx.external.uri(id);
	}
	assignProps(result, root.defId ? root.schema : root.def ?? root.schema);
	const rootMetaId = ctx.metadataRegistry.get(schema)?.id;
	if (rootMetaId !== void 0 && result.id === rootMetaId) delete result.id;
	const defs = ctx.external?.defs ?? {};
	if (!ctx.external || ctx.sharedEmitDoneFor !== ctx.external) for (const entry of ctx.seen.entries()) {
		const seen = entry[1];
		if (seen.def && seen.defId) {
			if (seen.def.id === seen.defId) delete seen.def.id;
			assignProp(defs, seen.defId, seen.def);
		}
	}
	if (ctx.external) ctx.sharedEmitDoneFor = ctx.external;
	if (ctx.external) {} else if (Object.keys(defs).length > 0) {
		if (ctx.target === "draft-2020-12") result.$defs = defs;
		else result.definitions = defs;
	}
	try {
		const finalized = JSON.parse(JSON.stringify(result));
		Object.defineProperty(finalized, "~standard", {
			value: {
				...schema["~standard"],
				jsonSchema: {
					input: createStandardJSONSchemaMethod(schema, "input", ctx.processors),
					output: createStandardJSONSchemaMethod(schema, "output", ctx.processors)
				}
			},
			enumerable: false,
			writable: false
		});
		return finalized;
	} catch (_err) {
		throw new Error("Error converting schema to JSON.");
	}
}
function isTransforming(_schema, _ctx) {
	const ctx = _ctx ?? { seen: /* @__PURE__ */ new Set() };
	if (ctx.seen.has(_schema)) return false;
	ctx.seen.add(_schema);
	const def = _schema._zod.def;
	if (def.type === "transform") return true;
	if (def.type === "array") return isTransforming(def.element, ctx);
	if (def.type === "set") return isTransforming(def.valueType, ctx);
	if (def.type === "lazy") return isTransforming(def.getter(), ctx);
	if (def.type === "promise" || def.type === "optional" || def.type === "nonoptional" || def.type === "nullable" || def.type === "readonly" || def.type === "default" || def.type === "prefault" || def.type === "catch") return isTransforming(def.innerType, ctx);
	if (def.type === "intersection") return isTransforming(def.left, ctx) || isTransforming(def.right, ctx);
	if (def.type === "record" || def.type === "map") return isTransforming(def.keyType, ctx) || isTransforming(def.valueType, ctx);
	if (def.type === "pipe") {
		if (_schema._zod.traits.has("$ZodCodec")) return true;
		return isTransforming(def.in, ctx) || isTransforming(def.out, ctx);
	}
	if (def.type === "object") {
		for (const key in def.shape) if (isTransforming(def.shape[key], ctx)) return true;
		return false;
	}
	if (def.type === "union") {
		for (const option of def.options) if (isTransforming(option, ctx)) return true;
		return false;
	}
	if (def.type === "tuple") {
		for (const item of def.items) if (isTransforming(item, ctx)) return true;
		if (def.rest && isTransforming(def.rest, ctx)) return true;
		return false;
	}
	return false;
}
/**
* Creates a toJSONSchema method for a schema instance.
* This encapsulates the logic of initializing context, processing, extracting defs, and finalizing.
*/
const createToJSONSchemaMethod = (schema, processors = {}) => (params) => {
	const ctx = initializeContext({
		...params,
		processors
	});
	processSchema(schema, ctx);
	extractDefs(ctx, schema);
	return finalize(ctx, schema);
};
const createStandardJSONSchemaMethod = (schema, io, processors = {}) => (params) => {
	const { libraryOptions, target } = params ?? {};
	const ctx = initializeContext({
		...libraryOptions ?? {},
		target,
		io,
		processors
	});
	processSchema(schema, ctx);
	extractDefs(ctx, schema);
	return finalize(ctx, schema);
};
// node_modules/zod/v4/core/json-schema-processors.js
const narrowMin = (agg, key, value) => {
	if (agg[key] === void 0 || value > agg[key]) agg[key] = value;
};
const narrowMax = (agg, key, value) => {
	if (agg[key] === void 0 || value < agg[key]) agg[key] = value;
};
const narrowBoth = (agg, value) => {
	narrowMin(agg, "minimum", value);
	narrowMax(agg, "maximum", value);
};
const addDivisor = (agg, value) => {
	agg.multipleOf ?? (agg.multipleOf = []);
	if (!agg.multipleOf.includes(value)) agg.multipleOf.push(value);
};
const addPattern = (agg, pattern) => {
	agg.patterns ?? (agg.patterns = /* @__PURE__ */ new Set());
	agg.patterns.add(pattern);
};
const intersectMime = (agg, mime) => {
	agg.mime = agg.mime ? agg.mime.filter((m) => mime.includes(m)) : [...mime];
};
const setFormat = (agg, format) => {
	agg.format = format;
	if (format.includes("int")) agg.isInt = true;
};
const minContributor = (agg, def) => narrowMin(agg, "minimum", def.minimum);
const maxContributor = (agg, def) => narrowMax(agg, "maximum", def.maximum);
const formatContributor = (ranges) => (agg, def) => {
	setFormat(agg, def.format);
	const [minimum, maximum] = ranges[def.format];
	narrowMin(agg, "minimum", minimum);
	narrowMax(agg, "maximum", maximum);
};
const contributors = {
	greater_than: (agg, def) => narrowMin(agg, def.inclusive ? "minimum" : "exclusiveMinimum", def.value),
	less_than: (agg, def) => narrowMax(agg, def.inclusive ? "maximum" : "exclusiveMaximum", def.value),
	multiple_of: (agg, def) => addDivisor(agg, def.value),
	number_format: formatContributor(NUMBER_FORMAT_RANGES),
	bigint_format: formatContributor(BIGINT_FORMAT_RANGES),
	min_length: minContributor,
	max_length: maxContributor,
	length_equals: (agg, def) => narrowBoth(agg, def.length),
	min_size: minContributor,
	max_size: maxContributor,
	size_equals: (agg, def) => narrowBoth(agg, def.size),
	string_format: (agg, def) => {
		setFormat(agg, def.format);
		if (def.pattern) addPattern(agg, def.pattern);
		if (def.format === "base64" || def.format === "base64url") agg.contentEncoding = def.format;
		if (def.local || def.precision === -1) agg.laxFormat = true;
	},
	mime_type: (agg, def) => intersectMime(agg, def.mime)
};
function aggregateChecks(schema) {
	const agg = {};
	const def = schema._zod.def;
	const list = schema._zod.traits.has("$ZodCheck") ? [schema, ...def.checks ?? []] : def.checks ?? [];
	for (const ch of list) contributors[ch._zod.def.check]?.(agg, ch._zod.def);
	const bag = schema._zod.bag;
	if (bag.minimum !== void 0) narrowMin(agg, "minimum", bag.minimum);
	if (bag.exclusiveMinimum !== void 0) narrowMin(agg, "exclusiveMinimum", bag.exclusiveMinimum);
	if (bag.maximum !== void 0) narrowMax(agg, "maximum", bag.maximum);
	if (bag.exclusiveMaximum !== void 0) narrowMax(agg, "exclusiveMaximum", bag.exclusiveMaximum);
	if (bag.multipleOf !== void 0) addDivisor(agg, bag.multipleOf);
	if (bag.format !== void 0) {
		agg.format ?? (agg.format = bag.format);
		if (bag.format.includes("int")) agg.isInt = true;
	}
	if (bag.mime) intersectMime(agg, bag.mime);
	for (const pattern of bag.patterns ?? []) addPattern(agg, pattern);
	return agg;
}
const formatMap = {
	guid: "uuid",
	url: "uri",
	datetime: "date-time",
	json_string: "json-string",
	regex: ""
};
const exactPatterns = /* @__PURE__ */ new Map([[base64Charset, base64], [base64urlCharset, base64url]]);
const exactPattern = (p) => exactPatterns.get(p) ?? p;
const stringProcessor = (schema, ctx, _json, _params) => {
	const json = _json;
	json.type = "string";
	const { minimum, maximum, format, patterns, contentEncoding, laxFormat } = aggregateChecks(schema);
	if (typeof minimum === "number") json.minLength = minimum;
	if (typeof maximum === "number") json.maxLength = maximum;
	if (format) {
		json.format = formatMap[format] ?? format;
		if (json.format === "") delete json.format;
		if (format === "time" || laxFormat) delete json.format;
	}
	if (contentEncoding) json.contentEncoding = contentEncoding;
	if (patterns && patterns.size > 0) {
		const patternList = [...patterns].map(exactPattern);
		if (patternList.length === 1) json.pattern = patternList[0].source;
		else if (patternList.length > 1) json.allOf = [...patternList.map((regex) => ({
			...ctx.target === "draft-07" || ctx.target === "draft-04" || ctx.target === "openapi-3.0" ? { type: "string" } : {},
			pattern: regex.source
		}))];
	}
};
const numberProcessor = (schema, ctx, _json, params) => {
	const json = _json;
	const { minimum, maximum, multipleOf, exclusiveMaximum, exclusiveMinimum, isInt } = aggregateChecks(schema);
	json.type = isInt ? "integer" : "number";
	const exMin = typeof exclusiveMinimum === "number" && exclusiveMinimum >= (minimum ?? Number.NEGATIVE_INFINITY);
	const exMax = typeof exclusiveMaximum === "number" && exclusiveMaximum <= (maximum ?? Number.POSITIVE_INFINITY);
	const legacy = ctx.target === "draft-04" || ctx.target === "openapi-3.0";
	if (exMin) {
		if (legacy) {
			json.minimum = exclusiveMinimum;
			json.exclusiveMinimum = true;
		} else json.exclusiveMinimum = exclusiveMinimum;
	} else if (typeof minimum === "number") json.minimum = minimum;
	if (exMax) {
		if (legacy) {
			json.maximum = exclusiveMaximum;
			json.exclusiveMaximum = true;
		} else json.exclusiveMaximum = exclusiveMaximum;
	} else if (typeof maximum === "number") json.maximum = maximum;
	if (multipleOf) {
		const divisors = /* @__PURE__ */ new Set();
		for (const divisor of multipleOf) if (Number.isFinite(divisor) && divisor !== 0) divisors.add(Math.abs(divisor));
		else handleUnrepresentable(schema, ctx, json, params, `A multipleOf divisor of ${divisor} cannot be represented in JSON Schema`);
		const [first, ...rest] = divisors;
		if (first !== void 0) json.multipleOf = first;
		if (rest.length) json.allOf = [...json.allOf ?? [], ...rest.map((m) => ({ multipleOf: m }))];
	}
};
const booleanProcessor = (_schema, _ctx, json, _params) => {
	json.type = "boolean";
};
const bigintProcessor = (schema, ctx, json, params) => {
	handleUnrepresentable(schema, ctx, json, params, "BigInt cannot be represented in JSON Schema");
};
const symbolProcessor = (schema, ctx, json, params) => {
	handleUnrepresentable(schema, ctx, json, params, "Symbols cannot be represented in JSON Schema");
};
const nullProcessor = (_schema, ctx, json, _params) => {
	if (ctx.target === "openapi-3.0") {
		json.type = "string";
		json.nullable = true;
		json.enum = [null];
	} else json.type = "null";
};
const undefinedProcessor = (schema, ctx, json, params) => {
	handleUnrepresentable(schema, ctx, json, params, "Undefined cannot be represented in JSON Schema");
};
const voidProcessor = (schema, ctx, json, params) => {
	handleUnrepresentable(schema, ctx, json, params, "Void cannot be represented in JSON Schema");
};
const neverProcessor = (_schema, _ctx, json, _params) => {
	json.not = {};
};
const anyProcessor = (_schema, _ctx, _json, _params) => {};
const unknownProcessor = (_schema, _ctx, _json, _params) => {};
const dateProcessor = (schema, ctx, json, params) => {
	handleUnrepresentable(schema, ctx, json, params, "Date cannot be represented in JSON Schema");
};
const enumProcessor = (schema, _ctx, json, _params) => {
	const values = getEnumValues(schema._zod.def.entries);
	if (values.length === 0) {
		json.not = {};
		return;
	}
	if (values.every((v) => typeof v === "number")) json.type = "number";
	if (values.every((v) => typeof v === "string")) json.type = "string";
	json.enum = values;
};
const literalProcessor = (schema, ctx, json, params) => {
	const def = schema._zod.def;
	if (def.values.length === 0) {
		json.not = {};
		return;
	}
	const vals = [];
	for (const val of def.values) if (val === void 0) {
		if (handleUnrepresentable(schema, ctx, json, params, "Literal `undefined` cannot be represented in JSON Schema")) return;
	} else if (typeof val === "bigint") {
		if (handleUnrepresentable(schema, ctx, json, params, "BigInt literals cannot be represented in JSON Schema")) return;
		vals.push(Number(val));
	} else vals.push(val);
	if (vals.length === 0) {} else if (vals.length === 1) {
		const val = vals[0];
		json.type = val === null ? "null" : typeof val;
		if (ctx.target === "draft-04" || ctx.target === "openapi-3.0") json.enum = [val];
		else json.const = val;
	} else {
		if (vals.every((v) => typeof v === "number")) json.type = "number";
		if (vals.every((v) => typeof v === "string")) json.type = "string";
		if (vals.every((v) => typeof v === "boolean")) json.type = "boolean";
		if (vals.every((v) => v === null)) json.type = "null";
		json.enum = vals;
	}
};
const nanProcessor = (schema, ctx, json, params) => {
	handleUnrepresentable(schema, ctx, json, params, "NaN cannot be represented in JSON Schema");
};
const templateLiteralProcessor = (schema, _ctx, json, _params) => {
	const _json = json;
	const pattern = schema._zod.pattern;
	if (!pattern) throw new Error("Pattern not found in template literal");
	_json.type = "string";
	_json.pattern = pattern.source;
};
const fileProcessor = (schema, _ctx, json, _params) => {
	const _json = json;
	_json.type = "string";
	_json.format = "binary";
	_json.contentEncoding = "binary";
	const { minimum, maximum, mime } = aggregateChecks(schema);
	if (minimum !== void 0) _json.minLength = minimum;
	if (maximum !== void 0) _json.maxLength = maximum;
	if (!mime) return;
	if (mime.length === 0) _json.not = {};
	else if (mime.length === 1) _json.contentMediaType = mime[0];
	else _json.anyOf = mime.map((m) => ({ contentMediaType: m }));
};
const successProcessor = (_schema, _ctx, json, _params) => {
	json.type = "boolean";
};
const customProcessor = (schema, ctx, json, params) => {
	handleUnrepresentable(schema, ctx, json, params, "Custom types cannot be represented in JSON Schema");
};
const functionProcessor = (schema, ctx, json, params) => {
	handleUnrepresentable(schema, ctx, json, params, "Function types cannot be represented in JSON Schema");
};
const transformProcessor = (schema, ctx, json, params) => {
	handleUnrepresentable(schema, ctx, json, params, "Transforms cannot be represented in JSON Schema");
};
const mapProcessor = (schema, ctx, json, params) => {
	handleUnrepresentable(schema, ctx, json, params, "Map cannot be represented in JSON Schema");
};
const setProcessor = (schema, ctx, json, params) => {
	handleUnrepresentable(schema, ctx, json, params, "Set cannot be represented in JSON Schema");
};
const arrayProcessor = (schema, ctx, _json, params) => {
	const json = _json;
	const def = schema._zod.def;
	const { minimum, maximum } = aggregateChecks(schema);
	if (typeof minimum === "number") json.minItems = minimum;
	if (typeof maximum === "number") json.maxItems = maximum;
	json.type = "array";
	json.items = processSchema(def.element, ctx, {
		...params,
		path: [...params.path, "items"]
	});
};
function inputOptin(schema) {
	const def = schema._zod.def;
	if (def.type === "pipe" && def.in._zod.traits.has("$ZodTransform")) return inputOptin(def.out);
	if (def.type === "catch") return inputOptin(def.innerType);
	return schema._zod.optin;
}
const objectProcessor = (schema, ctx, _json, params) => {
	const json = _json;
	const def = schema._zod.def;
	const shape = def.shape;
	if (Object.getOwnPropertySymbols(shape).length && handleUnrepresentable(schema, ctx, json, params, "Symbol keys cannot be represented in JSON Schema")) return;
	json.type = "object";
	json.properties = {};
	for (const key in shape) assignProp(json.properties, key, processSchema(shape[key], ctx, {
		...params,
		path: [
			...params.path,
			"properties",
			key
		]
	}));
	const requiredKeys = [];
	for (const key of Object.keys(shape)) {
		const field = def.shape[key];
		if (ctx.io === "input" ? inputOptin(field) === void 0 : field._zod.optout === void 0) requiredKeys.push(key);
	}
	if (requiredKeys.length > 0) json.required = requiredKeys;
	if (def.catchall?._zod.def.type === "never") json.additionalProperties = false;
	else if (!def.catchall) {
		if (ctx.io === "output") json.additionalProperties = false;
	} else if (def.catchall) json.additionalProperties = processSchema(def.catchall, ctx, {
		...params,
		path: [...params.path, "additionalProperties"]
	});
};
const unionProcessor = (schema, ctx, json, params) => {
	const def = schema._zod.def;
	const isExclusive = def.inclusive === false;
	const options = def.options.map((x, i) => processSchema(x, ctx, {
		...params,
		path: [
			...params.path,
			isExclusive ? "oneOf" : "anyOf",
			i
		]
	}));
	if (isExclusive) json.oneOf = options;
	else json.anyOf = options;
};
const intersectionProcessor = (schema, ctx, json, params) => {
	const def = schema._zod.def;
	const a = processSchema(def.left, ctx, {
		...params,
		path: [
			...params.path,
			"allOf",
			0
		]
	});
	const b = processSchema(def.right, ctx, {
		...params,
		path: [
			...params.path,
			"allOf",
			1
		]
	});
	const isSimpleIntersection = (val) => "allOf" in val && Object.keys(val).length === 1;
	const allOf = [...isSimpleIntersection(a) ? a.allOf : [a], ...isSimpleIntersection(b) ? b.allOf : [b]];
	json.allOf = allOf;
	ctx.intersections.push(allOf);
};
const tupleProcessor = (schema, ctx, _json, params) => {
	const json = _json;
	const def = schema._zod.def;
	json.type = "array";
	const prefixPath = ctx.target === "draft-2020-12" ? "prefixItems" : "items";
	const restPath = ctx.target === "draft-2020-12" ? "items" : ctx.target === "openapi-3.0" ? "items" : "additionalItems";
	const prefixItems = def.items.map((x, i) => processSchema(x, ctx, {
		...params,
		path: [
			...params.path,
			prefixPath,
			i
		]
	}));
	const rest = def.rest ? processSchema(def.rest, ctx, {
		...params,
		path: [
			...params.path,
			restPath,
			...ctx.target === "openapi-3.0" ? [def.items.length] : []
		]
	}) : null;
	let minItems = def.items.length;
	while (minItems > 0) {
		const item = def.items[minItems - 1];
		if (!(ctx.io === "input" ? inputOptin(item) !== void 0 : item._zod.optout === "optional")) break;
		minItems--;
	}
	const maxItems = def.items.length;
	const isClosed = !def.rest;
	if (ctx.target === "draft-2020-12") {
		json.prefixItems = prefixItems;
		if (isClosed) json.items = false;
		else if (rest) json.items = rest;
		if (minItems > 0) json.minItems = minItems;
		if (isClosed) json.maxItems = maxItems;
	} else if (ctx.target === "openapi-3.0") {
		json.items = { anyOf: prefixItems };
		if (rest) json.items.anyOf.push(rest);
		if (minItems > 0) json.minItems = minItems;
		if (isClosed) json.maxItems = maxItems;
	} else {
		json.items = prefixItems;
		if (isClosed) json.additionalItems = false;
		else if (rest) json.additionalItems = rest;
		if (minItems > 0) json.minItems = minItems;
		if (isClosed) json.maxItems = maxItems;
	}
	const { minimum, maximum } = aggregateChecks(schema);
	if (typeof minimum === "number") json.minItems = minimum;
	if (typeof maximum === "number") json.maxItems = maximum;
};
/** JSON object keys are always strings, so a numeric record key schema is re-expressed over the
* numeric-string form the record parser matches. Deferred to `finalize`, after the flatten: a key
* behind a wrapper only carries its own `type` before then, and a union key only has its branches.
*
* A numeric bound cannot apply to a property name, so `minimum` and its siblings are dropped rather
* than carried over: keeping them beside `type: "string"` reproduces the match-nothing schema this
* exists to fix. A key that carries one therefore emits wider than the record parses — `z.record(z.number().min(5), V)`
* accepts `"3"` — which is the deliberate trade, since throwing on it would reject an ordinary schema
* outright. */
function stringifyKeyNames(bySchema, json, visited) {
	if (json.$ref) {
		if (visited.has(json)) return json;
		visited.add(json);
		const def = bySchema.get(json)?.def;
		if (!def) return json;
		const inlined = stringifyKeyNames(bySchema, def, visited);
		return inlined === def ? json : inlined;
	}
	for (const keyword of ["anyOf", "oneOf"]) {
		const branches = json[keyword];
		if (!Array.isArray(branches)) continue;
		const mapped = branches.map((branch) => stringifyKeyNames(bySchema, branch, visited));
		if (mapped.some((branch, i) => branch !== branches[i])) json = {
			...json,
			[keyword]: mapped
		};
	}
	const types = Array.isArray(json.type) ? json.type : [json.type];
	const numericType = !types.includes("string") && types.some((t) => t === "number" || t === "integer");
	const values = json.enum ?? (json.const !== void 0 ? [json.const] : void 0);
	if (!numericType && !values?.some((v) => typeof v === "number")) return json;
	const { minimum, maximum, exclusiveMinimum, exclusiveMaximum, multipleOf, format, id, ...rest } = json;
	if (rest.enum) rest.enum = rest.enum.map((v) => typeof v === "number" ? String(v) : v);
	else if (typeof rest.const === "number") rest.const = String(rest.const);
	if (!numericType) return rest;
	rest.type = "string";
	if (!values) rest.pattern = (types.includes("number") ? number$1 : integer).source;
	return rest;
}
/** Every record of one conversion, so the carriers are found in a single pass rather than once per record. */
const pendingRecords = /* @__PURE__ */ new WeakMap();
function rewriteKeyNames(ctx) {
	const bySchema = /* @__PURE__ */ new Map();
	for (const entry of ctx.seen.values()) if (entry.def && !bySchema.has(entry.schema)) bySchema.set(entry.schema, entry);
	const rewrites = /* @__PURE__ */ new Map();
	for (const record of pendingRecords.get(ctx) ?? []) {
		const seen = ctx.seen.get(record);
		const names = (seen?.def ?? seen?.schema)?.propertyNames;
		if (!names || names === true || rewrites.has(names)) continue;
		const rewritten = stringifyKeyNames(bySchema, names, /* @__PURE__ */ new Set());
		if (rewritten !== names) rewrites.set(names, rewritten);
	}
	if (!rewrites.size) return;
	for (const entry of ctx.seen.values()) for (const carrier of [entry.schema, entry.def]) {
		const rewritten = carrier && rewrites.get(carrier.propertyNames);
		if (rewritten) carrier.propertyNames = rewritten;
	}
}
const recordProcessor = (schema, ctx, _json, params) => {
	const json = _json;
	const def = schema._zod.def;
	json.type = "object";
	const keyType = def.keyType;
	const patterns = aggregateChecks(keyType).patterns;
	if (def.mode === "loose" && patterns && patterns.size > 0) {
		const valueSchema = processSchema(def.valueType, ctx, {
			...params,
			path: [
				...params.path,
				"patternProperties",
				"*"
			]
		});
		json.patternProperties = {};
		for (const pattern of patterns) assignProp(json.patternProperties, exactPattern(pattern).source, valueSchema);
	} else {
		if (ctx.target === "draft-07" || ctx.target === "draft-2020-12") {
			json.propertyNames = processSchema(def.keyType, ctx, {
				...params,
				path: [...params.path, "propertyNames"]
			});
			let pending = pendingRecords.get(ctx);
			if (!pending) {
				pending = [];
				pendingRecords.set(ctx, pending);
				ctx.deferred.push(() => rewriteKeyNames(ctx));
			}
			pending.push(schema);
		}
		json.additionalProperties = processSchema(def.valueType, ctx, {
			...params,
			path: [...params.path, "additionalProperties"]
		});
	}
	const keyValues = keyType._zod.values;
	const omittableOnInput = ctx.io === "input" && inputOptin(def.valueType) !== void 0;
	if (keyValues && !def.partial && !omittableOnInput) {
		const validKeyValues = [...keyValues].filter((v) => typeof v === "string" || typeof v === "number");
		if (validKeyValues.length > 0) json.required = validKeyValues.map(String);
	}
};
const nullableProcessor = (schema, ctx, json, params) => {
	const def = schema._zod.def;
	const inner = processSchema(def.innerType, ctx, params);
	const seen = ctx.seen.get(schema);
	if (ctx.target === "openapi-3.0") {
		seen.ref = def.innerType;
		json.nullable = true;
	} else json.anyOf = [inner, { type: "null" }];
};
const nonoptionalProcessor = (schema, ctx, _json, params) => {
	const def = schema._zod.def;
	processSchema(def.innerType, ctx, params);
	const seen = ctx.seen.get(schema);
	seen.ref = def.innerType;
};
/** Round-trips a default value through JSON so the emitted schema is guaranteed to be valid JSON.
* A BigInt has no reliable encoding, so it goes through `unrepresentable` like any other
* unrepresentable value. Returns a sentinel when the caller must not write a default of its own. */
const UNREPRESENTABLE_DEFAULT = Symbol();
function serializeDefaultValue(value, schema, ctx, json, params) {
	let unrepresentable = false;
	const serialized = JSON.stringify(value, (_, val) => {
		if (typeof val !== "bigint") return val;
		unrepresentable = true;
		return null;
	});
	if (!unrepresentable) return JSON.parse(serialized);
	handleUnrepresentable(schema, ctx, json, params, "BigInt defaults cannot be represented in JSON Schema");
	return UNREPRESENTABLE_DEFAULT;
}
const defaultProcessor = (schema, ctx, json, params) => {
	const def = schema._zod.def;
	processSchema(def.innerType, ctx, params);
	const seen = ctx.seen.get(schema);
	seen.ref = def.innerType;
	const value = serializeDefaultValue(def.defaultValue, schema, ctx, json, params);
	if (value !== UNREPRESENTABLE_DEFAULT) json.default = value;
};
const prefaultProcessor = (schema, ctx, json, params) => {
	const def = schema._zod.def;
	processSchema(def.innerType, ctx, params);
	const seen = ctx.seen.get(schema);
	seen.ref = def.innerType;
	if (ctx.io !== "input") return;
	const value = serializeDefaultValue(def.defaultValue, schema, ctx, json, params);
	if (value !== UNREPRESENTABLE_DEFAULT) json._prefault = value;
};
const catchProcessor = (schema, ctx, json, params) => {
	const def = schema._zod.def;
	processSchema(def.innerType, ctx, params);
	const seen = ctx.seen.get(schema);
	seen.ref = def.innerType;
	let catchValue;
	try {
		catchValue = def.catchValue(void 0);
	} catch {
		handleUnrepresentable(schema, ctx, json, params, "Dynamic catch values are not supported in JSON Schema");
		return;
	}
	json.default = catchValue;
};
const pipeProcessor = (schema, ctx, _json, params) => {
	const def = schema._zod.def;
	const inIsTransform = def.in._zod.traits.has("$ZodTransform");
	const innerType = ctx.io === "input" ? inIsTransform ? def.out : def.in : def.out;
	processSchema(innerType, ctx, params);
	const seen = ctx.seen.get(schema);
	seen.ref = innerType;
};
const readonlyProcessor = (schema, ctx, json, params) => {
	const def = schema._zod.def;
	processSchema(def.innerType, ctx, params);
	const seen = ctx.seen.get(schema);
	seen.ref = def.innerType;
	json.readOnly = true;
};
const promiseProcessor = (schema, ctx, _json, params) => {
	const def = schema._zod.def;
	processSchema(def.innerType, ctx, params);
	const seen = ctx.seen.get(schema);
	seen.ref = def.innerType;
};
const optionalProcessor = (schema, ctx, _json, params) => {
	const def = schema._zod.def;
	processSchema(def.innerType, ctx, params);
	const seen = ctx.seen.get(schema);
	seen.ref = def.innerType;
};
const lazyProcessor = (schema, ctx, _json, params) => {
	const innerType = schema._zod.innerType;
	processSchema(innerType, ctx, params);
	const seen = ctx.seen.get(schema);
	seen.ref = innerType;
};
const allProcessors = {
	string: stringProcessor,
	number: numberProcessor,
	boolean: booleanProcessor,
	bigint: bigintProcessor,
	symbol: symbolProcessor,
	null: nullProcessor,
	undefined: undefinedProcessor,
	void: voidProcessor,
	never: neverProcessor,
	any: anyProcessor,
	unknown: unknownProcessor,
	date: dateProcessor,
	enum: enumProcessor,
	literal: literalProcessor,
	nan: nanProcessor,
	template_literal: templateLiteralProcessor,
	file: fileProcessor,
	success: successProcessor,
	custom: customProcessor,
	function: functionProcessor,
	transform: transformProcessor,
	map: mapProcessor,
	set: setProcessor,
	array: arrayProcessor,
	object: objectProcessor,
	union: unionProcessor,
	intersection: intersectionProcessor,
	tuple: tupleProcessor,
	record: recordProcessor,
	nullable: nullableProcessor,
	nonoptional: nonoptionalProcessor,
	default: defaultProcessor,
	prefault: prefaultProcessor,
	catch: catchProcessor,
	pipe: pipeProcessor,
	readonly: readonlyProcessor,
	promise: promiseProcessor,
	optional: optionalProcessor,
	lazy: lazyProcessor
};
function toJSONSchema(input, params) {
	if ("_idmap" in input) {
		const registry = input;
		const ctx = initializeContext({
			...params,
			processors: allProcessors
		});
		const defs = {};
		for (const entry of registry._idmap.entries()) {
			const [_, schema] = entry;
			processSchema(schema, ctx);
		}
		const schemas = {};
		ctx.external = {
			registry,
			uri: params?.uri,
			defs
		};
		for (const entry of registry._idmap.entries()) {
			const [key, schema] = entry;
			extractDefs(ctx, schema);
			assignProp(schemas, key, finalize(ctx, schema));
		}
		if (Object.keys(defs).length > 0) schemas.__shared = { [ctx.target === "draft-2020-12" ? "$defs" : "definitions"]: defs };
		return { schemas };
	}
	const ctx = initializeContext({
		...params,
		processors: allProcessors
	});
	processSchema(input, ctx);
	extractDefs(ctx, input);
	return finalize(ctx, input);
}
// node_modules/zod/v4/classic/errors.js
const _installedErrorProtos = /* @__PURE__ */ new WeakSet([Object.prototype, Error.prototype]);
function _lazyMethod(proto, key, make) {
	Object.defineProperty(proto, key, {
		configurable: true,
		enumerable: false,
		get() {
			const value = make(this);
			Object.defineProperty(this, key, {
				value,
				configurable: true,
				writable: true
			});
			return value;
		},
		set(value) {
			Object.defineProperty(this, key, {
				value,
				configurable: true,
				writable: true
			});
		}
	});
}
const initializer = (inst, issues) => {
	$ZodError.init(inst, issues);
	inst.name = "ZodError";
	const proto = Object.getPrototypeOf(inst);
	if (_installedErrorProtos.has(proto)) return;
	_installedErrorProtos.add(proto);
	_lazyMethod(proto, "format", (self) => (mapper) => formatError(self, mapper));
	_lazyMethod(proto, "flatten", (self) => (mapper) => flattenError(self, mapper));
	_lazyMethod(proto, "addIssue", (self) => (issue) => {
		self.issues.push(issue);
		self.message = JSON.stringify(self.issues, jsonStringifyReplacer, 2);
	});
	_lazyMethod(proto, "addIssues", (self) => (issues) => {
		self.issues.push(...issues);
		self.message = JSON.stringify(self.issues, jsonStringifyReplacer, 2);
	});
	Object.defineProperty(proto, "isEmpty", {
		configurable: true,
		enumerable: false,
		get() {
			return this.issues.length === 0;
		}
	});
};
const ZodRealError = /*@__PURE__*/ $constructor("ZodError", initializer, void 0, { Parent: Error });
// node_modules/zod/v4/classic/parse.js
const parse = /* @__PURE__ */ _parse(ZodRealError);
const parseAsync = /* @__PURE__ */ _parseAsync(ZodRealError);
const safeParse = /* @__PURE__ */ _safeParse(ZodRealError);
const safeParseAsync = /* @__PURE__ */ _safeParseAsync(ZodRealError);
const encode = /* @__PURE__ */ _encode(ZodRealError);
const decode = /* @__PURE__ */ _decode(ZodRealError);
const encodeAsync = /* @__PURE__ */ _encodeAsync(ZodRealError);
const decodeAsync = /* @__PURE__ */ _decodeAsync(ZodRealError);
const safeEncode = /* @__PURE__ */ _safeEncode(ZodRealError);
const safeDecode = /* @__PURE__ */ _safeDecode(ZodRealError);
const safeEncodeAsync = /* @__PURE__ */ _safeEncodeAsync(ZodRealError);
const safeDecodeAsync = /* @__PURE__ */ _safeDecodeAsync(ZodRealError);
// node_modules/zod/v4/classic/schemas.js
function _ensureDefaultLocale() {
	if (!globalConfig.localeError) config(en_default());
}
function _ensureDefaultMemoizer() {
	if (!globalConfig.memoizer) config({ memoizer: memoizer() });
}
const ZodType = /*@__PURE__*/ $constructor("ZodType", (inst, def) => {
	_ensureDefaultLocale();
	$ZodType.init(inst, def);
	inst.def = def;
	inst.type = def.type;
	return inst;
}, {
	check(...chks) {
		const def = this.def;
		return this.clone(mergeDefs(def, { checks: [...def.checks ?? [], ...chks.map((ch) => typeof ch === "function" ? { _zod: {
			check: ch,
			def: { check: "custom" },
			onattach: []
		} } : ch)] }), { parent: true });
	},
	with(...chks) {
		return this.check(...chks);
	},
	clone(def, params) {
		return clone(this, def, params);
	},
	brand() {
		return this;
	},
	register(reg, meta) {
		reg.add(this, meta);
		return this;
	},
	refine(check, params) {
		return this.check(refine(check, params));
	},
	superRefine(refinement, params) {
		return this.check(superRefine(refinement, params));
	},
	overwrite(fn) {
		return this.check(/* @__PURE__ */ _overwrite(fn));
	},
	optional() {
		return optional(this);
	},
	exactOptional() {
		return exactOptional(this);
	},
	nullable() {
		return nullable(this);
	},
	nullish() {
		return optional(nullable(this));
	},
	nonoptional(params) {
		return nonoptional(this, params);
	},
	array() {
		return array(this);
	},
	or(arg) {
		return union([this, arg]);
	},
	and(arg) {
		return intersection(this, arg);
	},
	transform(tx) {
		return pipe(this, transform(tx));
	},
	default(d) {
		return _default(this, d);
	},
	prefault(d) {
		return prefault(this, d);
	},
	catch(params) {
		return _catch(this, params);
	},
	pipe(target) {
		return pipe(this, target);
	},
	readonly() {
		return readonly(this);
	},
	describe(description) {
		const cl = this.clone();
		globalRegistry.add(cl, { description });
		return cl;
	},
	meta(...args) {
		if (args.length === 0) return globalRegistry.get(this);
		const cl = this.clone();
		globalRegistry.add(cl, args[0]);
		return cl;
	},
	isOptional() {
		return this.safeParse(void 0).success;
	},
	isNullable() {
		return this.safeParse(null).success;
	},
	apply(fn, ...args) {
		return args.length === 0 ? fn(this) : fn(this, ...args);
	},
	get "~standard"() {
		return hide(this, "~standard", {
			...standardProps(this),
			jsonSchema: {
				input: createStandardJSONSchemaMethod(this, "input"),
				output: createStandardJSONSchemaMethod(this, "output")
			}
		});
	},
	set "~standard"(value) {
		own(this, "~standard", value);
	},
	parse: function _parse(data, params) {
		return parse(this, data, params, { callee: _parse });
	},
	parseAsync: async function _parseAsync(data, params) {
		return await parseAsync(this, data, params, { callee: _parseAsync });
	},
	safeParse(data, params) {
		return safeParse(this, data, params);
	},
	async safeParseAsync(data, params) {
		return safeParseAsync(this, data, params);
	},
	get spa() {
		return this?.safeParseAsync;
	},
	set spa(value) {
		own(this, "spa", value);
	},
	validate(data, params) {
		return validate(this, data, params);
	},
	validateAsync(data, params) {
		return validateAsync$1(this, data, params);
	},
	encode: function _encode(data, params) {
		return encode(this, data, params, { callee: _encode });
	},
	decode: function _decode(data, params) {
		return decode(this, data, params, { callee: _decode });
	},
	encodeAsync: async function _encodeAsync(data, params) {
		return await encodeAsync(this, data, params, { callee: _encodeAsync });
	},
	decodeAsync: async function _decodeAsync(data, params) {
		return await decodeAsync(this, data, params, { callee: _decodeAsync });
	},
	safeEncode(data, params) {
		return safeEncode(this, data, params);
	},
	safeDecode(data, params) {
		return safeDecode(this, data, params);
	},
	async safeEncodeAsync(data, params) {
		return safeEncodeAsync(this, data, params);
	},
	async safeDecodeAsync(data, params) {
		return safeDecodeAsync(this, data, params);
	},
	toJSONSchema(params) {
		return createToJSONSchemaMethod(this, {})(params);
	},
	get description() {
		return globalRegistry.get(this)?.description;
	},
	get _def() {
		return this._zod.def;
	}
});
/** @internal */
const _ZodString = /*@__PURE__*/ $constructor("_ZodString", (inst, def) => {
	$ZodString.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => stringProcessor(inst, ctx, json, params);
}, /*@__PURE__*/ derived({
	format: (inst) => aggregateChecks(inst).format ?? null,
	minLength: (inst) => aggregateChecks(inst).minimum ?? null,
	maxLength: (inst) => aggregateChecks(inst).maximum ?? null
}, {
	regex(...args) {
		return this.check(/* @__PURE__ */ _regex(...args));
	},
	includes(...args) {
		return this.check(/* @__PURE__ */ _includes(...args));
	},
	startsWith(...args) {
		return this.check(/* @__PURE__ */ _startsWith(...args));
	},
	endsWith(...args) {
		return this.check(/* @__PURE__ */ _endsWith(...args));
	},
	min(...args) {
		return this.check(/* @__PURE__ */ _minLength(...args));
	},
	max(...args) {
		return this.check(/* @__PURE__ */ _maxLength(...args));
	},
	length(...args) {
		return this.check(/* @__PURE__ */ _length(...args));
	},
	nonempty(...args) {
		return this.check(/* @__PURE__ */ _minLength(1, ...args));
	},
	lowercase(params) {
		return this.check(/* @__PURE__ */ _lowercase(params));
	},
	uppercase(params) {
		return this.check(/* @__PURE__ */ _uppercase(params));
	},
	trim() {
		return this.check(/* @__PURE__ */ _trim());
	},
	normalize(...args) {
		return this.check(/* @__PURE__ */ _normalize(...args));
	},
	toLowerCase() {
		return this.check(/* @__PURE__ */ _toLowerCase());
	},
	toUpperCase() {
		return this.check(/* @__PURE__ */ _toUpperCase());
	},
	slugify() {
		return this.check(/* @__PURE__ */ _slugify());
	}
}));
const ZodString = /*@__PURE__*/ $constructor("ZodString", (inst, def) => {
	$ZodString.init(inst, def);
	_ZodString.init(inst, def);
}, {
	email(params) {
		return this.check(/* @__PURE__ */ _email(ZodEmail, params));
	},
	url(params) {
		return this.check(/* @__PURE__ */ _url(ZodURL, params));
	},
	jwt(params) {
		return this.check(/* @__PURE__ */ _jwt(ZodJWT, params));
	},
	emoji(params) {
		return this.check(/* @__PURE__ */ _emoji(ZodEmoji, params));
	},
	guid(params) {
		return this.check(/* @__PURE__ */ _guid(ZodGUID, params));
	},
	uuid(params) {
		return this.check(/* @__PURE__ */ _uuid(ZodUUID, params));
	},
	uuidv4(params) {
		return this.check(/* @__PURE__ */ _uuidv4(ZodUUID, params));
	},
	uuidv6(params) {
		return this.check(/* @__PURE__ */ _uuidv6(ZodUUID, params));
	},
	uuidv7(params) {
		return this.check(/* @__PURE__ */ _uuidv7(ZodUUID, params));
	},
	nanoid(params) {
		return this.check(/* @__PURE__ */ _nanoid(ZodNanoID, params));
	},
	cuid(params) {
		return this.check(/* @__PURE__ */ _cuid(ZodCUID, params));
	},
	cuid2(params) {
		return this.check(/* @__PURE__ */ _cuid2(ZodCUID2, params));
	},
	ulid(params) {
		return this.check(/* @__PURE__ */ _ulid(ZodULID, params));
	},
	base64(params) {
		return this.check(/* @__PURE__ */ _base64(ZodBase64, params));
	},
	base64url(params) {
		return this.check(/* @__PURE__ */ _base64url(ZodBase64URL, params));
	},
	xid(params) {
		return this.check(/* @__PURE__ */ _xid(ZodXID, params));
	},
	ksuid(params) {
		return this.check(/* @__PURE__ */ _ksuid(ZodKSUID, params));
	},
	ipv4(params) {
		return this.check(/* @__PURE__ */ _ipv4(ZodIPv4, params));
	},
	ipv6(params) {
		return this.check(/* @__PURE__ */ _ipv6(ZodIPv6, params));
	},
	cidrv4(params) {
		return this.check(/* @__PURE__ */ _cidrv4(ZodCIDRv4, params));
	},
	cidrv6(params) {
		return this.check(/* @__PURE__ */ _cidrv6(ZodCIDRv6, params));
	},
	e164(params) {
		return this.check(/* @__PURE__ */ _e164(ZodE164, params));
	},
	datetime(params) {
		return this.check(/* @__PURE__ */ _isoDateTime(ZodISODateTime, params));
	},
	date(params) {
		return this.check(/* @__PURE__ */ _isoDate(ZodISODate, params));
	},
	time(params) {
		return this.check(/* @__PURE__ */ _isoTime(ZodISOTime, params));
	},
	duration(params) {
		return this.check(/* @__PURE__ */ _isoDuration(ZodISODuration, params));
	}
});
function string(params) {
	return /* @__PURE__ */ _string(ZodString, params);
}
const ZodStringFormat = /*@__PURE__*/ $constructor("ZodStringFormat", (inst, def) => {
	$ZodStringFormat.init(inst, def);
	_ZodString.init(inst, def);
});
const ZodISODateTime = /*@__PURE__*/ $constructor("ZodISODateTime", (inst, def) => {
	$ZodISODateTime.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodISODate = /*@__PURE__*/ $constructor("ZodISODate", (inst, def) => {
	$ZodISODate.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodISOTime = /*@__PURE__*/ $constructor("ZodISOTime", (inst, def) => {
	$ZodISOTime.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodISODuration = /*@__PURE__*/ $constructor("ZodISODuration", (inst, def) => {
	$ZodISODuration.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodEmail = /*@__PURE__*/ $constructor("ZodEmail", (inst, def) => {
	$ZodEmail.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodGUID = /*@__PURE__*/ $constructor("ZodGUID", (inst, def) => {
	$ZodGUID.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodUUID = /*@__PURE__*/ $constructor("ZodUUID", (inst, def) => {
	$ZodUUID.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodURL = /*@__PURE__*/ $constructor("ZodURL", (inst, def) => {
	$ZodURL.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodEmoji = /*@__PURE__*/ $constructor("ZodEmoji", (inst, def) => {
	$ZodEmoji.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodNanoID = /*@__PURE__*/ $constructor("ZodNanoID", (inst, def) => {
	$ZodNanoID.init(inst, def);
	ZodStringFormat.init(inst, def);
});
/**
* @deprecated CUID v1 is deprecated by its authors due to information leakage
* (timestamps embedded in the id). Use {@link ZodCUID2} instead.
* See https://github.com/paralleldrive/cuid.
*/
const ZodCUID = /*@__PURE__*/ $constructor("ZodCUID", (inst, def) => {
	$ZodCUID.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodCUID2 = /*@__PURE__*/ $constructor("ZodCUID2", (inst, def) => {
	$ZodCUID2.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodULID = /*@__PURE__*/ $constructor("ZodULID", (inst, def) => {
	$ZodULID.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodXID = /*@__PURE__*/ $constructor("ZodXID", (inst, def) => {
	$ZodXID.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodKSUID = /*@__PURE__*/ $constructor("ZodKSUID", (inst, def) => {
	$ZodKSUID.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodIPv4 = /*@__PURE__*/ $constructor("ZodIPv4", (inst, def) => {
	$ZodIPv4.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodIPv6 = /*@__PURE__*/ $constructor("ZodIPv6", (inst, def) => {
	$ZodIPv6.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodCIDRv4 = /*@__PURE__*/ $constructor("ZodCIDRv4", (inst, def) => {
	$ZodCIDRv4.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodCIDRv6 = /*@__PURE__*/ $constructor("ZodCIDRv6", (inst, def) => {
	$ZodCIDRv6.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodBase64 = /*@__PURE__*/ $constructor("ZodBase64", (inst, def) => {
	$ZodBase64.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodBase64URL = /*@__PURE__*/ $constructor("ZodBase64URL", (inst, def) => {
	$ZodBase64URL.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodE164 = /*@__PURE__*/ $constructor("ZodE164", (inst, def) => {
	$ZodE164.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodJWT = /*@__PURE__*/ $constructor("ZodJWT", (inst, def) => {
	$ZodJWT.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodNumber = /*@__PURE__*/ $constructor("ZodNumber", (inst, def) => {
	$ZodNumber.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => numberProcessor(inst, ctx, json, params);
	inst.isFinite = true;
}, /*@__PURE__*/ derived({
	minValue: (inst) => {
		const { minimum, exclusiveMinimum } = aggregateChecks(inst);
		return Math.max(minimum ?? Number.NEGATIVE_INFINITY, exclusiveMinimum ?? Number.NEGATIVE_INFINITY);
	},
	maxValue: (inst) => {
		const { maximum, exclusiveMaximum } = aggregateChecks(inst);
		return Math.min(maximum ?? Number.POSITIVE_INFINITY, exclusiveMaximum ?? Number.POSITIVE_INFINITY);
	},
	isInt: (inst) => {
		const { isInt, multipleOf } = aggregateChecks(inst);
		return !!isInt || !!multipleOf?.some(Number.isSafeInteger);
	},
	format: (inst) => aggregateChecks(inst).format ?? null
}, {
	gt(value, params) {
		return this.check(/* @__PURE__ */ _gt(value, params));
	},
	gte(value, params) {
		return this.check(/* @__PURE__ */ _gte(value, params));
	},
	min(value, params) {
		return this.check(/* @__PURE__ */ _gte(value, params));
	},
	lt(value, params) {
		return this.check(/* @__PURE__ */ _lt(value, params));
	},
	lte(value, params) {
		return this.check(/* @__PURE__ */ _lte(value, params));
	},
	max(value, params) {
		return this.check(/* @__PURE__ */ _lte(value, params));
	},
	int(params) {
		return this.check(int(params));
	},
	safe(params) {
		return this.check(int(params));
	},
	positive(params) {
		return this.check(/* @__PURE__ */ _gt(0, params));
	},
	nonnegative(params) {
		return this.check(/* @__PURE__ */ _gte(0, params));
	},
	negative(params) {
		return this.check(/* @__PURE__ */ _lt(0, params));
	},
	nonpositive(params) {
		return this.check(/* @__PURE__ */ _lte(0, params));
	},
	multipleOf(value, params) {
		return this.check(/* @__PURE__ */ _multipleOf(value, params));
	},
	step(value, params) {
		return this.check(/* @__PURE__ */ _multipleOf(value, params));
	},
	finite() {
		return this;
	}
}));
function number(params) {
	return /* @__PURE__ */ _number(ZodNumber, params);
}
const ZodNumberFormat = /*@__PURE__*/ $constructor("ZodNumberFormat", (inst, def) => {
	$ZodNumberFormat.init(inst, def);
	ZodNumber.init(inst, def);
});
function int(params) {
	return /* @__PURE__ */ _int(ZodNumberFormat, params);
}
const ZodBoolean = /*@__PURE__*/ $constructor("ZodBoolean", (inst, def) => {
	$ZodBoolean.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => booleanProcessor(inst, ctx, json, params);
});
function boolean(params) {
	return /* @__PURE__ */ _boolean(ZodBoolean, params);
}
const ZodNull = /*@__PURE__*/ $constructor("ZodNull", (inst, def) => {
	$ZodNull.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => nullProcessor(inst, ctx, json, params);
});
function _null(params) {
	return /* @__PURE__ */ _null$1(ZodNull, params);
}
const ZodAny = /*@__PURE__*/ $constructor("ZodAny", (inst, def) => {
	$ZodAny.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => void 0;
});
function any() {
	return /* @__PURE__ */ _any(ZodAny);
}
const ZodUnknown = /*@__PURE__*/ $constructor("ZodUnknown", (inst, def) => {
	$ZodUnknown.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => void 0;
});
function unknown() {
	return /* @__PURE__ */ _unknown(ZodUnknown);
}
const ZodNever = /*@__PURE__*/ $constructor("ZodNever", (inst, def) => {
	$ZodNever.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => neverProcessor(inst, ctx, json, params);
});
function never(params) {
	return /* @__PURE__ */ _never(ZodNever, params);
}
const ZodArray = /*@__PURE__*/ $constructor("ZodArray", (inst, def) => {
	_ensureDefaultMemoizer();
	$ZodArray.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => arrayProcessor(inst, ctx, json, params);
	inst.element = def.element;
}, {
	min(n, params) {
		return this.check(/* @__PURE__ */ _minLength(n, params));
	},
	nonempty(params) {
		return this.check(/* @__PURE__ */ _minLength(1, params));
	},
	max(n, params) {
		return this.check(/* @__PURE__ */ _maxLength(n, params));
	},
	length(n, params) {
		return this.check(/* @__PURE__ */ _length(n, params));
	},
	unwrap() {
		return this.element;
	}
});
function array(element, params) {
	return /* @__PURE__ */ _array(ZodArray, element, params);
}
const ZodObject = /*@__PURE__*/ $constructor("ZodObject", (inst, def) => {
	_ensureDefaultMemoizer();
	$ZodObjectJIT.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => objectProcessor(inst, ctx, json, params);
	installLazyProp(inst, "shape", (self) => self._zod.def.shape, false);
}, {
	keyof() {
		return _enum(Object.keys(this._zod.def.shape));
	},
	catchall(catchall) {
		return this.clone(mergeDefs(this._zod.def, { catchall }));
	},
	passthrough() {
		return this.clone(mergeDefs(this._zod.def, { catchall: unknown() }));
	},
	loose() {
		return this.clone(mergeDefs(this._zod.def, { catchall: unknown() }));
	},
	strict() {
		return this.clone(mergeDefs(this._zod.def, { catchall: never() }));
	},
	strip() {
		return this.clone(mergeDefs(this._zod.def, { catchall: void 0 }));
	},
	extend(incoming) {
		return extend(this, incoming);
	},
	safeExtend(incoming) {
		return safeExtend(this, incoming);
	},
	merge(other) {
		return merge(this, other);
	},
	pick(mask) {
		return pick(this, mask);
	},
	omit(mask) {
		return omit(this, mask);
	},
	partial(...args) {
		return partial(ZodOptional, this, args[0]);
	},
	exactPartial(...args) {
		return partial(ZodExactOptional, this, args[0], "exactPartial");
	},
	required(...args) {
		return required(ZodNonOptional, this, args[0]);
	}
});
function object(shape, params) {
	const def = {
		type: "object",
		shape: shape ?? {},
		...normalizeParams(params)
	};
	return new ZodObject(def);
}
function looseObject(shape, params) {
	return new ZodObject({
		type: "object",
		shape,
		catchall: unknown(),
		...normalizeParams(params)
	});
}
const ZodUnion = /*@__PURE__*/ $constructor("ZodUnion", (inst, def) => {
	$ZodUnion.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => unionProcessor(inst, ctx, json, params);
	inst.options = def.options;
});
function union(options, params) {
	return new ZodUnion({
		type: "union",
		options,
		...normalizeParams(params)
	});
}
const ZodDiscriminatedUnion = /*@__PURE__*/ $constructor("ZodDiscriminatedUnion", (inst, def) => {
	ZodUnion.init(inst, def);
	$ZodDiscriminatedUnion.init(inst, def);
});
function discriminatedUnion(discriminator, options, params) {
	return new ZodDiscriminatedUnion({
		type: "union",
		options,
		discriminator,
		...normalizeParams(params)
	});
}
const ZodIntersection = /*@__PURE__*/ $constructor("ZodIntersection", (inst, def) => {
	$ZodIntersection.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => intersectionProcessor(inst, ctx, json, params);
});
function intersection(left, right) {
	return new ZodIntersection({
		type: "intersection",
		left,
		right
	});
}
const ZodRecord = /*@__PURE__*/ $constructor("ZodRecord", (inst, def) => {
	_ensureDefaultMemoizer();
	$ZodRecord.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => recordProcessor(inst, ctx, json, params);
	inst.keyType = def.keyType;
	inst.valueType = def.valueType;
});
function record(keyType, valueType, params) {
	if (!valueType || !valueType._zod) return new ZodRecord({
		type: "record",
		keyType: string(),
		valueType: keyType,
		...normalizeParams(valueType)
	});
	return new ZodRecord({
		type: "record",
		keyType,
		valueType,
		...normalizeParams(params)
	});
}
const ZodEnum = /*@__PURE__*/ $constructor("ZodEnum", (inst, def) => {
	$ZodEnum.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => enumProcessor(inst, ctx, json, params);
	inst.enum = def.entries;
	inst.options = [...inst._zod.values];
	const keys = new Set(Object.keys(def.entries));
	inst.extract = (values, params) => {
		const newEntries = {};
		for (const value of values) if (keys.has(value)) newEntries[value] = def.entries[value];
		else throw new Error(`Key ${value} not found in enum`);
		return new ZodEnum({
			...def,
			checks: [],
			...normalizeParams(params),
			entries: newEntries
		});
	};
	inst.exclude = (values, params) => {
		const newEntries = { ...def.entries };
		for (const value of values) if (keys.has(value)) delete newEntries[value];
		else throw new Error(`Key ${value} not found in enum`);
		return new ZodEnum({
			...def,
			checks: [],
			...normalizeParams(params),
			entries: newEntries
		});
	};
});
function _enum(values, params) {
	const entries = Array.isArray(values) ? Object.fromEntries(values.map((v) => [v, v])) : values;
	return new ZodEnum({
		type: "enum",
		entries,
		...normalizeParams(params)
	});
}
const ZodLiteral = /*@__PURE__*/ $constructor("ZodLiteral", (inst, def) => {
	$ZodLiteral.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => literalProcessor(inst, ctx, json, params);
	inst.values = new Set(def.values);
	Object.defineProperty(inst, "value", { get() {
		if (def.values.length > 1) throw new Error("This schema contains multiple valid literal values. Use `.values` instead.");
		return def.values[0];
	} });
});
function literal(value, params) {
	return new ZodLiteral({
		type: "literal",
		values: Array.isArray(value) ? value : [value],
		...normalizeParams(params)
	});
}
const ZodTransform = /*@__PURE__*/ $constructor("ZodTransform", (inst, def) => {
	_ensureDefaultMemoizer();
	$ZodTransform.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => transformProcessor(inst, ctx, json, params);
	inst._zod.parse = (payload, _ctx) => {
		if (_ctx.direction === "backward") throw new $ZodEncodeError(inst.constructor.name);
		payload.addIssue = (issue$1) => {
			if (typeof issue$1 === "string") payload.issues.push(issue(issue$1, payload.value, def));
			else {
				const _issue = issue$1;
				if (_issue.fatal) _issue.continue = false;
				_issue.code ?? (_issue.code = "custom");
				if (!("input" in _issue)) _issue.input = payload.value;
				_issue.inst ?? (_issue.inst = inst);
				payload.issues.push(issue(_issue));
			}
		};
		const output = def.transform(payload.value, payload);
		if (output instanceof Promise) return output.then((output) => {
			payload.value = output;
			return payload;
		});
		payload.value = output;
		return payload;
	};
});
function transform(fn) {
	return new ZodTransform({
		type: "transform",
		transform: fn
	});
}
const ZodOptional = /*@__PURE__*/ $constructor("ZodOptional", (inst, def) => {
	$ZodOptional.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => optionalProcessor(inst, ctx, json, params);
	inst.unwrap = () => inst._zod.def.innerType;
});
function optional(innerType) {
	return new ZodOptional({
		type: "optional",
		innerType
	});
}
const ZodExactOptional = /*@__PURE__*/ $constructor("ZodExactOptional", (inst, def) => {
	$ZodExactOptional.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => optionalProcessor(inst, ctx, json, params);
	inst.unwrap = () => inst._zod.def.innerType;
});
function exactOptional(innerType) {
	return new ZodExactOptional({
		type: "optional",
		innerType
	});
}
const ZodNullable = /*@__PURE__*/ $constructor("ZodNullable", (inst, def) => {
	$ZodNullable.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => nullableProcessor(inst, ctx, json, params);
	inst.unwrap = () => inst._zod.def.innerType;
});
function nullable(innerType) {
	return new ZodNullable({
		type: "nullable",
		innerType
	});
}
const ZodDefault = /*@__PURE__*/ $constructor("ZodDefault", (inst, def) => {
	$ZodDefault.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => defaultProcessor(inst, ctx, json, params);
	inst.unwrap = () => inst._zod.def.innerType;
	inst.removeDefault = inst.unwrap;
});
function _default(innerType, defaultValue) {
	return new ZodDefault({
		type: "default",
		innerType,
		get defaultValue() {
			return typeof defaultValue === "function" ? defaultValue() : shallowClone(defaultValue);
		}
	});
}
const ZodPrefault = /*@__PURE__*/ $constructor("ZodPrefault", (inst, def) => {
	$ZodPrefault.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => prefaultProcessor(inst, ctx, json, params);
	inst.unwrap = () => inst._zod.def.innerType;
});
function prefault(innerType, defaultValue) {
	return new ZodPrefault({
		type: "prefault",
		innerType,
		get defaultValue() {
			return typeof defaultValue === "function" ? defaultValue() : shallowClone(defaultValue);
		}
	});
}
const ZodNonOptional = /*@__PURE__*/ $constructor("ZodNonOptional", (inst, def) => {
	$ZodNonOptional.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => nonoptionalProcessor(inst, ctx, json, params);
	inst.unwrap = () => inst._zod.def.innerType;
});
function nonoptional(innerType, params) {
	return new ZodNonOptional({
		type: "nonoptional",
		innerType,
		...normalizeParams(params)
	});
}
const ZodCatch = /*@__PURE__*/ $constructor("ZodCatch", (inst, def) => {
	$ZodCatch.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => catchProcessor(inst, ctx, json, params);
	inst.unwrap = () => inst._zod.def.innerType;
	inst.removeCatch = inst.unwrap;
});
function _catch(innerType, catchValue) {
	return new ZodCatch({
		type: "catch",
		innerType,
		catchValue: typeof catchValue === "function" ? catchValue : constantCatch(catchValue)
	});
}
const ZodPipe = /*@__PURE__*/ $constructor("ZodPipe", (inst, def) => {
	$ZodPipe.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => pipeProcessor(inst, ctx, json, params);
	inst.in = def.in;
	inst.out = def.out;
});
function pipe(in_, out) {
	return new ZodPipe({
		type: "pipe",
		in: in_,
		out
	});
}
const ZodPreprocess = /*@__PURE__*/ $constructor("ZodPreprocess", (inst, def) => {
	ZodPipe.init(inst, def);
	$ZodPreprocess.init(inst, def);
});
const ZodReadonly = /*@__PURE__*/ $constructor("ZodReadonly", (inst, def) => {
	$ZodReadonly.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => readonlyProcessor(inst, ctx, json, params);
	inst.unwrap = () => inst._zod.def.innerType;
});
function readonly(innerType) {
	return new ZodReadonly({
		type: "readonly",
		innerType
	});
}
const ZodLazy = /*@__PURE__*/ $constructor("ZodLazy", (inst, def) => {
	$ZodLazy.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => lazyProcessor(inst, ctx, json, params);
	inst.unwrap = () => inst._zod.def.getter();
});
function lazy(getter) {
	return new ZodLazy({
		type: "lazy",
		getter
	});
}
const ZodCustom = /*@__PURE__*/ $constructor("ZodCustom", (inst, def) => {
	$ZodCustom.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => customProcessor(inst, ctx, json, params);
});
function refine(fn, _params = {}) {
	return /* @__PURE__ */ _refine(ZodCustom, fn, _params);
}
function superRefine(fn, params) {
	return /* @__PURE__ */ _superRefine(fn, params);
}
function preprocess(fn, schema) {
	return new ZodPreprocess({
		type: "pipe",
		in: transform(fn),
		out: schema
	});
}
// src/core/attachment.ts
const MAX_FILE_BYTES = 20971520;
const MAX_NAME$1 = 100;
const SECRET_NAMES = [
	/^\.env(?!\.(?:example|sample|template)$)/,
	/[^.]\.env(?:$|\.(?!example$|sample$|template$))/,
	/\.(?:pem|p8|key|pfx|p12|ppk|kdbx|jks|keystore)$/,
	/^id_(?:rsa|dsa|ecdsa|ed25519)/,
	/^\.(?:npmrc|netrc|pgpass|git-credentials|pypirc)$/,
	/^_netrc$/,
	/credentials/,
	/passwords?/,
	/סיסמ/,
	/^(?:auth|access)?[-_]?tokens?\./,
	/service[-_]?account/,
	/^\.claude\.json$/,
	/^client_secret/,
	/^secrets?\./
];
const SECRET_FOLDERS = [
	".ssh",
	".aws",
	".azure",
	".gnupg",
	".kube",
	".docker",
	".claude-team-sync"
];
/** Whether a file probably holds passwords or keys, judged by where it is and what it is called. */
function isSecret(file) {
	const parts = file.toLowerCase().split(/[\\/]/);
	const name = parts.pop().split(":")[0].replace(/[. ]+$/, "");
	return SECRET_NAMES.some((pattern) => pattern.test(name)) || parts.some((folder) => SECRET_FOLDERS.includes(folder));
}
/** A name that is safe to show and to save: no folders, hidden characters or characters that change the writing direction. */
function safeName(raw) {
	const name = raw.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, "").replace(/[<>:"/\\|?*]/g, "_").replace(/[. ]+$/, "").trim();
	const { name: stem, ext } = path.parse(name || "file");
	return stem.slice(0, MAX_NAME$1) + ext.slice(0, 20);
}
const isImage = (name) => /\.(?:png|jpe?g|gif|webp|bmp|heic|svg|tiff?)$/i.test(name);
function describeSize(bytes) {
	if (bytes < 1024) return `${bytes} B`;
	return bytes < 1048576 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
// src/core/errors.ts
/** A problem the user can understand and act on. */
var UserError = class extends Error {};
/** A refusal by the chat service, with its own name for the reason. */
var ChatError = class extends UserError {
	code;
	constructor(code, message) {
		super(message);
		this.code = code;
	}
};
// src/adapters/attachments.ts
const KEEP_MS$1 = 2592e6;
/** Reads a file that the user wants to send. Files that hold passwords or keys are refused. */
function readAttachment(file) {
	if (!path.isAbsolute(file)) throw new UserError(`Give the full path of the file, not "${file}".`);
	if (/^[\\/]{2}/.test(file)) throw new UserError("Files on another computer are not sent. Ask the user to copy the file to this computer first.");
	const refuse = () => new UserError(`${path.basename(file)} probably holds passwords or keys, so it is not sent. Do not send its content in another way.`);
	if (isSecret(file)) throw refuse();
	let real;
	let size;
	try {
		real = fs.realpathSync.native(file);
		const stat = fs.statSync(real);
		if (!stat.isFile()) throw new UserError(`${file} is not a file. Folders cannot be sent.`);
		size = stat.size;
	} catch (error) {
		throw error instanceof UserError ? error : new UserError(`The file ${file} could not be opened.`);
	}
	if (isSecret(real)) throw refuse();
	if (size === 0) throw new UserError(`${path.basename(file)} is empty.`);
	if (size > 20971520) throw new UserError(`${path.basename(file)} is too large. Up to ${MAX_FILE_BYTES / 1024 / 1024} MB can be sent.`);
	const bytes = fs.readFileSync(real);
	return {
		name: safeName(path.basename(real)),
		folder: path.dirname(real),
		bytes,
		fingerprint: createHash("sha256").update(bytes).digest("hex")
	};
}
/** Has Windows warn before it runs or fully opens the file, as with any download. */
function markAsReceived(file) {
	if (process.platform !== "win32") return;
	try {
		fs.writeFileSync(`${file}:Zone.Identifier`, "[ZoneTransfer]\r\nZoneId=3\r\n");
	} catch {}
}
/** Keeps files that teammates sent in one folder of this computer, for a limited time. */
var DownloadFolder = class {
	folder;
	constructor(folder) {
		this.folder = folder;
	}
	find(id, name) {
		const target = this.target(id, name);
		return fs.existsSync(target) ? target : null;
	}
	save(id, name, bytes) {
		fs.mkdirSync(this.folder, {
			recursive: true,
			mode: 448
		});
		this.prune();
		const target = this.target(id, name);
		const temporary = `${target}.${process.pid}.tmp`;
		fs.writeFileSync(temporary, bytes, { mode: 384 });
		fs.renameSync(temporary, target);
		markAsReceived(target);
		return target;
	}
	clear() {
		fs.rmSync(this.folder, {
			recursive: true,
			force: true
		});
	}
	/** The id comes first, so that no sender can choose a name that programs treat in a special way. */
	target(id, name) {
		return path.join(this.folder, `${id.replace(/\W/g, "")}-${safeName(name)}`);
	}
	/** Removes files that were kept long enough. */
	prune() {
		if (!fs.existsSync(this.folder)) return;
		for (const name of fs.readdirSync(this.folder)) {
			const file = path.join(this.folder, name);
			try {
				if (Date.now() - fs.statSync(file).mtimeMs > KEEP_MS$1) fs.rmSync(file, { force: true });
			} catch {}
		}
	}
};
// src/adapters/claude-installer.ts
const REPOSITORY = "Chani-Pappenhaim/claude-team-sync";
const MARKETPLACE = "team-tools";
const PLUGIN = `team-sync@${MARKETPLACE}`;
const installedList = array(looseObject({
	id: string(),
	version: string().optional(),
	installPath: string().optional()
}));
const marketplaceList = array(looseObject({
	name: string(),
	repo: string().optional(),
	path: string().optional()
}));
const manifest = object({ version: string() });
const runProgram = (program, args) => new Promise((resolve) => {
	execFile(program, args, {
		timeout: 9e4,
		windowsHide: true
	}, (error, output, problems) => resolve({
		isDone: !error,
		output: error ? `${output}\n${problems}`.trim() : output
	}));
});
const newestFirst = (files) => files.map((file) => ({
	file,
	time: fs.statSync(file).mtimeMs
})).sort((a, b) => b.time - a.time).map(({ file }) => file);
/** Editors that take extensions from the same shop or a similar one. */
const EDITORS = "{.vscode,.vscode-insiders,.vscode-oss,.cursor,.windsurf,.antigravity}";
/** Places where the Claude app, the extensions for editors and the terminal version keep their program. */
function claudePrograms() {
	const local = process.env.LOCALAPPDATA ?? path.join(os.homedir(), "AppData", "Local");
	const roaming = process.env.APPDATA ?? path.join(os.homedir(), "AppData", "Roaming");
	const find = (folder, pattern) => fs.globSync(pattern, { cwd: folder }).map((f) => path.join(folder, f));
	return [...process.env.CLAUDE_CODE_EXECPATH ? [process.env.CLAUDE_CODE_EXECPATH] : [], ...newestFirst([
		...find(local, "Claude-Data/*/claude-code/**/claude.exe"),
		...find(local, "Packages/Claude_*/LocalCache/Roaming/Claude/claude-code/**/claude.exe"),
		...find(roaming, "Claude/claude-code/**/claude.exe"),
		...find(os.homedir(), `${EDITORS}/extensions/anthropic.claude-code-*/resources/native-binary/claude.exe`),
		...find(os.homedir(), ".local/bin/claude.exe"),
		...find(roaming, "npm/node_modules/@anthropic-ai/claude-code/bin/claude.exe"),
		...find(local, "Microsoft/WinGet/Packages/Anthropic.ClaudeCode*/claude.exe")
	])];
}
/** Whether the first version is at least as new as the second one. */
function isAtLeast(version, wanted) {
	const [a, b] = [version, wanted].map((v) => v.split(".").map(Number));
	const at = [
		0,
		1,
		2,
		3
	].find((index) => (a[index] ?? 0) !== (b[index] ?? 0));
	return at === void 0 || (a[at] ?? 0) > (b[at] ?? 0);
}
var ClaudeInstaller = class {
	parts;
	program = null;
	constructor(parts) {
		this.parts = {
			programs: claudePrograms,
			run: runProgram,
			...parts
		};
	}
	async isInstalled() {
		const version = (await this.installed())?.version;
		return !!version && isAtLeast(version, this.ownVersion());
	}
	async install() {
		const { copy, repository } = this.parts;
		if (repository && (await this.parts.run("git", ["--version"])).isDone) try {
			await this.installFrom(repository);
			if (await this.isInstalled()) return;
		} catch (error) {
			if (error instanceof UserError && error.message === "CLAUDE_MISSING") throw error;
		}
		await this.installFrom(copy);
	}
	/** Brings a newer version from the shared marketplace. It starts working in new conversations. */
	async update() {
		if (this.parts.repository === null || await this.source() !== this.parts.repository) return;
		await this.claude([
			"plugin",
			"marketplace",
			"update",
			MARKETPLACE
		]);
		await this.claude([
			"plugin",
			"update",
			PLUGIN
		]);
	}
	async uninstall() {
		if (await this.installed()) await this.claude([
			"plugin",
			"uninstall",
			PLUGIN
		]);
		await this.claude([
			"plugin",
			"marketplace",
			"remove",
			MARKETPLACE
		]);
	}
	/** The folder of the newest version on this computer, which may be newer than the running one. */
	async newestPlugin() {
		const found = await this.installed().catch(() => null);
		return found?.version && found.installPath && !isAtLeast(this.ownVersion(), found.version) && fs.existsSync(found.installPath) ? found.installPath : this.parts.plugin;
	}
	async installFrom(source) {
		const current = await this.source();
		if (current === source) await this.claude([
			"plugin",
			"marketplace",
			"update",
			MARKETPLACE
		]);
		else {
			if (current) await this.claude([
				"plugin",
				"marketplace",
				"remove",
				MARKETPLACE
			]);
			await this.claude([
				"plugin",
				"marketplace",
				"add",
				source
			]);
		}
		await this.claude([
			"plugin",
			await this.installed() ? "update" : "install",
			PLUGIN
		]);
	}
	/** Where Claude Code takes the plugin from: a repository, a folder, or null when it does not know it. */
	async source() {
		const found = marketplaceList.parse(JSON.parse(await this.claude([
			"plugin",
			"marketplace",
			"list",
			"--json"
		]))).find((m) => m.name === MARKETPLACE);
		return found ? found.repo ?? found.path ?? "unknown" : null;
	}
	async installed() {
		return installedList.safeParse(JSON.parse(await this.claude([
			"plugin",
			"list",
			"--json"
		]))).data?.find((p) => p.id === PLUGIN) ?? null;
	}
	ownVersion() {
		return manifest.parse(JSON.parse(fs.readFileSync(path.join(this.parts.plugin, ".claude-plugin", "plugin.json"), "utf8"))).version;
	}
	async claude(args) {
		this.program ??= this.findProgram();
		const { isDone, output } = await this.parts.run(await this.program, args);
		if (!isDone) throw new UserError(`Claude Code could not change the plugin. ${output.slice(-300)}`);
		return output;
	}
	async findProgram() {
		for (const program of this.parts.programs()) if ((await this.parts.run(program, ["--version"])).isDone) return program;
		this.program = null;
		throw new UserError("CLAUDE_MISSING");
	}
};
// src/adapters/claude-records.ts
const HEAD_BYTES = 1048576;
/** Written by Claude Code itself. Quotes inside anything that a person or a tool wrote look different in the record. */
const DESCRIPTION$1 = /Project: \\"([^\n]{0,300}?)\\" \(id: `(chan_\w+)`\)/;
const DESCRIBED = "\"type\":\"prompt_snapshot\"";
const WAKE_UP = /"content":"<wake [^\n]{0,400}?<project id=\\"(chan_\w+)\\"/;
const recordsFolder = () => path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude"), "projects");
/** Finds the Claude project of a conversation from the beginning of its record. */
function claudeProjectIn(file) {
	const handle = fs.openSync(file, "r");
	try {
		const buffer = Buffer.alloc(Math.min(HEAD_BYTES, fs.fstatSync(handle).size));
		fs.readSync(handle, buffer, 0, buffer.length, 0);
		if (!buffer.includes("(id: `chan_") && !buffer.includes("<project id=")) return null;
		const head = buffer.toString("utf8");
		const described = head.split("\n").find((line) => line.includes(DESCRIBED) && line.includes("(id: `chan_"));
		const [, name, id = WAKE_UP.exec(head)?.[1]] = described && DESCRIPTION$1.exec(described) || [];
		return id ? {
			id,
			name: name?.replace(/\\+"/g, "\"") ?? ""
		} : null;
	} finally {
		fs.closeSync(handle);
	}
}
/** The Claude project that a conversation belongs to, or null. */
function claudeProjectOf(conversation, root = recordsFolder()) {
	if (!/^[\w-]+$/.test(conversation) || !fs.existsSync(root)) return null;
	try {
		const [file] = fs.globSync(`*/${conversation}.jsonl`, { cwd: root });
		return file ? claudeProjectIn(path.join(root, file))?.id ?? null : null;
	} catch {
		return null;
	}
}
// src/adapters/file-store.ts
const KEEP_MS = 2592e6;
const RENAME_ATTEMPTS = 20;
const ABANDONED_MS = 3e4;
const WAIT_MS = 45e3;
const defaultFolder = () => process.env.TEAM_SYNC_HOME || path.join(os.homedir(), ".claude-team-sync");
const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
/** Keeps private data as files in the user's home folder. */
var FileStore = class FileStore {
	folder;
	constructor(folder = defaultFolder()) {
		this.folder = folder;
	}
	read(name) {
		let text;
		try {
			text = fs.readFileSync(this.file(name), "utf8");
		} catch (error) {
			if (error.code === "ENOENT") return null;
			throw error;
		}
		return JSON.parse(text);
	}
	/** Replaces the file in one step, so that other programs never read half of it. */
	write(name, value) {
		const target = this.prepare(name);
		const temporary = `${target}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
		fs.writeFileSync(temporary, JSON.stringify(value), { mode: 384 });
		for (let attempt = 1;; attempt++) try {
			return fs.renameSync(temporary, target);
		} catch (error) {
			if (attempt === RENAME_ATTEMPTS) {
				fs.rmSync(temporary, { force: true });
				throw error;
			}
			pause(10);
		}
	}
	remove(name) {
		fs.rmSync(this.file(name), { force: true });
	}
	/** Removes everything that was saved, and leaves files of other programs alone. */
	clear() {
		const isOurs = /\.(json|tmp)$/;
		for (const { name } of this.entries().filter((e) => e.name !== "app")) {
			const target = path.join(this.folder, name);
			if (isOurs.test(name)) fs.rmSync(target, { force: true });
			else if (fs.statSync(target).isDirectory()) new FileStore(target).clear();
		}
		if (this.entries().length === 0) fs.rmSync(this.folder, {
			recursive: true,
			force: true
		});
	}
	names(folder) {
		try {
			return fs.readdirSync(path.join(this.folder, folder)).filter((f) => f.endsWith(".json")).map((f) => `${folder}/${f.slice(0, -5)}`);
		} catch {
			return [];
		}
	}
	claim(name) {
		try {
			fs.closeSync(fs.openSync(this.prepare(name), "wx"));
			return true;
		} catch (error) {
			if (["EEXIST", "EPERM"].includes(error.code ?? "")) return false;
			throw error;
		}
	}
	async exclusive(name, work) {
		const giveUpAt = Date.now() + WAIT_MS;
		while (!this.claim(name)) if (this.age(name) > ABANDONED_MS) this.remove(name);
		else if (Date.now() > giveUpAt) throw new UserError("Another program on this computer is still busy with team sync. Try again in a minute.");
		else await setTimeout$1(50);
		try {
			return await work();
		} finally {
			this.remove(name);
		}
	}
	prune(folder) {
		for (const name of this.names(folder)) if (this.age(name) > KEEP_MS) this.remove(name);
	}
	entries() {
		return fs.existsSync(this.folder) ? fs.readdirSync(this.folder, { withFileTypes: true }) : [];
	}
	age(name) {
		return Date.now() - (fs.statSync(this.file(name), { throwIfNoEntry: false })?.mtimeMs ?? Date.now());
	}
	file(name) {
		return path.join(this.folder, `${name}.json`);
	}
	prepare(name) {
		const target = this.file(name);
		fs.mkdirSync(path.dirname(target), {
			recursive: true,
			mode: 448
		});
		return target;
	}
};
// slack/app-manifest.json
var app_manifest_default = {
	display_information: {
		"name": "Team Sync",
		"description": "Keeps teammates in sync while they work with Claude Code."
	},
	oauth_config: {
		"redirect_urls": ["http://localhost:41789/slack"],
		"scopes": { "user": [
			"chat:write",
			"groups:read",
			"groups:write",
			"groups:history",
			"users:read",
			"files:read",
			"files:write"
		] },
		"pkce_enabled": true
	},
	settings: {
		"org_deploy_enabled": false,
		"socket_mode_enabled": false,
		"token_rotation_enabled": true
	}
};
// src/adapters/slack-app.ts
/** The Slack app of the first workspace. This identifier is public by design and is not a secret. */
const CLIENT_ID = "12894674054374.12991973303617";
/** Must match the return address in slack/app-manifest.json. */
const RETURN_PORT = 41789;
const RETURN_PATH = "/slack";
const SCOPES = app_manifest_default.oauth_config.scopes.user;
const isClientId = (text) => /^\d{5,20}\.\d{5,20}$/.test(text);
/** Slack's page for creating the same app in another workspace, already filled in. */
const NEW_APP_PAGE = `https://api.slack.com/apps?${new URLSearchParams({
	new_app: "1",
	manifest_json: JSON.stringify(app_manifest_default)
})}`;
// src/adapters/certificates.ts
let isReady = false;
/** Accepts certificates installed in the operating system, as content filters need. */
function useSystemCertificates() {
	if (isReady) return;
	isReady = true;
	tls.setDefaultCACertificates([.../* @__PURE__ */ new Set([...tls.getCACertificates("default"), ...tls.getCACertificates("system")])]);
}
const FILES_SITE = "https://files.slack.com";
const FILE_TIMEOUT_MS = 12e4;
const UNREACHABLE = "Slack could not be reached. Check the internet connection or the content filter.";
const RECONNECT = "The connection to Slack has ended. Run the team-sync setup again to reconnect.";
const REASONS = {
	invalid_auth: RECONNECT,
	token_expired: RECONNECT,
	token_revoked: RECONNECT,
	account_inactive: RECONNECT,
	invalid_refresh_token: RECONNECT,
	invalid_client_id: "Slack does not know this Client ID. Copy it again from the Basic Information page of the Slack app.",
	missing_scope: "The Slack app lacks a permission. Update it from slack/app-manifest.json and run setup again.",
	ratelimited: "Slack asked to slow down. Try again in a minute.",
	channel_not_found: "This Slack conversation does not exist, or you are not part of it.",
	not_in_channel: "You are not part of this Slack channel.",
	is_archived: "This Slack channel is closed (archived).",
	cant_delete_message: "Slack lets only the author or a workspace admin delete this message.",
	cant_update_message: "Slack lets only the author edit this message.",
	edit_window_closed: "This Slack workspace no longer allows editing this message, because too much time has passed. Offer to send a new message instead.",
	msg_too_long: "The text is too long for Slack.",
	restricted_action: "The settings of this Slack workspace do not allow you to do this. Ask a workspace admin.",
	cant_kick_from_channel: "Slack does not allow removing this person from the channel.",
	storage_limit_reached: "This Slack workspace has no room for more files.",
	file_upload_size_restricted: "This Slack workspace does not allow files of this size.",
	file_uploads_disabled: "This Slack workspace does not allow sending files.",
	message_not_found: "This message no longer exists in Slack."
};
const envelope = looseObject({
	ok: boolean(),
	error: string().optional()
});
var RateLimitError = class extends ChatError {
	retryAfterMs;
	constructor(retryAfterMs) {
		super("ratelimited", REASONS.ratelimited);
		this.retryAfterMs = retryAfterMs;
	}
};
/** Sends one request to Slack and explains refusals. */
async function callSlack({ site, method, params = {}, token, timeoutMs = 1e4 }) {
	useSystemCertificates();
	let response;
	let body;
	try {
		response = await fetch(`${site}/api/${method}`, {
			method: "POST",
			redirect: "error",
			signal: AbortSignal.timeout(timeoutMs),
			headers: {
				"content-type": "application/x-www-form-urlencoded; charset=utf-8",
				...token && { authorization: `Bearer ${token}` }
			},
			body: new URLSearchParams(params)
		});
		body = response.status === 429 ? null : await response.json();
	} catch {
		throw new UserError(UNREACHABLE);
	}
	if (response.status === 429) throw new RateLimitError((Number(response.headers.get("retry-after")) || 30) * 1e3);
	const result = envelope.safeParse(body);
	if (!result.success) throw new UserError(`Slack gave an unexpected answer (${response.status}).`);
	if (!result.data.ok) {
		const code = result.data.error ?? "unknown";
		throw new ChatError(code, REASONS[code] ?? `Slack refused the request (${code}).`);
	}
	return result.data;
}
/** Refuses any address outside Slack's own file site, so that nothing leads the connection or a file elsewhere. */
function fileAddress(site, address) {
	const url = URL.canParse(address) ? new URL(address) : null;
	if (!url || url.origin !== (site === "https://slack.com" ? FILES_SITE : site)) throw new UserError("This file is not kept in Slack, so it is not opened here. The user can open it from the message in Slack.");
	return url;
}
async function exchangeFile(url, init) {
	useSystemCertificates();
	try {
		return await fetch(url, {
			...init,
			redirect: "manual",
			signal: AbortSignal.timeout(FILE_TIMEOUT_MS)
		});
	} catch {
		throw new UserError(UNREACHABLE);
	}
}
async function uploadFile(site, address, bytes) {
	const response = await exchangeFile(fileAddress(site, address), {
		method: "POST",
		headers: { "content-type": "application/octet-stream" },
		body: new Uint8Array(bytes)
	});
	await response.body?.cancel();
	if (response.status !== 200) throw new UserError(`The file was not sent. Slack or the content filter refused it (${response.status}).`);
}
/** Brings a file, giving up as soon as it is larger than allowed. */
async function downloadFile(site, address, token, maxBytes) {
	const response = await exchangeFile(fileAddress(site, address), { headers: { authorization: `Bearer ${token}` } });
	if (response.status !== 200 || !response.body) {
		await response.body?.cancel();
		throw new UserError(`The file could not be opened. Slack or the content filter refused it (${response.status}).`);
	}
	const parts = [];
	let size = 0;
	try {
		for await (const part of response.body) {
			size += part.length;
			if (size > maxBytes) break;
			parts.push(part);
		}
	} catch {
		throw new UserError(UNREACHABLE);
	}
	if (size > maxBytes) throw new UserError("The file is too large to open here. The user can open it in Slack.");
	return Buffer.concat(parts);
}
const MAX_TEXT = 4e3;
/** What the plugin records on a message beside its visible text. */
const detailsSchema = object({
	v: literal(1),
	kind: _enum([
		"message",
		"question",
		"answer",
		"status",
		"task",
		"notice"
	]),
	project: string(),
	replyTo: string().optional(),
	isCleared: boolean().optional()
});
const KIND_LABELS = {
	message: "",
	answer: "",
	question: "שאלה",
	status: "סטטוס",
	task: "משימה",
	notice: "הודעה נעוצה"
};
const RIGHT_TO_LEFT = "‏";
const LABEL = /^\*\u200f\[[^\]\n]*\]\* /;
/** Normalizes text so that it carries no control characters. */
function cleanText(text) {
	return text.replaceAll("\r\n", "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, "").trim();
}
/** Adds a heading for people reading in the chat app. Private messages also name their project. */
function addLabel(text, kind, privateProject) {
	const parts = [privateProject?.replace(/[\][*\n]/g, ""), KIND_LABELS[kind]].filter(Boolean);
	return parts.length > 0 ? `*${RIGHT_TO_LEFT}[${parts.join(" · ")}]* ${text}` : text;
}
const removeLabel = (text) => text.replace(LABEL, "");
const isForEveryone = (to) => to.includes("all");
// src/adapters/slack-chat.ts
const EVENT = "team_sync";
const SLACKBOT = "USLACKBOT";
const HUMAN_SUBTYPES = [
	void 0,
	"thread_broadcast",
	"file_share",
	"me_message"
];
const REJECTED_TOKEN = [
	"token_expired",
	"invalid_auth",
	"token_revoked"
];
const channel = object({
	id: string(),
	creator: string(),
	created: number(),
	purpose: object({
		value: string(),
		creator: string()
	})
}).transform((c) => ({
	id: c.id,
	creator: c.creator,
	createdAt: c.created,
	purpose: c.purpose.value,
	purposeSetBy: c.purpose.creator
}));
const person = object({
	id: string(),
	name: string(),
	deleted: boolean().optional(),
	is_bot: boolean().optional(),
	profile: object({
		display_name: string().optional(),
		real_name: string().optional()
	})
});
const file = object({
	id: string(),
	name: string().nullish(),
	size: number().optional(),
	mode: string().optional(),
	is_external: boolean().optional(),
	url_private_download: string().optional(),
	url_private: string().optional()
});
const GONE = ["tombstone", "hidden_by_limit"];
const message = object({
	ts: string(),
	user: string().optional(),
	text: string().default(""),
	subtype: string().optional(),
	thread_ts: string().optional(),
	reply_count: number().optional(),
	latest_reply: string().optional(),
	files: array(file).optional(),
	edited: object({ ts: string() }).optional(),
	metadata: object({
		event_type: string(),
		event_payload: unknown()
	}).optional()
});
const cursor = object({ response_metadata: object({ next_cursor: string().optional() }).optional() });
/** Keeps characters that Slack treats as commands, such as a mention of everyone, as plain text. */
const toSlackText = (text) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
/** Turns Slack's links and mentions into plain text. */
function fromSlackText(text) {
	return cleanText(text.replace(/<([^<>|]+)(?:\|([^<>]*))?>/g, (_, target, label) => {
		if (target.startsWith("!")) return `@${target.slice(1).split("^")[0]}`;
		if (/^[@#]/.test(target)) return target.startsWith("#") && label ? `#${label}` : target;
		return label && label !== target ? `${label} (${target})` : target;
	}).replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&"));
}
function toPerson(raw) {
	if (raw.is_bot || raw.deleted || raw.id === SLACKBOT) return null;
	return {
		id: raw.id,
		handle: raw.name,
		name: raw.profile.display_name || raw.profile.real_name || raw.name
	};
}
const toFile = (raw) => ({
	id: raw.id,
	name: safeName(raw.name ?? "file"),
	size: raw.size ?? 0,
	url: raw.is_external ? null : raw.url_private_download ?? raw.url_private ?? null
});
function toEntry(raw) {
	if (!raw.user || !HUMAN_SUBTYPES.includes(raw.subtype)) return null;
	const details = raw.metadata?.event_type === EVENT ? detailsSchema.safeParse(raw.metadata.event_payload).data : void 0;
	return {
		ts: raw.ts,
		author: raw.user,
		text: fromSlackText(raw.text),
		details: details ?? null,
		threadTs: raw.thread_ts && raw.thread_ts !== raw.ts ? raw.thread_ts : null,
		thread: raw.reply_count ? `${raw.reply_count}:${raw.latest_reply ?? ""}:files` : null,
		files: (raw.files ?? []).filter((f) => !GONE.includes(f.mode ?? "")).map(toFile),
		...raw.edited && { editedAt: raw.edited.ts }
	};
}
const toEntries = (raw) => raw.map(toEntry).filter((e) => e !== null);
/** Carries the team's messages through Slack, always as the signed-in person herself. */
var SlackChat = class {
	parts;
	constructor(parts) {
		this.parts = parts;
	}
	async whoAmI() {
		const found = object({
			user_id: string(),
			team_id: string(),
			team: string()
		}).parse(await this.call("auth.test"));
		return {
			user: found.user_id,
			workspace: found.team_id,
			workspaceName: found.team
		};
	}
	async signOut() {
		await this.call("auth.revoke");
	}
	myChannels() {
		return this.pages("users.conversations", {
			types: "private_channel",
			exclude_archived: "true"
		}, object({ channels: array(channel) }), (p) => p.channels);
	}
	async channel(id) {
		return object({ channel }).parse(await this.call("conversations.info", { channel: id })).channel;
	}
	async createChannel(name, isChosen) {
		const create = async (wanted) => object({ channel }).parse(await this.call("conversations.create", {
			name: wanted,
			is_private: "true"
		})).channel;
		try {
			return await create(name);
		} catch (error) {
			if (!(error instanceof ChatError && error.code === "name_taken")) throw error;
			if (isChosen) throw new UserError(`Slack already has a channel called "${name}", so nothing was opened or sent. Ask the user for another name.`);
			return create(`${name}-${randomInt(1e3, 1e4)}`);
		}
	}
	async setPurpose(id, purpose) {
		await this.call("conversations.setPurpose", {
			channel: id,
			purpose
		});
	}
	memberIds(conversation) {
		return this.pages("conversations.members", { channel: conversation }, object({ members: array(string()) }), (p) => p.members);
	}
	async person(id) {
		return toPerson(object({ user: person }).parse(await this.call("users.info", { user: id })).user);
	}
	async people() {
		return (await this.pages("users.list", {}, object({ members: array(person) }), (p) => p.members)).map(toPerson).filter((p) => p !== null);
	}
	async addToChannel(id, people) {
		await this.call("conversations.invite", {
			channel: id,
			users: people.join(",")
		});
	}
	async removeFromChannel(id, user) {
		await this.call("conversations.kick", {
			channel: id,
			user
		});
	}
	async history(conversation, { since, limit }) {
		const page = object({
			messages: array(message),
			has_more: boolean().optional()
		});
		const params = {
			channel: conversation,
			oldest: since,
			limit: String(limit),
			include_all_metadata: "true"
		};
		const found = page.parse(await this.call("conversations.history", params));
		return {
			entries: toEntries(found.messages),
			hasMore: found.has_more ?? false
		};
	}
	async thread(conversation, ts) {
		const params = {
			channel: conversation,
			ts,
			include_all_metadata: "true"
		};
		const found = await this.pages("conversations.replies", params, object({ messages: array(message) }), (p) => p.messages);
		return toEntries(found).filter((e) => e.ts !== ts);
	}
	async post(conversation, { text, details, threadTs }) {
		const answer = await this.call("chat.postMessage", {
			channel: conversation,
			text: toSlackText(text),
			metadata: JSON.stringify({
				event_type: EVENT,
				event_payload: details
			}),
			...threadTs && { thread_ts: threadTs }
		});
		const sent = object({
			ts: string(),
			message: object({ user: string() })
		}).parse(answer);
		return {
			ts: sent.ts,
			author: sent.message.user,
			text,
			details,
			threadTs: threadTs ?? null,
			thread: null
		};
	}
	/** The files wait unseen until all of them arrived, and then appear in one message. */
	async share(conversation, { text, files }) {
		const sent = [];
		for (const { name, bytes } of files) {
			const place = object({
				upload_url: string(),
				file_id: string()
			}).parse(await this.call("files.getUploadURLExternal", {
				filename: name,
				length: String(bytes.length)
			}));
			await uploadFile(this.parts.site, place.upload_url, bytes);
			sent.push({
				id: place.file_id,
				title: name
			});
		}
		await this.call("files.completeUploadExternal", {
			files: JSON.stringify(sent),
			channel_id: conversation,
			...text && { initial_comment: toSlackText(text) }
		});
	}
	async download({ url, size }) {
		if (!url) throw new UserError("This file is not kept in Slack, so it is not opened here. The user can open it from the message in Slack.");
		if (size > 20971520) throw new UserError("The file is too large to open here. The user can open it in Slack.");
		const bytes = await downloadFile(this.parts.site, url, await this.parts.session.token(), MAX_FILE_BYTES);
		if (size > 0 && bytes.length !== size) throw new UserError("Something else came instead of the file. The content filter may block it. The user can try to open it in Slack.");
		return bytes;
	}
	/** What the plugin recorded beside the text stays as it was. */
	async edit(conversation, ts, text) {
		const answer = await this.call("chat.update", {
			channel: conversation,
			ts,
			text: toSlackText(text)
		});
		const { message: updated } = object({ message: object({ edited: object({ ts: string() }).optional() }).optional() }).parse(answer);
		return updated?.edited?.ts ?? `${Math.floor(Date.now() / 1e3)}.000000`;
	}
	async remove(conversation, ts) {
		await this.call("chat.delete", {
			channel: conversation,
			ts
		});
	}
	async pages(method, params, page, itemsOf) {
		const items = [];
		for (let next = "";;) {
			const answer = await this.call(method, {
				...params,
				limit: "200",
				...next && { cursor: next }
			});
			items.push(...itemsOf(page.parse(answer)));
			next = cursor.parse(answer).response_metadata?.next_cursor ?? "";
			if (!next) return items;
		}
	}
	async call(method, params = {}) {
		const { session, local, site, workspace, timeoutMs } = this.parts;
		const pauseName = `pauses/${workspace}-${method}`;
		const pausedFor = (local.read(pauseName) ?? 0) - Date.now();
		if (pausedFor > 0) throw new RateLimitError(pausedFor);
		const send = (token) => callSlack({
			site,
			method,
			params,
			token,
			...timeoutMs && { timeoutMs }
		});
		const token = await session.token();
		try {
			return await send(token);
		} catch (error) {
			if (error instanceof RateLimitError) local.write(pauseName, Date.now() + error.retryAfterMs);
			if (error instanceof ChatError && REJECTED_TOKEN.includes(error.code)) return send(await session.token(token));
			throw error;
		}
	}
};
// src/app/workspaces.ts
const FOLDER = "workspaces";
const MOVED = "moved";
const nameOf = (workspace) => `${FOLDER}/${workspace}`;
/** Where the protected connection of one workspace is kept. */
const connectionName = (workspace) => `connections/${workspace}`;
/** The Slack workspaces that this computer is connected to. */
var Workspaces = class {
	local;
	firstClientId;
	/** The first client id belongs to the workspace that was saved when only one was possible. */
	constructor(local, firstClientId) {
		this.local = local;
		this.firstClientId = firstClientId;
	}
	list() {
		this.adoptOnlyOne();
		return this.saved().sort((a, b) => a.joinedAt - b.joinedAt);
	}
	find(workspace) {
		return this.list().find((s) => s.workspace === workspace) ?? null;
	}
	save(settings) {
		this.local.write(nameOf(settings.workspace), settings);
	}
	remove(workspace) {
		this.local.remove(nameOf(workspace));
	}
	/** Tells once that the records moved, because conversations of the earlier version no longer find them. */
	takeMoved() {
		const isMoved = this.local.read(MOVED) !== null;
		if (isMoved) this.local.remove(MOVED);
		return isMoved;
	}
	/** Moves the records of a version that knew a single workspace. What that version saved is always the newest. */
	adoptOnlyOne() {
		const only = this.local.read("settings");
		const connection = this.local.read("connection");
		if (!only && !connection) return;
		const workspace = only?.workspace ?? this.saved().find((s) => s.joinedAt === 0)?.workspace;
		if (!workspace) return;
		if (connection) this.local.write(connectionName(workspace), connection);
		if (only) {
			this.save({
				...only,
				clientId: this.firstClientId,
				joinedAt: 0
			});
			this.local.write(MOVED, {});
		}
		this.local.remove("settings");
		this.local.remove("connection");
	}
	saved() {
		return this.local.names(FOLDER).map((name) => this.local.read(name)).filter((s) => s !== null);
	}
};
// src/adapters/slack-session.ts
const RENEW_BEFORE_MS = 6e5;
const connectionSchema = object({
	clientId: string(),
	accessToken: string(),
	refreshToken: string(),
	expiresAt: number(),
	/** The permissions that Slack gave. */
	scopes: array(string()).default([])
});
const grant = object({
	access_token: string(),
	refresh_token: string(),
	expires_in: number(),
	scope: string().default("")
});
const grantAnswer = union([object({ authed_user: grant }).transform((a) => a.authed_user), grant]);
/** Reads the tokens from Slack's answer to a sign-in or a renewal. */
function connectionFrom(clientId, answer) {
	const found = grantAnswer.safeParse(answer);
	if (!found.success) throw new UserError("Slack did not return a renewable connection. Check that token rotation is on in the Slack app.");
	const { access_token: accessToken, refresh_token: refreshToken, expires_in, scope } = found.data;
	return {
		clientId,
		accessToken,
		refreshToken,
		expiresAt: Date.now() + expires_in * 1e3,
		scopes: scope.split(",").filter(Boolean)
	};
}
/** Keeps the user's connection to one Slack workspace protected on this computer and renews it in time. */
var SlackSession = class {
	parts;
	/** The last opened record, so that it is not opened again for every request. */
	opened = null;
	constructor(parts) {
		this.parts = parts;
	}
	async save(connection) {
		const sealed = await this.parts.vault.protect(JSON.stringify(connection));
		this.parts.local.write(this.record, { sealed });
		this.opened = {
			sealed,
			connection
		};
	}
	/** Gives a working token. A token that Slack rejected is replaced. */
	async token(rejected) {
		const isUsable = (c) => c.accessToken !== rejected && c.expiresAt - Date.now() > RENEW_BEFORE_MS;
		const current = await this.open();
		if (isUsable(current)) return current.accessToken;
		return this.parts.local.exclusive(`renewing-${this.parts.workspace}`, async () => {
			const latest = await this.open();
			if (isUsable(latest)) return latest.accessToken;
			const renewed = connectionFrom(latest.clientId, await callSlack({
				site: this.parts.site,
				method: "oauth.v2.access",
				params: {
					client_id: latest.clientId,
					grant_type: "refresh_token",
					refresh_token: latest.refreshToken
				}
			}));
			await this.save(renewed);
			return renewed.accessToken;
		});
	}
	forget() {
		this.parts.local.remove(this.record);
		this.opened = null;
	}
	get record() {
		return connectionName(this.parts.workspace);
	}
	async open() {
		const record = this.parts.local.read(this.record);
		if (!record) throw new UserError("This computer is not connected to Slack. Run the team-sync setup.");
		if (this.opened?.sealed !== record.sealed) this.opened = {
			sealed: record.sealed,
			connection: connectionSchema.parse(JSON.parse(await this.parts.vault.reveal(record.sealed)))
		};
		return this.opened.connection;
	}
};
// src/adapters/join-pages.ts
const escape = (text) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const STYLE = `
  :root { color-scheme: light dark; --page: #f4f5f7; --card: #fff; --text: #1d2129; --soft: #5b6472; --line: #dfe3e8; --main: #1f5fbf; --on-main: #fff; }
  @media (prefers-color-scheme: dark) { :root { --page: #15181d; --card: #1f242b; --text: #eef1f5; --soft: #a9b3c0; --line: #343b45; --main: #8ab6ff; --on-main: #10213d; } }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px; background: var(--page); color: var(--text); font: 17px/1.6 "Segoe UI", Arial, sans-serif; }
  main { width: 100%; max-width: 480px; background: var(--card); border: 1px solid var(--line); border-radius: 14px; padding: 32px; }
  h1 { margin: 0 0 8px; font-size: 26px; line-height: 1.3; }
  p { margin: 0 0 16px; }
  ul { margin: 0 0 24px; padding-inline-start: 22px; }
  li { margin-bottom: 8px; }
  .soft { color: var(--soft); font-size: 15px; margin: 16px 0 0; }
  .button { display: block; padding: 13px 20px; border-radius: 10px; background: var(--main); color: var(--on-main); font-weight: 600; text-align: center; text-decoration: none; }
  .button:hover { filter: brightness(1.08); }
  .button:focus-visible { outline: 3px solid var(--text); outline-offset: 3px; }
  button.button { width: 100%; border: 0; font: inherit; font-weight: 600; cursor: pointer; }
  .quiet { padding: 8px 14px; border: 1px solid var(--line); border-radius: 8px; background: transparent; color: var(--text); font: inherit; font-size: 15px; cursor: pointer; text-decoration: none; display: inline-block; }
  .quiet:hover { border-color: var(--text); }
  .quiet:focus-visible, summary:focus-visible, input:focus-visible { outline: 3px solid var(--main); outline-offset: 2px; }
  h2 { margin: 24px 0 8px; font-size: 18px; }
  .rows { list-style: none; margin: 0 0 16px; padding: 0; }
  .rows > li { margin: 0; padding: 14px 0; border-top: 1px solid var(--line); }
  .row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between; }
  .actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
  .actions + .button { margin-top: 16px; }
  .people .row { flex-wrap: nowrap; min-height: 52px; border-top: 1px solid var(--line); }
  .people .row label { flex: 1; overflow-wrap: anywhere; }
  .people { max-height: 300px; overflow: auto; margin: 0 0 16px; padding: 0; border: 0; }
  .people legend { padding: 0; margin-bottom: 8px; }
  .unseen { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .people label { display: flex; gap: 10px; align-items: center; padding: 9px 4px; cursor: pointer; }
  .people input { width: 18px; height: 18px; accent-color: var(--main); }
  .people .all { border-bottom: 1px solid var(--line); }
  .people small { color: var(--soft); }
  .field { display: block; margin: 0 0 12px; }
  .field input { display: block; width: 100%; margin-top: 4px; padding: 10px 12px; border: 1px solid var(--line); border-radius: 8px; background: transparent; color: var(--text); font: inherit; }
  .group { border-top: 1px solid var(--line); padding: 10px 0; margin: 0; }
  .group > summary { overflow-wrap: anywhere; }
  .note { padding: 12px 16px; border: 1px solid var(--main); border-radius: 10px; margin: 0 0 16px; }
  form { margin: 0; }
  summary { cursor: pointer; }
  details { margin-top: 8px; }
  a { color: var(--main); }
  html:has(.tabs) { scrollbar-gutter: stable; }
  body:has(.tabs) { place-items: start center; }
  main:has(.tabs) { max-width: 860px; display: flex; flex-direction: column; }
  .top { order: -2; min-height: 48px; display: flex; gap: 12px; align-items: center; justify-content: space-between; margin-bottom: 20px; color: var(--soft); font-size: 15px; }
  .leave { position: relative; margin: 0; flex: none; }
  .leave summary { list-style: none; }
  .leave summary::-webkit-details-marker, .project summary::-webkit-details-marker { display: none; }
  .leave > div { position: absolute; z-index: 1; top: calc(100% + 6px); inset-inline-end: 0; width: 260px; padding: 16px; background: var(--card); color: var(--text); border: 1px solid var(--line); border-radius: 10px; box-shadow: 0 8px 24px rgb(0 0 0 / .18); }
  .tabs { order: -1; display: flex; flex-wrap: wrap; gap: 4px; margin: 0 0 24px; border-bottom: 1px solid var(--line); }
  .tabs a { padding: 10px 16px; margin-bottom: -1px; border-bottom: 3px solid transparent; color: var(--soft); text-decoration: none; }
  .tabs a:hover { color: var(--text); }
  .tabs a[aria-current] { border-color: var(--main); color: var(--text); font-weight: 600; }
  .tabs a:focus-visible { outline: 3px solid var(--main); outline-offset: -3px; }
  .steps { margin: 0 0 16px; padding-inline-start: 22px; }
  .steps li { margin-bottom: 16px; }
  .steps .quiet { margin-top: 8px; }
  .home { display: grid; grid-template-columns: minmax(0, 1fr) 280px; gap: 28px; margin-top: 12px; }
  .home aside { position: sticky; top: 24px; align-self: start; padding: 20px; background: var(--page); border: 1px solid var(--line); border-radius: 12px; }
  .home aside h2 { margin: 0 0 12px; }
  .projects { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; }
  .projects > li { margin: 0; }
  .project { margin: 0; border: 1px solid var(--line); border-radius: 12px; }
  .project[open], .project:hover { border-color: var(--main); }
  .project summary { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; padding: 16px 18px; border-radius: 12px; list-style: none; overflow-wrap: anywhere; }
  .project summary strong { font-size: 18px; }
  .project summary small { grid-row: 2; color: var(--soft); font-size: 15px; }
  .project summary::after { content: ""; grid-area: 1 / 2 / 3 / 3; width: 9px; height: 9px; margin-inline: 12px 4px; border: solid var(--soft); border-width: 0 2px 2px 0; transform: rotate(45deg); }
  .project[open] summary::after { transform: rotate(225deg); }
  .project .actions { margin: 0; padding: 0 18px 18px; }
  @media (max-width: 720px) { .home { grid-template-columns: minmax(0, 1fr); } .home aside { position: static; } }
  .say { display: block; padding: 12px 16px; border: 1px solid var(--line); border-radius: 10px; background: var(--page); }`;
const COPY = `const link = document.getElementById('link');
document.getElementById('copy').addEventListener('click', async () => {
  link.select();
  const isCopied = await navigator.clipboard.writeText(link.value).then(() => true, () => false);
  document.getElementById('copied').textContent = isCopied ? 'הקישור הועתק.' : 'הקישור מסומן. להעתקה לוחצים Ctrl+C.';
});`;
/** The only script in the window. The fingerprint lets browsers run it and nothing else. */
const COPY_SCRIPT = `<script>${COPY}<\/script>`;
const COPY_FINGERPRINT = `sha256-${createHash("sha256").update(COPY).digest("base64")}`;
const page = (title, content, heading = title, head = "") => `<!doctype html>
<html lang="he" dir="rtl">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><style>${STYLE}</style>${head}</head>
<body><main><h1>${heading}</h1>${content}</main></body>
</html>`;
const joinPage = (address) => page("הצטרפות לצוות", `
  <p>בלחיצה אחת קלוד יוכל לשלוח ולקבל בשבילך הודעות מהצוות.</p>
  <ul>
    <li>ייפתח דף של Slack. אם צריך, מתחברים שם.</li>
    <li>לוחצים <bdi>Allow</bdi>, וזהו.</li>
  </ul>
  <a class="button" href="${escape(address)}">התחברות ל-Slack</a>
  <p class="soft">ההודעות נשלחות בשמך. התוסף קורא רק ערוצים שהוא פתח, ולא את השיחות הפרטיות שלך ב-Slack. אפשר להתנתק בכל רגע: "תנתק אותי מהצוות".</p>`);
function welcomePage({ name, workspaceName, projectName, isInChannel }) {
	const project = projectName && `<bdi>${escape(projectName)}</bdi>`;
	const next = !project ? "<p>נשאר לחבר את השיחות שלך לפרויקט של הצוות. עושים את זה בחלון \"הצוות שלי\", מקיצור הדרך בשולחן העבודה.</p>" : isInChannel ? `<p>את כבר בצוות של ${project}. אפשר לחזור לקלוד ולכתוב למשל:</p><p class="say">מי עובדת על מה?</p>` : `<p>נשאר צעד אחד: ראש הצוות של ${project} צריכה לצרף אותך. אפשר לבקש ממנה לכתוב לקלוד שלה:</p><p class="say">תוסיפי לצוות את <bdi>${escape(name)}</bdi></p>`;
	const content = `<p>התחברת לסביבת העבודה <bdi>${escape(workspaceName)}</bdi>.</p>${next}<p class="soft">אפשר לסגור את החלון.</p>`;
	return page("ברוכה הבאה", content, `ברוכה הבאה, <bdi>${escape(name)}</bdi>`);
}
const problemPage = (isDeclined) => page(isDeclined ? "החיבור לא אושר" : "החיבור לא הושלם", `
  <p>${isDeclined ? "לא נשמר שום דבר." : "קלוד יסביר מה קרה."} כדי לנסות שוב, חוזרים לקלוד וכותבים:</p>
  <p class="say">תחברי אותי לצוות</p>`);
// src/adapters/slack-sign-in.ts
const openWindowsBrowser = (address) => void execFile("rundll32", ["url.dll,FileProtocolHandler", address], () => {});
function show(response, html) {
	response.writeHead(200, {
		"content-type": "text/html; charset=utf-8",
		"content-security-policy": `default-src 'none'; style-src 'unsafe-inline'; script-src '${COPY_FINGERPRINT}'; frame-ancestors 'none'; base-uri 'none'`,
		"referrer-policy": "same-origin",
		"cache-control": "no-store",
		connection: "close"
	}).end(html);
}
/** Prepares one approval in Slack. No secret of the app is needed. */
function prepareSignIn(site, port, clientId) {
	const redirect = `http://localhost:${port}${RETURN_PATH}`;
	const verifier = randomBytes(48).toString("base64url");
	const state = randomBytes(24).toString("base64url");
	const address = `${site}/oauth/v2/authorize?${new URLSearchParams({
		client_id: clientId,
		scope: "",
		user_scope: SCOPES.join(","),
		redirect_uri: redirect,
		state,
		code_challenge: createHash("sha256").update(verifier).digest("base64url"),
		code_challenge_method: "S256"
	})}`;
	const exchange = async (code) => {
		return connectionFrom(clientId, await callSlack({
			site,
			method: "oauth.v2.access",
			params: {
				client_id: clientId,
				code,
				code_verifier: verifier,
				redirect_uri: redirect,
				grant_type: "authorization_code"
			}
		}));
	};
	return {
		address,
		state,
		exchange
	};
}
/** Guides the person through joining in her own browser. */
function signInToSlack(options) {
	const { site, clientId, complete, port = RETURN_PORT, waitMs = 24e4, openBrowser = openWindowsBrowser } = options;
	const { address, state, exchange } = prepareSignIn(site, port, clientId);
	const finish = async (code) => complete(await exchange(code));
	return new Promise((resolve, reject) => {
		let isAnswered = false;
		const server = createServer((request, response) => {
			const url = new URL(request.url ?? "/", "http://localhost");
			if (url.pathname === "/" && !isAnswered) return show(response, joinPage(address));
			if (url.pathname !== "/slack" || url.searchParams.get("state") !== state || isAnswered) return void response.writeHead(404).end();
			isAnswered = true;
			stop();
			const code = url.searchParams.get("code");
			if (!code) {
				show(response, problemPage(true));
				return reject(new UserError("The connection was not approved in the browser."));
			}
			finish(code).then((welcome) => {
				show(response, welcomePage(welcome));
				resolve(welcome);
			}, (error) => {
				show(response, problemPage(false));
				reject(error);
			});
		});
		const timer = setTimeout(() => {
			stop();
			reject(new UserError("Nobody approved the connection in the browser in time. Run setup again when ready."));
		}, waitMs);
		const stop = () => {
			clearTimeout(timer);
			server.close();
		};
		server.on("error", () => {
			clearTimeout(timer);
			reject(new UserError("A join page is already open on this computer. Finish there, or wait a few minutes and try again."));
		});
		server.listen(port, "localhost", () => openBrowser(`http://localhost:${port}/`));
	});
}
// src/adapters/windows-vault.ts
function run(action, input) {
	if (process.platform !== "win32") throw new UserError("Team sync can keep the Slack connection safely on Windows only.");
	const powershell = path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
	const script = [
		"$ErrorActionPreference = 'Stop'",
		"Add-Type -AssemblyName System.Security",
		"$data = [Convert]::FromBase64String([Console]::In.ReadToEnd().Trim())",
		`$result = [Security.Cryptography.ProtectedData]::${action}($data, $null, 'CurrentUser')`,
		"[Console]::Out.Write([Convert]::ToBase64String($result))"
	].join("; ");
	return new Promise((resolve, reject) => {
		const fail = () => reject(new UserError("The saved Slack connection cannot be opened on this computer. Run the team-sync setup again."));
		const child = spawn(powershell, [
			"-NoProfile",
			"-NonInteractive",
			"-Command",
			script
		], {
			stdio: [
				"pipe",
				"pipe",
				"ignore"
			],
			windowsHide: true
		});
		let output = "";
		child.stdout.on("data", (chunk) => output += chunk.toString("latin1"));
		child.on("error", fail);
		child.on("close", (code) => code === 0 && output ? resolve(output.trim()) : fail());
		child.stdin.on("error", () => {});
		child.stdin.end(input);
	});
}
/** Uses the protection that Windows ties to the signed-in user. */
const windowsVault = {
	protect: async (text) => run("Protect", Buffer.from(text, "utf8").toString("base64")),
	reveal: async (sealed) => Buffer.from(await run("Unprotect", sealed), "base64").toString("utf8")
};
// src/core/consent.ts
const LONGEST = 300;
/** Phrases that approve although one of their words usually holds back. */
const HARMLESS = /אין (?:לי )?(?:שום )?(?:בעיה|הערות)|(?:בלי|ללא) (?:שום )?(?:שינוי|שינויים|הערות)|(?:ואחרי|אחרי|ואחר|אחר) (?:זה|כך) (?=ת)|no problem|no changes|no objections?/gi;
/** Words that refuse, delay, limit or change something. */
const HOLDING = [
	/^[ושה]?(?:לא+|אל|אין|אינ(?:ני|י|נו)|אסור|סטופ|מיותר|ביטול|לבטל|לעצור|סתם|עדיין|טרם)$/,
	/^ו?(?:ת?עזב|ת?שכח|ת?דלג|מבטל|ת?בטל|מסרב|מתנגד|התחרט|ת?פסיק|הפסיק|ת?עצור|ת?עצר)[יוהת]*$/,
	/^ו?(?:רגע|שניה|שנייה|דקה|ת?חכ[יהו]|לחכות|ת?מתינ[יו]|ת?מתין|המתינ[יו]|המתן|להמתין|אחר|אחרי|אח"?כ|מאוחר|בהמשך|בעוד|בערב|בבוקר|בצהריים|הערב|מחר|מחרתיים|בשעה|ביום|בשבוע|קודם|לפני|עד)$/,
	/^ו?(?:אבל|רק|אולי|אם|גם|בלי|ללא|במקום|חוץ|למעט|בתנאי|ברגע|בשינוי|כש.+)$/,
	/^ו?(?:ש?ת|ל)?(?:שנ[יהו]|שנות|תקנ?י?|תקן|חליפי?|חליף|החליף|וסיפי?|וסיף|הוסיף|הוסיפי|ורידי?|וריד|הוריד|הורידי|מחקי?|מחוק|כתבי?|כתוב|ערכי?|ערוך|נסחי?|נסח|קצרי?|קצר|אריכי|שימי?|שים|נסי|נסה)$/,
	/^[ובה]?(?:יותר|פחות|שוב|טעות|טעויות|שגיאה|שגיאת|שגיאות|תיקון|תיקונים|שינוי|שינויים|אבדוק|לבדוק)$/,
	/^ו?(?:מה|מי|למה|מתי|איך|איפה|האם|כמה|איזה|איזו)$/,
	/^(?:no|not|nope|nah|nvm|dont|never|cannot|cant|wont|.+n't|skip|forget|abort|reject|discard|decline|stop|cancel|hang|hold|wait|later|tomorrow|tonight|first|until|before|after|when|unless|if|but|only|except|without|instead|also|maybe)$/,
	/^(?:change|fix|edit|add|remove|replace|rewrite|reword|shorten|shorter|longer|drop|delete|typo|wrong|again|what|why|who|how|where|which)$/
];
/** "Send thanks" asks for another text. */
const SENDING_THANKS = /(?:לשלוח|ת?שלחי?|send)\s+(?:תודה|thanks)/i;
/** Commands, and messages that programs write for Claude. */
const NOT_TYPED = /^\s*\/|[<>[\]{}]|📬|claude session|sent a message|^\s*(?:task|background|agent|command|workflow)\b|\b(?:completed|finished)\b/iu;
/**
* Whether a message that the user wrote after seeing a draft can be an approval, in whatever words.
* This stops the usual ways to refuse, delay, ask or change. Claude, who understands the rest, decides whether it is one.
*/
function mayApprove(message) {
	if (!/\p{L}|👍|👌|✅|🙏|💯/u.test(message) || message.length > LONGEST || /[?؟]/.test(message) || NOT_TYPED.test(message) || SENDING_THANKS.test(message)) return false;
	return !message.toLowerCase().replaceAll("’", "'").replaceAll("״", "\"").replace(HARMLESS, " ").split(/[^\p{L}\p{N}'"]+/u).filter(Boolean).some((word) => HOLDING.some((pattern) => pattern.test(word)));
}
// src/app/approvals.ts
const SHOWN_BEFORE = 120;
const VALID_MS = 864e5;
const WORDS_VALID_MS = 18e5;
const previewOf = (conversation) => `previews/${encodeURIComponent(conversation)}`;
/** Gives the draft that is about to be displayed to the user. Only a displayed draft can be approved in words. */
function display(local, conversation) {
	const preview = local.read(previewOf(conversation));
	if (!preview) return null;
	local.write(previewOf(conversation), {
		...preview,
		isDisplayed: true
	});
	return preview.description;
}
/**
* Takes in what the user wrote. It can approve only what was shown last, and only as her very next message.
* Returns whether it can be an approval. Claude, who understands the words, sends only if it is one.
*/
function hearUser(local, conversation, message) {
	const preview = local.read(previewOf(conversation));
	if (!preview) return false;
	const isApproved = preview.isDisplayed && !preview.isApproved && Date.now() - preview.at < WORDS_VALID_MS && mayApprove(message);
	if (isApproved) local.write(previewOf(conversation), {
		...preview,
		isApproved
	});
	else local.remove(previewOf(conversation));
	return isApproved;
}
const KINDS = {
	message: "הודעה",
	question: "שאלה",
	answer: "תשובה",
	status: "סטטוס",
	task: "משימה",
	notice: "הודעה נעוצה"
};
/** Makes sure that only what the user was shown, and only to the people she was shown, is sent. */
var Approvals = class {
	parts;
	constructor(parts) {
		this.parts = parts;
	}
	/** Describes the exact text and recipients for the user to approve, and remembers that they were shown. */
	async show(draft) {
		const { to, description } = await this.describe(draft);
		this.remember(draft, to);
		return description;
	}
	remember(draft, to) {
		const { local } = this.parts;
		local.write(this.nameOf(draft), {
			to,
			at: Date.now()
		});
		local.prune("approvals");
	}
	async describe(draft) {
		const { project, roster, messenger } = this.parts;
		const before = draft.edits ? await messenger.editable(draft.edits) : null;
		const existing = draft.replyTo ?? draft.edits;
		const to = existing ? await messenger.audienceOf(existing) : await messenger.recipients(draft.to);
		const nameOf = (id) => roster.known().find((m) => m.id === id)?.name ?? id;
		const isPublic = to.includes("all");
		const audience = isPublic ? `כל הצוות: ${roster.known().map((m) => m.name).join(", ")}` : `${to.map(nameOf).join(", ")} (ערוץ פרטי, רק לכן)`;
		const newChannel = !isPublic && draft.channelName ? [`שם הערוץ, אם ייפתח חדש: ${draft.channelName}`] : [];
		if (before !== null) {
			const start = before.replace(/\s+/g, " ").slice(0, SHOWN_BEFORE);
			return {
				to,
				description: [
					`לערוך הודעה שנשלחה ב-Slack? פרויקט ${project.name}`,
					`אל: ${audience}`,
					`היה: ${start}${before.length > SHOWN_BEFORE ? "…" : ""}`,
					`נוסח חדש: ${cleanText(draft.text)}`
				].join("\n")
			};
		}
		return {
			to,
			description: [
				`לשלוח ל-Slack? פרויקט ${project.name}`,
				`אל: ${audience}`,
				...newChannel,
				draft.files ? `קבצים: ${draft.files.map((f) => `${f.name} (${describeSize(f.bytes.length)}, מתוך ${f.folder})`).join(" · ")}` : `סוג: ${KINDS[draft.kind]}`,
				`נוסח: ${cleanText(draft.text) || (draft.files ? "(בלי טקסט)" : "(מחיקת הסטטוס)")}`
			].join("\n")
		};
	}
	/** Prepares a draft that the user can approve in words. This alone never lets anything be sent. */
	async preview(draft, conversation) {
		const { local } = this.parts;
		const { to, description } = await this.describe(draft);
		local.write(previewOf(conversation), {
			proof: this.proofOf(draft, to, description),
			description,
			at: Date.now(),
			isDisplayed: false,
			isApproved: false
		});
		local.prune("previews");
		return description;
	}
	/** Describes a draft that is about to be sent, and tells whether the user already approved exactly this in words. Each approval counts once. */
	async request(draft, conversation) {
		const { local } = this.parts;
		const { to, description } = await this.describe(draft);
		this.remember(draft, to);
		return {
			description,
			isApproved: await local.exclusive(`approving-${encodeURIComponent(conversation)}`, async () => {
				const preview = local.read(previewOf(conversation));
				local.remove(previewOf(conversation));
				return !!preview?.isApproved && Date.now() - preview.at < WORDS_VALID_MS && preview.proof === this.proofOf(draft, to, description);
			})
		};
	}
	proofOf(draft, to, description) {
		return JSON.stringify([
			this.nameOf(draft),
			to,
			description
		]);
	}
	/** Returns the recipients that were shown. Refuses anything that was not shown first. */
	take(draft) {
		const { local } = this.parts;
		const shown = local.read(this.nameOf(draft));
		local.remove(this.nameOf(draft));
		if (!shown || Date.now() - shown.at > VALID_MS) throw new UserError("Nothing was sent, because the user was not asked to approve exactly this content and these recipients. Ask the user to open a new conversation and try again.");
		return shown.to;
	}
	nameOf({ kind, text, to, replyTo, edits, files, channelName }) {
		const content = JSON.stringify([
			this.parts.project.id,
			kind,
			text,
			to,
			replyTo ?? null,
			...(files ?? []).map((f) => [
				f.folder,
				f.name,
				f.fingerprint
			]),
			...channelName ? [{ channelName }] : [],
			...edits ? [{ edits }] : []
		]);
		return `approvals/${createHash("sha256").update(content).digest("hex")}`;
	}
};
// src/app/ports.ts
/** The local folder name for one project in one workspace. */
const scopeOf = (settings, project) => `${settings.workspace}-${encodeURIComponent(project.id)}`;
// src/app/inbox.ts
const RECENT_STATUS_MS = 6048e5;
/** An older change is not news. */
const RECENT_EDIT_MS = 864e5;
/** A message counts again after its text changed. */
const editOf = ({ id, editedAt }) => editedAt !== null && Date.now() - Date.parse(editedAt) < RECENT_EDIT_MS ? `${id}/${editedAt}` : null;
/** Remembers what each conversation has already been shown. */
var Inbox = class {
	messenger;
	local;
	user;
	folder;
	constructor({ messenger, local, settings, project }) {
		this.messenger = messenger;
		this.local = local;
		this.user = settings.user;
		this.folder = `shown/${scopeOf(settings, project)}`;
	}
	/** Returns teammates' messages this conversation has not been shown yet, or that changed since, and marks them as shown. */
	take(sessionId) {
		const messages = this.messenger.messages();
		const name = `${this.folder}/${encodeURIComponent(sessionId)}`;
		const own = this.local.read(name)?.ids;
		const before = own ? new Set(own) : this.shown();
		const isKnown = (key) => key === null || !!before?.has(key);
		const fresh = messages.filter((m) => !isKnown(m.id) || !isKnown(editOf(m)));
		if (!own || fresh.length > 0) {
			this.local.write(name, { ids: [...before ?? [], ...fresh.flatMap((m) => [m.id, editOf(m)]).filter((key) => key !== null)].slice(-2e3) });
			this.local.prune(this.folder);
		}
		const fromOthers = fresh.filter((m) => m.author !== this.user);
		return before ? fromOthers : fromOthers.slice(-10);
	}
	/** Messages shown in any conversation of this project, or null when there was none. */
	shown() {
		const names = this.local.names(this.folder);
		return names.length > 0 ? new Set(names.flatMap((name) => this.local.read(name)?.ids ?? [])) : null;
	}
	overview() {
		const messages = this.messenger.messages();
		const latestStatus = new Map(messages.filter((m) => m.kind === "status").map((m) => [m.author, m]));
		const oldest = Date.now() - RECENT_STATUS_MS;
		return {
			statuses: [...latestStatus.values()].filter((m) => m.text && Date.parse(m.sentAt) > oldest),
			notices: messages.filter((m) => m.kind === "notice").slice(-3)
		};
	}
};
// src/app/links.ts
const NOTHING = {
	conversations: [],
	folders: [],
	claudeProjects: []
};
const RECORD = "connected";
/** Where earlier versions kept the choices, separately for every workspace. */
const EARLIER = "links";
const WORKTREE = /[\\/]\.claude[\\/]worktrees[\\/][^\\/]+$/;
/** Gives every spelling of a folder one form. A work copy that Claude made counts as its original folder. */
function folderKey(folder) {
	const full = path.resolve(folder).replace(WORKTREE, "");
	return process.platform === "win32" ? full.toLowerCase() : full;
}
/** Remembers, on this computer only, which conversations belong to which shared project. */
var ConversationLinks = class {
	local;
	claudeProjectOf;
	constructor(local, claudeProjectOf = () => null) {
		this.local = local;
		this.claudeProjectOf = claudeProjectOf;
	}
	/** The most specific choice wins: the conversation itself, then its Claude project, then its folder. */
	projectOf({ id, folder }) {
		const { conversations, folders, claudeProjects } = this.saved();
		if (id && conversations[id]) return conversations[id];
		const claudeProject = id && Object.keys(claudeProjects).length > 0 ? this.claudeProjectOf(id) : null;
		return claudeProject && claudeProjects[claudeProject] || folders[folderKey(folder)] || null;
	}
	/** The project chosen for a whole folder, with its future conversations. */
	projectOfFolder(folder) {
		return this.saved().folders[folderKey(folder)] ?? null;
	}
	projectOfClaudeProject(id) {
		return this.saved().claudeProjects[id] ?? null;
	}
	projectOfConversation(id) {
		return this.saved().conversations[id] ?? null;
	}
	chosenFor({ id }) {
		const of = (links) => Object.keys(links).filter((key) => links[key].id === id);
		const { conversations, folders, claudeProjects } = this.saved();
		return {
			conversations: of(conversations),
			folders: of(folders),
			claudeProjects: of(claudeProjects)
		};
	}
	/** Makes the chosen ones belong to the project, and disconnects those that were offered and not chosen. */
	choose(project, chosen, offered) {
		const saved = this.saved();
		const update = (links, chosenKeys, offeredKeys) => {
			for (const key of offeredKeys) if (links[key]?.id === project.id) delete links[key];
			for (const key of chosenKeys) links[key] = project;
		};
		update(saved.conversations, chosen.conversations, offered.conversations);
		update(saved.folders, chosen.folders.map(folderKey), offered.folders.map(folderKey));
		update(saved.claudeProjects, chosen.claudeProjects, offered.claudeProjects);
		this.local.write(RECORD, saved);
		for (const name of this.local.names(EARLIER)) this.local.remove(name);
	}
	connect(project, conversation) {
		this.choose(project, {
			...NOTHING,
			...conversation.id ? { conversations: [conversation.id] } : { folders: [conversation.folder] }
		}, NOTHING);
	}
	saved() {
		const none = {
			conversations: {},
			folders: {},
			claudeProjects: {}
		};
		const saved = this.local.read(RECORD);
		if (saved) return saved;
		for (const name of this.local.names(EARLIER)) {
			const workspace = name.slice(6);
			const earlier = this.local.read(name) ?? {};
			for (const kind of [
				"conversations",
				"folders",
				"claudeProjects"
			]) for (const [key, project] of Object.entries(earlier[kind] ?? {})) none[kind][key] = {
				...project,
				workspace
			};
		}
		return none;
	}
};
// src/core/channel.ts
const MAX_PURPOSE = 250;
const MAX_NAME = 50;
const DESCRIPTION = /^team-sync \[([0-9a-f]{24})\] "([^"]+)"(?: leads: ([\w ]+))?$/;
/** A new shared project. Its name is free text, and its id is what ties everything together. */
function newProject(name) {
	const clean = name.replace(/[\p{C}"<>&]+/gu, " ").replace(/\s+/g, " ").trim();
	if (!clean) throw new UserError("The project needs a name.");
	if (clean.length > MAX_NAME) throw new UserError(`The project name is too long. Up to ${MAX_NAME} characters.`);
	return {
		id: randomBytes(12).toString("hex"),
		name: clean
	};
}
/** The channel description, which names the project and lists the appointed leads. */
function describeChannel({ id, name }, leads) {
	const text = `team-sync [${id}] "${name}"${leads.length > 0 ? ` leads: ${leads.join(" ")}` : ""}`;
	if (text.length > MAX_PURPOSE) throw new UserError("There are too many team leads for one project.");
	return text;
}
/** The description of a private channel for some of the project's team. */
const describeRoom = ({ id, name }) => `team-sync private [${id}] "${name}"`;
function projectOf({ purpose }) {
	const [, id, name] = DESCRIPTION.exec(purpose) ?? [];
	return id && name ? {
		id,
		name
	} : null;
}
/** Finds the project's channel. The oldest wins when there are several. */
function channelOf(channels, projectId) {
	return channels.filter((c) => projectOf(c)?.id === projectId).sort((a, b) => a.createdAt - b.createdAt)[0] ?? null;
}
/** The shared projects behind these channels, by name. */
function projectsIn(channels) {
	const oldestFirst = [...channels].sort((a, b) => a.createdAt - b.createdAt).map(projectOf).filter((p) => p !== null);
	return oldestFirst.filter((p, at) => oldestFirst.findIndex((other) => other.id === p.id) === at).sort((a, b) => a.name.localeCompare(b.name, "he"));
}
/** The channel's creator leads. Others lead only when the creator herself listed them. */
function leadsOf({ creator, purpose, purposeSetBy }) {
	const listed = purposeSetBy === creator ? DESCRIPTION.exec(purpose)?.[3]?.split(" ") ?? [] : [];
	return [.../* @__PURE__ */ new Set([creator, ...listed])];
}
const CHANNEL_NAME_LENGTH = 70;
/** Slack allows letters, digits, hyphens and underscores, without capitals. */
const toChannelName = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}_-]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, CHANNEL_NAME_LENGTH);
const channelNameFor = (projectName) => `team-${toChannelName(projectName) || "project"}`;
/** The channel name a person chose, in the form that Slack accepts, or null when she left it empty. */
function chosenChannelName(text) {
	if (!text?.trim()) return null;
	const name = toChannelName(text);
	if (!name) throw new UserError("A channel name needs letters or digits. Ask the user for another one.");
	return name;
}
/** A name for a private channel between a few people. Slack allows up to 80 characters. */
function roomNameFor(start, handles) {
	return [start, ...handles.map((h) => h.toLowerCase().replace(/[^\p{L}\p{N}_-]+/gu, "-"))].join("-").slice(0, CHANNEL_NAME_LENGTH);
}
// src/core/team.ts
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
function findPerson(people, nameOrHandle, missing) {
	const wanted = nameOrHandle.trim().replace(/^@/, "");
	const exact = people.find((p) => same(p.id, wanted)) ?? people.find((p) => same(p.handle, wanted));
	if (exact) return exact;
	const byName = people.filter((p) => same(p.name, wanted));
	if (byName.length === 1) return byName[0];
	if (byName.length > 1) throw new UserError(`More than one person is called "${wanted}". Use the Slack username: ${byName.map((p) => p.handle).join(", ")}.`);
	throw new UserError(missing(wanted));
}
function findMember(members, nameOrHandle) {
	return findPerson(members, nameOrHandle, (wanted) => `No teammate called "${wanted}". Teammates: ${members.map((m) => `${m.name} (${m.handle})`).join(", ") || "none yet"}.`);
}
/** Turns names into ids. Any mention of everyone addresses the whole team. */
function resolveRecipients(members, recipients, sender) {
	if (recipients.some((r) => same(r, "all"))) return ["all"];
	const ids = [...new Set(recipients.map((r) => findMember(members, r).id))].filter((id) => id !== sender);
	if (ids.length === 0) throw new UserError("Choose at least one teammate other than yourself.");
	return ids.sort();
}
function requireLead(members, id, action) {
	if (!members.find((m) => m.id === id)?.isLead) throw new UserError(`Only a team lead can ${action}.`);
}
const EVERYONE_TAGS = /@(?:channel|here|everyone|subteam)(?![\p{L}\p{N}_])/u;
/** The teammates a text tags with @, or an empty list when it tags nobody or everybody. */
function taggedIn(text, members) {
	if (EVERYONE_TAGS.test(text)) return [];
	const names = members.flatMap((member) => [
		member.name,
		member.handle,
		member.id
	].map((name) => ({
		name,
		member
	}))).sort((a, b) => b.name.length - a.name.length);
	const found = /* @__PURE__ */ new Set();
	for (const { index } of text.matchAll(/(?<![A-Za-z0-9_.])@/g)) {
		const rest = text.slice(index + 1);
		const match = names.find(({ name }) => rest.toLowerCase().startsWith(name.toLowerCase()) && !/^[\p{L}\p{N}_]/u.test(rest.slice(name.length)));
		if (match) for (const { member } of names.filter(({ name }) => same(name, match.name))) found.add(member);
	}
	return [...found];
}
// src/app/conversations.ts
const HISTORY_MS = 2592e6;
const FIRST_LIMIT = 500;
const LIMIT = 100;
const THREADS_PER_ROUND = 5;
/** Answers in an older thread could be missed, because only recent messages are checked for new answers. */
const OPEN_THREAD_MS = 12096e5;
const OPEN_THREADS = LIMIT / 2;
/** An edit inside a thread is not visible from outside, so a busy thread is brought again from time to time. */
const BUSY_THREAD_MS = 36e5;
const BRING_AGAIN_MS = 3e5;
const secondsOf = (ts) => Number(ts.split(".")[0]);
function mayHaveEdits({ answers, broughtAt = 0 }) {
	const latest = answers.at(-1);
	return latest !== void 0 && Date.now() - secondsOf(latest.ts) * 1e3 < BUSY_THREAD_MS && Date.now() - broughtAt >= BRING_AGAIN_MS;
}
/** Keeps a local copy of the conversations that belong to one project. */
var Conversations = class {
	context;
	folder;
	constructor(context) {
		this.context = context;
		this.folder = `messages/${scopeOf(context.settings, context.project)}`;
	}
	fetchedAt(conversation) {
		return this.saved(conversation)?.fetchedAt ?? 0;
	}
	/** Everything in the local copy, oldest first. */
	all() {
		return this.context.local.names(this.folder).flatMap((name) => {
			const conversation = name.slice(this.folder.length + 1);
			const { people, entries, threads } = this.saved(conversation);
			return [...new Map([...Object.values(threads).flatMap((t) => t.answers), ...entries].map((e) => [e.ts, e])).values()].map((entry) => ({
				conversation,
				people,
				entry
			}));
		}).sort((a, b) => a.entry.ts < b.entry.ts ? -1 : 1);
	}
	/** Brings what is new, changed or deleted. */
	async update(conversation, people) {
		const { chat, local } = this.context;
		const saved = this.saved(conversation) ?? {
			people,
			fetchedAt: 0,
			entries: [],
			threads: {}
		};
		local.write(this.file(conversation), {
			...saved,
			fetchedAt: Date.now()
		});
		const since = `${Math.floor((Date.now() - HISTORY_MS) / 1e3)}.000000`;
		const { entries, hasMore } = await chat.history(conversation, {
			since,
			limit: saved.entries.length > 0 ? LIMIT : FIRST_LIMIT
		});
		const oldest = entries.reduce((min, e) => e.ts < min ? e.ts : min, hasMore ? "9" : since);
		const kept = [...hasMore ? saved.entries.filter((e) => e.ts < oldest && e.ts > since) : [], ...entries];
		const threads = await this.bringThreads(conversation, kept, saved.threads);
		local.write(this.file(conversation), {
			people,
			fetchedAt: Date.now(),
			entries: kept,
			threads
		});
		local.prune(this.folder);
	}
	/** Whether everyone will still notice a new answer in the thread of this message. */
	isOpenThread(conversation, ts) {
		return (this.saved(conversation)?.entries.filter((e) => e.threadTs === null && e.ts > ts).length ?? 0) < OPEN_THREADS && Date.now() - secondsOf(ts) * 1e3 < OPEN_THREAD_MS;
	}
	add(conversation, people, entry) {
		const saved = this.saved(conversation) ?? {
			people,
			fetchedAt: 0,
			entries: [],
			threads: {}
		};
		this.context.local.write(this.file(conversation), {
			...saved,
			entries: [...saved.entries, entry]
		});
	}
	drop(conversation, ts) {
		this.change(conversation, (entries) => entries.filter((e) => e.ts !== ts));
	}
	replace(conversation, entry) {
		this.change(conversation, (entries) => entries.map((e) => e.ts === entry.ts ? entry : e));
	}
	change(conversation, changed) {
		const saved = this.saved(conversation);
		if (!saved) return;
		const threads = Object.fromEntries(Object.entries(saved.threads).map(([root, t]) => [root, {
			...t,
			answers: changed(t.answers)
		}]));
		this.context.local.write(this.file(conversation), {
			...saved,
			entries: changed(saved.entries),
			threads
		});
	}
	/** Removes conversations that no longer belong to the team from the local copy. */
	keepOnly(conversations) {
		for (const name of this.context.local.names(this.folder)) if (!conversations.includes(name.slice(this.folder.length + 1))) this.context.local.remove(name);
	}
	async bringThreads(conversation, entries, known) {
		const threads = {};
		const changed = [];
		const again = [];
		for (const entry of entries.filter((e) => e.thread)) {
			const thread = known[entry.ts];
			if (thread) threads[entry.ts] = thread;
			if (thread?.state !== entry.thread) changed.push(entry);
			else if (mayHaveEdits(thread)) again.push(entry);
		}
		for (const { ts, thread } of [...changed.reverse(), ...again.reverse()].slice(0, THREADS_PER_ROUND)) threads[ts] = {
			state: thread,
			answers: await this.context.chat.thread(conversation, ts),
			broughtAt: Date.now()
		};
		return threads;
	}
	saved(conversation) {
		return this.context.local.read(this.file(conversation));
	}
	file(conversation) {
		return `${this.folder}/${conversation}`;
	}
};
// src/app/rooms.ts
const isMarked = (mark) => (c) => c.purpose === mark && c.purposeSetBy === c.creator;
/** The person's rooms of one kind, oldest first, with the people who are in them now. */
async function findRooms(chat, { mark }) {
	const marked = (await chat.myChannels()).filter(isMarked(mark)).sort((a, b) => a.createdAt - b.createdAt);
	return Promise.all(marked.map(async ({ id }) => ({
		id,
		people: (await chat.memberIds(id)).sort()
	})));
}
/** Finds the room with exactly these people, or opens one. A chosen name is only for a new one. Anyone in a room can add others, so it is checked every time. */
async function openRoom(chat, kind, user, others, chosenName = null) {
	const people = [.../* @__PURE__ */ new Set([...others, user])].sort();
	const existing = (await findRooms(chat, kind)).find((room) => room.people.join() === people.join());
	if (existing) return existing;
	const everyone = await chat.people();
	const handles = people.map((id) => everyone.find((p) => p.id === id)?.handle ?? id);
	const { id } = await chat.createChannel(chosenName ?? roomNameFor(kind.name, handles), chosenName !== null);
	await chat.setPurpose(id, kind.mark);
	await chat.addToChannel(id, people.filter((p) => p !== user));
	return {
		id,
		people
	};
}
// src/app/messenger.ts
const LEAD_KINDS = ["task", "notice"];
const MAX_NAMED = 8;
const ROOMS_FRESH_MS = 6e4;
const idOf = ({ conversation, entry }) => `${conversation}-${entry.ts}`;
/** Sends and reads the messages of one project. */
var Messenger = class {
	context;
	conversations;
	roomsName;
	constructor(context) {
		this.context = context;
		this.conversations = new Conversations(context);
		this.roomsName = `rooms/${scopeOf(context.settings, context.project)}`;
	}
	/** Turns names into the ids of teammates, looking again when a name is not known yet. */
	async recipients(names) {
		const { roster, settings } = this.context;
		try {
			return resolveRecipients(await roster.members(), names, settings.user);
		} catch {
			return resolveRecipients(await roster.refresh(), names, settings.user);
		}
	}
	/** The people who would see an answer to this message. */
	async audienceOf(id) {
		const { people } = await this.find(id);
		return people ? people.filter((p) => p !== this.context.settings.user) : ["all"];
	}
	async send(kind, recipients, text, channelName = null) {
		const { roster, settings } = this.context;
		if (LEAD_KINDS.includes(kind)) requireLead(await roster.refresh(), settings.user, kind === "task" ? "assign tasks" : "pin a notice");
		const to = await this.recipients(recipients);
		const checked = this.check(text);
		if (isForEveryone(to)) return this.post(kind, {
			id: await roster.channelId(),
			people: null
		}, checked);
		return this.post(kind, await this.openRoom(to, channelName), checked);
	}
	/** Sends files, with or without a text, as one message. */
	async sendFiles(recipients, text, files, channelName = null) {
		const to = await this.recipients(recipients);
		const { id, people } = isForEveryone(to) ? {
			id: await this.context.roster.channelId(),
			people: null
		} : await this.openRoom(to, channelName);
		await this.context.chat.share(id, {
			text: cleanText(text) && this.check(text),
			files
		});
		await this.conversations.update(id, people).catch(() => {});
	}
	async filesOf(id) {
		return (await this.find(id)).entry.files ?? [];
	}
	/**
	* Answers where the original was written: privately when it was private, and to everyone otherwise.
	* The answer goes into the thread of the original, or is a new message when that thread is old.
	*/
	async reply(id, text) {
		const { conversation, people, entry } = await this.find(id);
		await this.checkPeople(conversation, people);
		const threadTs = entry.threadTs ?? entry.ts;
		const isOpen = this.conversations.isOpenThread(conversation, threadTs);
		return this.post("answer", {
			id: conversation,
			people
		}, this.check(text), {
			replyTo: id,
			...isOpen && { threadTs }
		});
	}
	/** The current text of the person's own message, if it can be edited. */
	async editable(id) {
		const located = await this.find(id);
		const { entry } = located;
		if (entry.author !== this.context.settings.user) throw new UserError("Only the author can edit a message. This one was written by someone else.");
		if (entry.details?.kind === "status") throw new UserError("A status is changed with set_status.");
		if (entry.files?.length) throw new UserError("A message with files cannot be edited here. The user can edit it in Slack, or delete it and send it again.");
		return this.describe(located, this.context.roster.known()).text;
	}
	/** Changes the text of the person's own message. Its kind and recipients stay. */
	async edit(id, rawText) {
		await this.editable(id);
		const located = await this.find(id);
		const { conversation, people, entry } = located;
		const { chat, project, roster } = this.context;
		await this.checkPeople(conversation, people);
		const { details } = entry;
		const text = details?.project === project.id ? addLabel(this.check(rawText), details.kind, people && project.name) : this.check(rawText);
		const changed = {
			...entry,
			text,
			editedAt: await chat.edit(conversation, entry.ts, text)
		};
		this.conversations.replace(conversation, changed);
		return this.describe({
			...located,
			entry: changed
		}, roster.known());
	}
	/** An empty text clears the status. */
	async setStatus(rawText) {
		const isCleared = cleanText(rawText) === "";
		const channel = {
			id: await this.context.roster.channelId(),
			people: null
		};
		await this.post("status", channel, isCleared ? "—" : this.check(rawText), { isCleared });
	}
	async remove(id) {
		const { conversation, entry } = await this.find(id);
		const { chat, roster, settings } = this.context;
		if (entry.author !== settings.user) requireLead(await roster.refresh(), settings.user, "delete a teammate's message");
		await chat.remove(conversation, entry.ts);
		this.conversations.drop(conversation, entry.ts);
	}
	/** Brings news from the project's channel and from its private channels. No other channel is ever read. */
	async sync({ olderThanMs = 0, rooms: limit = 1e400 } = {}) {
		const channel = await this.context.roster.channelId();
		const isDue = (id) => Date.now() - this.conversations.fetchedAt(id) >= olderThanMs;
		if (isDue(channel)) await this.conversations.update(channel, null);
		const rooms = await this.teamRooms(limit === 1e400 ? olderThanMs : ROOMS_FRESH_MS);
		this.conversations.keepOnly([channel, ...rooms.map((r) => r.id)]);
		const waiting = rooms.filter((r) => isDue(r.id)).sort((a, b) => this.conversations.fetchedAt(a.id) - this.conversations.fetchedAt(b.id));
		for (const { id, people } of waiting.slice(0, limit)) await this.conversations.update(id, people);
	}
	/** Everything this person may see in this project, oldest first, from the local copy. */
	messages() {
		const members = this.context.roster.known();
		const all = this.conversations.all();
		const authors = new Map(all.map((l) => [idOf(l), l.entry.author]));
		return all.map((located) => this.describe(located, members, authors));
	}
	async find(id) {
		const known = () => this.conversations.all().find((l) => idOf(l) === id);
		if (!known()) await this.sync();
		const found = known();
		if (!found) throw new UserError(`There is no message ${id} in this project.`);
		return found;
	}
	/** Refuses to write in a private channel that other people joined or left since the user was shown who is there. */
	async checkPeople(conversation, people) {
		if (!people || (await this.context.chat.memberIds(conversation)).sort().join() === people.join()) return;
		await this.sync();
		throw new UserError("Nothing was sent, because the people in this private channel have changed. Show the user who is in it now and ask again.");
	}
	check(rawText) {
		const text = cleanText(rawText);
		if (!text) throw new UserError("The message is empty.");
		if (text.length > 4e3) throw new UserError(`The message is too long (${text.length} characters, up to ${MAX_TEXT} allowed).`);
		return text;
	}
	async post(kind, { id, people }, text, { threadTs, replyTo, isCleared } = {}) {
		const { chat, project, roster } = this.context;
		const details = {
			v: 1,
			kind,
			project: project.id,
			...replyTo && { replyTo },
			...isCleared && { isCleared }
		};
		const entry = await chat.post(id, {
			text: addLabel(text, kind, people && project.name),
			details,
			...threadTs && { threadTs }
		});
		this.conversations.add(id, people, entry);
		return this.describe({
			conversation: id,
			people,
			entry
		}, roster.known());
	}
	describe(located, members, authors = /* @__PURE__ */ new Map()) {
		const { conversation, people, entry } = located;
		const details = entry.details?.project === this.context.project.id ? entry.details : null;
		const author = members.find((m) => m.id === entry.author);
		const kind = details?.kind ?? (entry.threadTs ? "answer" : "message");
		const names = (text) => text.replace(/@([UW][A-Z0-9]+)/g, (all, id) => {
			const mentioned = members.find((m) => m.id === id);
			return mentioned ? `@${mentioned.name}` : all;
		});
		const text = details?.isCleared ? "" : names(details ? removeLabel(entry.text) : entry.text);
		const tagged = taggedIn(entry.text, members).map((m) => m.id).filter((id) => id !== entry.author);
		const replyTo = details?.replyTo ?? (entry.threadTs && `${conversation}-${entry.threadTs}`);
		const { user } = this.context.settings;
		const isAddressed = people !== null && kind === "task" || replyTo !== null && authors.get(replyTo) === user;
		const calledUpon = tagged.filter((id) => !people || people.includes(id));
		return {
			id: idOf(located),
			kind: LEAD_KINDS.includes(kind) && !author?.isLead ? "message" : kind,
			author: entry.author,
			authorName: author?.name ?? entry.author,
			to: people ? people.filter((id) => id !== entry.author) : ["all"],
			replyTo,
			sentAt: (/* @__PURE__ */ new Date(secondsOf(entry.ts) * 1e3)).toISOString(),
			editedAt: entry.editedAt ? (/* @__PURE__ */ new Date(Number(entry.editedAt) * 1e3)).toISOString() : null,
			text,
			isPrivate: people !== null,
			tagged,
			isForOthers: calledUpon.length > 0 && !calledUpon.includes(user) && !isAddressed,
			files: entry.files ?? []
		};
	}
	get roomKind() {
		const { project } = this.context;
		return {
			mark: describeRoom(project),
			name: channelNameFor(project.name)
		};
	}
	async openRoom(to, channelName) {
		if (to.length > MAX_NAMED) throw new UserError(`A private message can go to up to ${MAX_NAMED} people. Write to everyone instead.`);
		const { chat, local, settings } = this.context;
		const room = await openRoom(chat, this.roomKind, settings.user, to, channelName);
		const saved = local.read(this.roomsName) ?? {
			fetchedAt: 0,
			list: []
		};
		if (!saved.list.some((r) => r.id === room.id)) local.write(this.roomsName, {
			...saved,
			list: [...saved.list, room]
		});
		return room;
	}
	/** Private channels of this project in which every person is on the team. */
	async teamRooms(freshMs) {
		const { chat, local, roster } = this.context;
		const saved = local.read(this.roomsName);
		const isFresh = saved && Date.now() - saved.fetchedAt < freshMs;
		const list = isFresh ? saved.list : await findRooms(chat, this.roomKind);
		if (!isFresh) local.write(this.roomsName, {
			fetchedAt: Date.now(),
			list
		});
		const team = roster.known().map((m) => m.id);
		return list.filter(({ people }) => people.length > 1 && people.every((id) => team.includes(id)));
	}
};
// src/app/roster.ts
const FRESH_MS = 3e5;
const NAMES_FRESH_MS = 864e5;
/** Knows the project's channel, who is in it and who leads. */
var Roster = class {
	context;
	name;
	constructor(context) {
		this.context = context;
		this.name = `teams/${scopeOf(context.settings, context.project)}`;
	}
	/** Members as last seen, without contacting the chat service. */
	known() {
		return this.snapshot()?.members ?? [];
	}
	/** The person who opened the project's channel, as last seen. */
	opener() {
		return this.snapshot()?.channel.creator ?? "";
	}
	async members() {
		const snapshot = this.snapshot();
		return snapshot && Date.now() - snapshot.fetchedAt < FRESH_MS ? snapshot.members : this.refresh();
	}
	async channelId() {
		await this.members();
		return this.snapshot().channel.id;
	}
	async refresh() {
		const { chat, local } = this.context;
		const channel = await this.locate();
		const snapshot = this.snapshot();
		const areNamesFresh = !!snapshot && Date.now() - snapshot.namesFetchedAt < NAMES_FRESH_MS;
		const known = new Map(areNamesFresh ? snapshot.members.map((m) => [m.id, m]) : []);
		const people = await Promise.all((await chat.memberIds(channel.id)).map(async (id) => known.get(id) ?? chat.person(id)));
		const leads = leadsOf(channel);
		const members = people.filter((p) => p !== null).map(({ id, handle, name }) => ({
			id,
			handle,
			name,
			isLead: leads.includes(id)
		}));
		local.write(this.name, {
			channel,
			members,
			fetchedAt: Date.now(),
			namesFetchedAt: areNamesFresh ? snapshot.namesFetchedAt : Date.now()
		});
		return members;
	}
	/** Opens the project's channel. The person who opens it leads the team. */
	async open(chosenName = null) {
		const { chat, project } = this.context;
		if (projectsIn(await chat.myChannels()).some((p) => p.id === project.id || p.name === project.name)) throw new UserError("PROJECT_EXISTS");
		const channel = await chat.createChannel(chosenName ?? channelNameFor(project.name), chosenName !== null);
		await chat.setPurpose(channel.id, describeChannel(project, []));
		return this.refresh();
	}
	async setLead(nameOrHandle, isLead) {
		const { chat, settings, project } = this.context;
		const members = await this.refresh();
		const { channel } = this.snapshot();
		if (channel.creator !== settings.user) throw new UserError("Only the person who opened the project channel can change roles.");
		const member = findMember(members, nameOrHandle);
		if (member.id === channel.creator) throw new UserError("The person who opened the project channel always stays a team lead.");
		const others = leadsOf(channel).filter((id) => id !== channel.creator && id !== member.id);
		await chat.setPurpose(channel.id, describeChannel(project, isLead ? [...others, member.id] : others));
		await this.refresh();
		return {
			...member,
			isLead
		};
	}
	async invite(nameOrHandle) {
		const { chat, settings } = this.context;
		const members = await this.refresh();
		requireLead(members, settings.user, "add teammates");
		const person = findPerson(await chat.people(), nameOrHandle, (wanted) => `Nobody called "${wanted}" is in the Slack workspace. Invite them to the workspace in Slack first.`);
		if (members.some((m) => m.id === person.id)) throw new UserError(`${person.name} is already on the team.`);
		await chat.addToChannel(this.snapshot().channel.id, [person.id]);
		await this.refresh();
		return person;
	}
	async dismiss(nameOrHandle) {
		const { chat, settings } = this.context;
		const members = await this.refresh();
		requireLead(members, settings.user, "remove teammates");
		const { channel } = this.snapshot();
		const member = findMember(members, nameOrHandle);
		if (member.id === settings.user) throw new UserError("You cannot remove yourself from the team.");
		if (member.id === channel.creator) throw new UserError("The person who opened the project channel cannot be removed.");
		if (member.isLead && channel.creator === settings.user) await this.setLead(member.id, false);
		await chat.removeFromChannel(channel.id, member.id);
		await this.refresh();
		return member;
	}
	/** Keeps using the channel found first, so that a look-alike cannot take its place. */
	async locate() {
		const { chat, local, project } = this.context;
		const known = this.snapshot()?.channel.id;
		if (known) {
			try {
				if ((await chat.memberIds(known)).includes(this.context.settings.user)) return await chat.channel(known);
			} catch (error) {
				if (!(error instanceof ChatError && ["channel_not_found", "not_in_channel"].includes(error.code))) throw error;
			}
			local.remove(this.name);
		}
		const found = channelOf(await chat.myChannels(), project.id);
		if (!found) throw new UserError("You are not in the team of this project anymore. Ask the team lead to add you.");
		return found;
	}
	snapshot() {
		return this.context.local.read(this.name);
	}
};
// src/entry/compose.ts
const LOCAL_TEST_SITE = /^http:\/\/127\.0\.0\.1:\d+$/;
const local = new FileStore();
const downloads = new DownloadFolder(path.join(defaultFolder(), "files"));
const workspaces = new Workspaces(local, CLIENT_ID);
const links = new ConversationLinks(local, claudeProjectOf);
const installer = new ClaudeInstaller({
	plugin: path.resolve(import.meta.dirname, ".."),
	copy: path.join(defaultFolder(), "app"),
	repository: process.env.TEAM_SYNC_TEST_SITE ? null : REPOSITORY
});
const testSite = LOCAL_TEST_SITE.test(process.env.TEAM_SYNC_TEST_SITE ?? "") ? process.env.TEAM_SYNC_TEST_SITE : null;
const site = testSite ?? "https://slack.com";
const sessions = /* @__PURE__ */ new Map();
function sessionOf(workspace) {
	const session = sessions.get(workspace) ?? new SlackSession({
		local,
		vault: windowsVault,
		site,
		workspace
	});
	sessions.set(workspace, session);
	return session;
}
/** In tests, stands in for a person who presses the button on the join page and approves. */
async function approveInTest(address) {
	const page = await (await fetch(address)).text();
	const link = /class="button" href="([^"]+)"/.exec(page)[1].replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
	await fetch(`${link}&test_user=${process.env.TEAM_SYNC_TEST_USER}`);
}
const testBrowser = testSite && {
	port: Number(process.env.TEAM_SYNC_TEST_PORT),
	openBrowser: (address) => void approveInTest(address)
};
const folder = () => process.env.CLAUDE_PROJECT_DIR || process.cwd();
/** Notes which conversation a running Claude Code shows, because clearing one starts another in the same program. */
function noteConversation(id) {
	local.write(`running/${process.ppid}`, {
		id,
		at: Date.now()
	});
	local.prune("running");
}
/** The conversation that started this program. */
function currentConversation() {
	const startedAt = Date.now() - process.uptime() * 1e3;
	const noted = local.read(`running/${process.ppid}`);
	return {
		id: noted && noted.at > startedAt ? noted.id : process.env.CLAUDE_CODE_SESSION_ID ?? null,
		folder: folder()
	};
}
const openChat = ({ workspace }, timeoutMs) => new SlackChat({
	session: sessionOf(workspace),
	local,
	site,
	workspace,
	...timeoutMs && { timeoutMs }
});
/** Saves an approved connection and learns which workspace it is for and who the person is there. */
async function remember(connection, windowsNotifications = false) {
	const chat = new SlackChat({
		session: { token: async () => connection.accessToken },
		local,
		site,
		workspace: "joining"
	});
	const { user, workspace, workspaceName } = await chat.whoAmI();
	const settings = {
		workspace,
		workspaceName,
		user,
		windowsNotifications,
		clientId: connection.clientId,
		joinedAt: workspaces.find(workspace)?.joinedAt ?? Date.now(),
		name: (await chat.person(user))?.name ?? user,
		permissions: {
			asked: SCOPES,
			given: connection.scopes
		}
	};
	await sessionOf(workspace).save(connection);
	workspaces.save(settings);
	return settings;
}
/** Opens the join page of the first workspace and remembers the connection once the person approves. */
function joinTeam(windowsNotifications) {
	return signInToSlack({
		site,
		clientId: CLIENT_ID,
		...testBrowser,
		complete: async (connection) => {
			const { name, workspaceName } = await remember(connection, windowsNotifications);
			const team = await openTeam(currentConversation());
			const isInChannel = await (team.channel?.roster.refresh() ?? Promise.reject(new UserError(""))).then(() => true, () => false);
			return {
				name,
				workspaceName,
				projectName: team.channel?.project.name ?? null,
				isInChannel
			};
		}
	});
}
/** Ends the connection to one workspace in Slack and removes it from this computer. */
async function leaveSlack(settings) {
	const isEndedInSlack = await openChat(settings).signOut().then(() => true, () => false);
	sessionOf(settings.workspace).forget();
	workspaces.remove(settings.workspace);
	return {
		workspace: settings.workspaceName,
		isEndedInSlack
	};
}
function openProject(settings, project, timeoutMs) {
	const context = {
		chat: openChat(settings, timeoutMs),
		local,
		settings,
		project
	};
	const roster = new Roster(context);
	const messenger = new Messenger({
		...context,
		roster
	});
	return {
		settings,
		chat: context.chat,
		project,
		roster,
		messenger,
		inbox: new Inbox({
			messenger,
			local,
			settings,
			project
		}),
		approvals: new Approvals({
			local,
			project,
			roster,
			messenger
		})
	};
}
/** Connects the parts for one conversation, or returns null before setup. */
async function openTeam(conversation, timeoutMs) {
	const all = workspaces.list();
	if (all.length === 0) return null;
	const project = links.projectOf(conversation);
	const settings = all.find((s) => s.workspace === project?.workspace);
	return {
		workspaces: all,
		channel: project && settings ? openProject(settings, project, timeoutMs) : null
	};
}
export { CLIENT_ID, COPY_SCRIPT, ChatError, NEW_APP_PAGE, RETURN_PATH, RETURN_PORT, UserError, ZodISODateTime, _enum, _isoDateTime, _null, addLabel, any, array, boolean, chosenChannelName, claudeProjectIn, clone, currentConversation, describeSize, discriminatedUnion, display, downloads, escape, folderKey, hearUser, installer, intersection, isClientId, isImage, joinTeam, lazy, leaveSlack, links, literal, local, looseObject, newProject, noteConversation, number, object, openChat, openProject, openRoom, openTeam, openWindowsBrowser, optional, page, prepareSignIn, preprocess, projectsIn, readAttachment, record, recordsFolder, remember, safeParse, show, site, string, testBrowser, toJSONSchema, union, unknown, workspaces };
