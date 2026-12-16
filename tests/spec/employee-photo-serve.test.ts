import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextRequest } from "next/server";
import { uuidv7 } from "uuidv7";
import { afterEach, describe, expect, it } from "vitest";
import { GET as serveEmployeePhoto } from "@/app/uploads/employees/[filename]/route";

const createdFiles: string[] = [];

afterEach(async () => {
  while (createdFiles.length > 0) {
    const filePath = createdFiles.pop()!;
    await unlink(filePath).catch(() => {});
  }
});

describe("GET /uploads/employees/[filename]", () => {
  it("アップロード済み顔写真（UUIDv7.png）を正しい Content-Type で配信する", async () => {
    const id = uuidv7();
    const filename = `${id}.png`;
    const dir = path.join(process.cwd(), "public", "uploads", "employees");
    const filePath = path.join(dir, filename);
    const body = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

    await mkdir(dir, { recursive: true });
    await writeFile(filePath, body);
    createdFiles.push(filePath);

    const req = new NextRequest(`http://localhost/uploads/employees/${filename}`);
    const res = await serveEmployeePhoto(req, { params: Promise.resolve({ filename }) });

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(Buffer.from(await res.arrayBuffer())).toEqual(body);
  });

  it("存在しないファイルは 404 を返す", async () => {
    const filename = `${uuidv7()}.jpg`;
    const req = new NextRequest(`http://localhost/uploads/employees/${filename}`);
    const res = await serveEmployeePhoto(req, { params: Promise.resolve({ filename }) });

    expect(res.status).toBe(404);
  });

  it("UUIDv7 以外のファイル名やパストラバーサルは 404 で拒否する", async () => {
    for (const filename of ["../logo.png", ".tmp-123.jpg", "not-a-uuid.jpg", `${uuidv7()}.svg`]) {
      const req = new NextRequest(
        `http://localhost/uploads/employees/${encodeURIComponent(filename)}`
      );
      const res = await serveEmployeePhoto(req, { params: Promise.resolve({ filename }) });
      expect(res.status).toBe(404);
    }
  });
});
