import { z } from "zod";

export const startBrowserSchema = z.object({}).strict();

export const stopBrowserSchema = z.object({
  sessionId: z.string().uuid().optional(),
});

export const joinSessionSchema = z.object({
  sessionId: z.string().uuid(),
});

const coordinateSchema = z.object({
  sessionId: z.string().uuid(),
  x: z.number().min(0).max(10000),
  y: z.number().min(0).max(10000),
});

export const mouseMoveSchema = coordinateSchema;

export const mouseClickSchema = coordinateSchema.extend({
  button: z.enum(["left", "right", "middle"]).optional().default("left"),
});

export const mouseDownSchema = coordinateSchema.extend({
  button: z.enum(["left", "right", "middle"]).optional().default("left"),
});

export const mouseUpSchema = coordinateSchema.extend({
  button: z.enum(["left", "right", "middle"]).optional().default("left"),
});

export const mouseDblClickSchema = coordinateSchema;

export const wheelSchema = z.object({
  sessionId: z.string().uuid(),
  deltaX: z.number().min(-10000).max(10000).optional().default(0),
  deltaY: z.number().min(-10000).max(10000),
  x: z.number().min(0).max(10000).optional(),
  y: z.number().min(0).max(10000).optional(),
});

const allowedKeys = new Set([
  "a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l", "m",
  "n", "o", "p", "q", "r", "s", "t", "u", "v", "w", "x", "y", "z",
  "0", "1", "2", "3", "4", "5", "6", "7", "8", "9",
  "Enter", "Backspace", "Tab", "Escape", " ",
  "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
  "Shift", "Control", "Alt", "Meta",
  "Delete", "Home", "End", "PageUp", "PageDown",
  "-", "=", "[", "]", ";", "'", ",", ".", "/", "\\", "`",
]);

export const keydownSchema = z.object({
  sessionId: z.string().uuid(),
  key: z.string().refine((key) => allowedKeys.has(key), {
    message: "Key not allowed",
  }),
});

export const keyupSchema = keydownSchema;
