import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { test } from "node:test";
import {
  createPresignedPutUrl, deleteObject, getPublicUrl, getS3Client,
  getStorageDriver, isCatalogKey, putObject, readObjectBuffer,
} from "../src/lib/storage";

test("select B2 explicitly and keep it isolated from R2", async (t) => {
  const saved = { ...process.env };
  t.after(() => { process.env = saved; });
  Object.assign(process.env, {
    STORAGE_DRIVER: "local", B2_BUCKET: "baaqi-studio", B2_KEY_ID: "fake",
    B2_REGION: "us-west-004", B2_ENDPOINT: "", B2_APPLICATION_KEY: "",
    R2_PUBLIC_BASE_URL: "https://assets.example.invalid",
  });
  assert.equal(getStorageDriver(), "local");
  process.env.STORAGE_DRIVER = "r2";
  assert.equal(getPublicUrl("frames/a.png"), "https://assets.example.invalid/frames/a.png");
  process.env.STORAGE_DRIVER = "b2";
  assert.throws(getS3Client, /B2_APPLICATION_KEY/);
  process.env.B2_APPLICATION_KEY = "mock-secret";
  process.env.B2_ENDPOINT = "https://example.invalid";
  assert.throws(getS3Client, /B2_ENDPOINT/);
  process.env.B2_ENDPOINT = "s3.us-west-004.backblazeb2.com";
  assert.equal(getPublicUrl("frames/a.png"), "/api/media/frames/a.png");
  assert.equal(isCatalogKey("uploads/photo.jpg"), false);
  const client = getS3Client();
  t.after(() => client.destroy());
  // Exercise the real AWS serializer and signer without a network connection.
  const calls: string[] = [];
  type Request = Parameters<typeof client.config.requestHandler.handle>[0];
  t.mock.method(client.config.requestHandler, "handle", async (req: Request) => {
    assert.equal(req.hostname, "s3.us-west-004.backblazeb2.com");
    assert.match(req.path, /^\/baaqi-studio\//);
    calls.push(req.method);
    if (req.method === "PUT") {
      const expected = req.path.includes("/frames/") ? /^public,/ : /^private, no-store$/;
      assert.match(req.headers["cache-control"], expected);
    }
    const missing = req.path.endsWith("missing.jpg");
    return { response: {
      statusCode: missing ? 404 : req.method === "DELETE" ? 204 : 200,
      headers: {}, body: Readable.from([Buffer.from(missing ? "<Error><Code>NoSuchKey</Code></Error>" : "ok")]),
    } };
  });
  for (const key of ["frames/a.png", "uploads/a.png", "payments/a.png"]) {
    await putObject(key, Buffer.from("ok"), "image/png");
  }
  assert.equal((await readObjectBuffer("frames/a.png"))?.toString(), "ok");
  assert.equal(await readObjectBuffer("uploads/missing.jpg"), null);
  await deleteObject("uploads/a.png");
  assert.deepEqual(calls, ["PUT", "PUT", "PUT", "GET", "GET", "DELETE"]);
  await assert.rejects(readObjectBuffer("../bad"), /Invalid storage key/);
  const url = new URL(await createPresignedPutUrl("uploads/a.png", "image/png"));
  assert.equal(url.pathname, "/baaqi-studio/uploads/a.png");
  assert.match(url.searchParams.get("X-Amz-SignedHeaders")!, /cache-control/);
});
