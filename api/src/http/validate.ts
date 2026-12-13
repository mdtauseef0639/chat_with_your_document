import type { Response } from "express";
import type { z } from "zod";

/**
 * Parse untrusted input with a zod schema. On failure, sends a 400 with the first
 * problem and returns null, so routes can do: `const body = parse(...); if (!body) return;`
 */
export function parse<T extends z.ZodTypeAny>(schema: T, input: unknown, res: Response): z.infer<T> | null {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const first = result.error.issues[0];
  const field = first?.path.join(".");
  res.status(400).json({ error: field ? `${field}: ${first.message}` : first?.message ?? "Invalid input" });
  return null;
}
