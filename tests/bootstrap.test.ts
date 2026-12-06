import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

test("the first real account becomes the super admin", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "somnia-bootstrap-"));
  process.env.SOMNIA_DB_PATH = path.join(dir, "test.db");
  process.env.TOKEN_ENCRYPTION_KEY = "test-key";
  const db = await import("../src/lib/db");

  const demo = db.createUser({ email: "demo@test.dev", name: "Demo", passwordHash: null });
  assert.equal(db.findUserById(demo)?.role, "user", "demo sessions must not claim ownership");

  const owner = db.createUser({ email: "owner@test.dev", name: "Owner", passwordHash: "hash" });
  assert.equal(db.findUserById(owner)?.role, "super_admin");

  const member = db.createUser({ email: "member@test.dev", name: "Member", passwordHash: "hash" });
  assert.equal(db.findUserById(member)?.role, "user");

  fs.rmSync(dir, { recursive: true, force: true });
});
