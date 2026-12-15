import { createApi } from "../../backend/api.mjs";
import { createBlobStore } from "../../backend/store-blobs.mjs";

const handler = createApi(createBlobStore());

export default async function api(req) {
  return handler(req);
}

export const config = {
  path: "/api/*",
};
