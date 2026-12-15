import { getStore } from "@netlify/blobs";

/**
 * Netlify Blobs store for the deployed function. Netlify supplies the site
 * credentials automatically when this runs inside a function on Netlify.
 */
export function createBlobStore() {
  const store = getStore("docuslate");
  return {
    async get(key) {
      return (await store.get(key, { type: "json", consistency: "strong" })) ?? null;
    },
    async set(key, value) {
      await store.setJSON(key, value);
    },
    async delete(key) {
      await store.delete(key);
    },
    async list(prefix = "") {
      const keys = [];
      for await (const { key } of store.list({ prefix })) keys.push(key);
      return keys;
    },
  };
}
