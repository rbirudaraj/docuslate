import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { dirname, resolve } from "node:path";

/**
 * File-backed store for local development. Data stays in .data/store.json
 * (gitignored). Writes are serialized so two requests cannot clobber each other.
 */
export function createLocalStore() {
  const filePath = resolve(
    process.cwd(),
    process.env.DOCUSLATE_DATA_FILE || ".data/store.json",
  );
  let data = {};
  try {
    if (existsSync(filePath)) {
      const parsed = JSON.parse(readFileSync(filePath, "utf8"));
      if (parsed && typeof parsed === "object") data = parsed;
    }
  } catch (error) {
    console.error(`Could not read local store: ${error.message}`);
  }

  let writeChain = Promise.resolve();
  function persist() {
    writeChain = writeChain
      .then(() => {
        mkdirSync(dirname(filePath), { recursive: true });
        const temp = `${filePath}.${process.pid}.tmp`;
        writeFileSync(temp, JSON.stringify(data));
        renameSync(temp, filePath);
      })
      .catch((error) => {
        console.error(`Could not save local store: ${error.message}`);
      });
    return writeChain;
  }

  return {
    async get(key) {
      if (!Object.prototype.hasOwnProperty.call(data, key)) return null;
      return structuredClone(data[key]);
    },
    async set(key, value) {
      data[key] = structuredClone(value);
      await persist();
    },
    async delete(key) {
      if (Object.prototype.hasOwnProperty.call(data, key)) {
        delete data[key];
        await persist();
      }
    },
    async list(prefix = "") {
      return Object.keys(data).filter((key) => key.startsWith(prefix));
    },
  };
}
