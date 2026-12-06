import { closeSync, fsyncSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";

export function readLocalState(file: string): unknown {
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }

  try {
    return JSON.parse(text);
  } catch {
    throw new Error("The local database contains invalid JSON. Restore it from a verified backup.");
  }
}

export function writeLocalState(file: string, state: unknown): void {
  const text = JSON.stringify(state, null, 2);
  try {
    if (readFileSync(file, "utf8") === text) return;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }

  const tempFile = `${file}.${randomUUID()}.tmp`;
  const fd = openSync(tempFile, "wx", 0o600);
  try {
    try {
      writeFileSync(fd, text, "utf8");
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    renameSync(tempFile, file);
  } catch (error) {
    try {
      unlinkSync(tempFile);
    } catch {
      // Preserve the original write error.
    }
    throw error;
  }
}
