// Validates POSTS.json and copies it to the output directory unchanged.
//
// Input is read from MAKEFUN_BOT_DIR (default "."). The file must contain
// a "posts" list with one to four X status URLs, all from one account,
// each pointing at a different status. Anything that looks like a
// placeholder, or that does not match the expected URL shape, is rejected
// before any copy happens. On success the original bytes are written to
// MAKEFUN_OUTPUT_DIR (default "/output") and read back for comparison.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const botDir = process.env.MAKEFUN_BOT_DIR ?? ".";
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const sourcePath = join(botDir, "POSTS.json");
const targetPath = join(outputDir, "POSTS.json");

function fail(message: string): never {
  console.error(`error: ${message}`);
  process.exit(1);
}

let raw: Buffer;
try {
  raw = readFileSync(sourcePath);
} catch {
  fail(`cannot read ${sourcePath}`);
}

let parsed: unknown;
try {
  parsed = JSON.parse(raw.toString("utf8"));
} catch {
  fail("POSTS.json is not valid JSON");
}

if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
  fail('POSTS.json must be an object with a "posts" list');
}

const posts = (parsed as Record<string, unknown>).posts;
if (!Array.isArray(posts)) {
  fail('"posts" must be a list');
}
if (posts.length < 1 || posts.length > 4) {
  fail(`"posts" must hold 1 to 4 URLs, found ${posts.length}`);
}

// Handles are 1-15 word characters; status ids are plain decimal digits.
// Tightening both keeps look-alike paths (trailing segments, query strings,
// encoded characters) from slipping through as if they were real posts.
const statusPattern = /^https:\/\/x\.com\/([A-Za-z0-9_]{1,15})\/status\/([0-9]{1,25})$/;
let expectedHandle: string | null = null;
const seenIds = new Set<string>();

for (const entry of posts) {
  if (typeof entry !== "string" || entry.trim() !== entry || entry === "") {
    fail("every post must be a non-empty URL string without padding");
  }
  if (entry.includes("<") || entry.includes(">")) {
    fail(`placeholder is not a real post URL: ${entry}`);
  }
  const match = statusPattern.exec(entry);
  if (!match) {
    fail(`not an https://x.com/<handle>/status/<id> URL: ${entry}`);
  }
  const [, handle, id] = match;
  // X handles are case-insensitive, so compare the folded form while
  // keeping the first spelling for the success message.
  if (expectedHandle === null) {
    expectedHandle = handle;
  } else if (handle.toLowerCase() !== expectedHandle.toLowerCase()) {
    fail(`all posts must share one handle, saw ${expectedHandle} and ${handle}`);
  }
  if (seenIds.has(id)) {
    fail(`duplicate status id: ${id}`);
  }
  seenIds.add(id);
}

mkdirSync(outputDir, { recursive: true });
writeFileSync(targetPath, raw);

const copied = readFileSync(targetPath);
if (!copied.equals(raw)) {
  fail("copied POSTS.json does not match the source bytes");
}

console.log(
  `ok: validated ${posts.length} post(s) from @${expectedHandle}, copied POSTS.json to ${targetPath}`,
);
