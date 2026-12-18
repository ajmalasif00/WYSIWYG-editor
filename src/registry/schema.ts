/**
 * A tiny typed argument schema. Commands declare their arguments once; TypeScript infers
 * the argument type, `validate` checks values at runtime (for AI calls), and
 * `toJsonSchema` describes them to a model as a tool definition.
 */

type Base<T> = { readonly _t?: T; description?: string; optional?: boolean };
export type StringSchema = Base<string> & {
  kind: "string";
  maxLength?: number;
  format?: "url" | "date";
};
export type NumberSchema = Base<number> & {
  kind: "number";
  min?: number;
  max?: number;
  integer?: boolean;
};
export type BooleanSchema = Base<boolean> & { kind: "boolean" };
export type EnumSchema<V extends string> = Base<V> & { kind: "enum"; values: readonly V[] };
export type NullableSchema<S extends AnySchema> = Base<Infer<S> | null> & {
  kind: "nullable";
  inner: S;
};
export type ObjectSchema<P extends Record<string, AnySchema>> = Base<InferObject<P>> & {
  kind: "object";
  props: P;
};

export type AnySchema =
  | StringSchema
  | NumberSchema
  | BooleanSchema
  | EnumSchema<string>
  | NullableSchema<any> // eslint-disable-line @typescript-eslint/no-explicit-any
  | ObjectSchema<any>; // eslint-disable-line @typescript-eslint/no-explicit-any

export type Infer<S> = S extends Base<infer T> ? T : never;
type OptionalKeys<P> = { [K in keyof P]: P[K] extends { optional: true } ? K : never }[keyof P];
type InferObject<P extends Record<string, AnySchema>> = {
  [K in Exclude<keyof P, OptionalKeys<P>>]: Infer<P[K]>;
} & {
  [K in OptionalKeys<P>]?: Infer<P[K]>;
};

type Opt = { description?: string };
export const s = {
  string: (o: Opt & { maxLength?: number; format?: "url" | "date" } = {}): StringSchema => ({
    kind: "string",
    ...o,
  }),
  number: (o: Opt & { min?: number; max?: number; integer?: boolean } = {}): NumberSchema => ({
    kind: "number",
    ...o,
  }),
  boolean: (o: Opt = {}): BooleanSchema => ({ kind: "boolean", ...o }),
  enum: <V extends string>(values: readonly V[], o: Opt = {}): EnumSchema<V> => ({
    kind: "enum",
    values,
    ...o,
  }),
  nullable: <S extends AnySchema>(inner: S, o: Opt = {}): NullableSchema<S> => ({
    kind: "nullable",
    inner,
    ...o,
  }),
  optional: <S extends AnySchema>(inner: S): S & { optional: true } => ({
    ...inner,
    optional: true,
  }),
  object: <P extends Record<string, AnySchema>>(props: P, o: Opt = {}): ObjectSchema<P> => ({
    kind: "object",
    props,
    ...o,
  }),
};

export type ValidationResult = { ok: true } | { ok: false; error: string };

export function validate(schema: AnySchema, value: unknown, path = "args"): ValidationResult {
  const fail = (msg: string): ValidationResult => ({ ok: false, error: `${path}: ${msg}` });
  switch (schema.kind) {
    case "string":
      if (typeof value !== "string") return fail("expected a string");
      if (schema.maxLength && value.length > schema.maxLength)
        return fail(`longer than ${schema.maxLength}`);
      if (schema.format === "url" && !/^(https?:|mailto:|tel:|data:|blob:|\/|#)/i.test(value))
        return fail("expected a URL");
      if (schema.format === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(value))
        return fail("expected yyyy-mm-dd");
      return { ok: true };
    case "number":
      if (typeof value !== "number" || Number.isNaN(value)) return fail("expected a number");
      if (schema.integer && !Number.isInteger(value)) return fail("expected an integer");
      if (schema.min != null && value < schema.min) return fail(`below ${schema.min}`);
      if (schema.max != null && value > schema.max) return fail(`above ${schema.max}`);
      return { ok: true };
    case "boolean":
      return typeof value === "boolean" ? { ok: true } : fail("expected a boolean");
    case "enum":
      return schema.values.includes(value as string)
        ? { ok: true }
        : fail(`expected one of ${schema.values.join(", ")}`);
    case "nullable":
      return value === null ? { ok: true } : validate(schema.inner, value, path);
    case "object": {
      if (typeof value !== "object" || value === null || Array.isArray(value))
        return fail("expected an object");
      const obj = value as Record<string, unknown>;
      for (const key of Object.keys(obj))
        if (!(key in schema.props)) return fail(`unknown key "${key}"`);
      for (const [key, sub] of Object.entries(schema.props) as [string, AnySchema][]) {
        if (obj[key] === undefined) {
          if (sub.optional) continue;
          return fail(`missing "${key}"`);
        }
        const r = validate(sub, obj[key], `${path}.${key}`);
        if (!r.ok) return r;
      }
      return { ok: true };
    }
  }
}

export type JsonSchema = Record<string, unknown>;

export function toJsonSchema(schema: AnySchema): JsonSchema {
  const d = schema.description ? { description: schema.description } : {};
  switch (schema.kind) {
    case "string":
      return {
        type: "string",
        ...d,
        ...(schema.maxLength ? { maxLength: schema.maxLength } : {}),
        ...(schema.format === "date" ? { format: "date" } : {}),
        ...(schema.format === "url" ? { format: "uri" } : {}),
      };
    case "number":
      return {
        type: schema.integer ? "integer" : "number",
        ...d,
        ...(schema.min != null ? { minimum: schema.min } : {}),
        ...(schema.max != null ? { maximum: schema.max } : {}),
      };
    case "boolean":
      return { type: "boolean", ...d };
    case "enum":
      return { type: "string", enum: [...schema.values], ...d };
    case "nullable": {
      const inner = toJsonSchema(schema.inner);
      return { anyOf: [inner, { type: "null" }], ...d };
    }
    case "object":
      return {
        type: "object",
        ...d,
        properties: Object.fromEntries(
          Object.entries(schema.props).map(([k, v]) => [k, toJsonSchema(v as AnySchema)]),
        ),
        required: Object.entries(schema.props)
          .filter(([, v]) => !(v as AnySchema).optional)
          .map(([k]) => k),
        additionalProperties: false,
      };
  }
}
