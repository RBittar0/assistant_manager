import type {
  ZodArray,
  ZodEnum,
  ZodNullable,
  ZodObject,
  ZodOptional,
  ZodString,
  ZodTypeAny,
} from "zod";
import type { ToolField } from "../types/tool.js";

function unwrap(schema: ZodTypeAny): ZodTypeAny {
  if (schema._def.typeName === "ZodOptional") {
    return unwrap((schema as ZodOptional<ZodTypeAny>).unwrap());
  }
  if (schema._def.typeName === "ZodNullable") {
    return unwrap((schema as ZodNullable<ZodTypeAny>).unwrap());
  }
  if (schema._def.typeName === "ZodDefault") {
    return unwrap(schema._def.innerType as ZodTypeAny);
  }
  return schema;
}

function fieldType(schema: ZodTypeAny): string {
  const inner = unwrap(schema);
  const typeName = inner._def.typeName;

  if (typeName === "ZodString") return "string";
  if (typeName === "ZodNumber") return "number";
  if (typeName === "ZodBoolean") return "boolean";
  if (typeName === "ZodEnum") {
    return `enum(${(inner as ZodEnum<[string, ...string[]]>)._def.values.join("|")})`;
  }
  if (typeName === "ZodArray") {
    const element = (inner as ZodArray<ZodTypeAny>).element;
    return `array<${fieldType(element)}>`;
  }
  if (typeName === "ZodObject") return "object";
  return "unknown";
}

function enumValues(schema: ZodTypeAny): string[] | undefined {
  const inner = unwrap(schema);
  if (inner._def.typeName !== "ZodEnum") return undefined;
  return [...(inner as ZodEnum<[string, ...string[]]>)._def.values];
}

function isRequired(schema: ZodTypeAny): boolean {
  return (
    schema._def.typeName !== "ZodOptional" &&
    schema._def.typeName !== "ZodDefault"
  );
}

export function extractFieldsFromSchema(schema: ZodTypeAny): ToolField[] {
  const inner = unwrap(schema);
  if (inner._def.typeName !== "ZodObject") return [];

  const shape = (inner as ZodObject<Record<string, ZodTypeAny>>).shape;
  return Object.entries(shape).map(([name, fieldSchema]) => {
    const description = (fieldSchema as ZodString)._def?.description;
    return {
      name,
      type: fieldType(fieldSchema),
      required: isRequired(fieldSchema),
      description,
      enumValues: enumValues(fieldSchema),
    };
  });
}
