export const format = "handin-check/v1";
export const maxFileBytes = 64 * 1024 * 1024;
const maxFiles = 500;
const hashPattern = /^[0-9a-f]{64}$/;
const byName = (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);

export function validate(receipt) {
  if (
    !receipt ||
    receipt.format !== format ||
    !Array.isArray(receipt.files) ||
    receipt.files.length === 0 ||
    receipt.files.length > maxFiles
  ) {
    throw new Error("Choose a Handin Check receipt with 1–500 files.");
  }
  const names = new Set();
  for (const file of receipt.files) {
    if (
      !file ||
      typeof file.name !== "string" ||
      !file.name.length ||
      file.name.length > 255 ||
      /[\x00-\x1f\x7f/\\]/.test(file.name) ||
      !Number.isSafeInteger(file.size) ||
      file.size < 0 ||
      typeof file.sha256 !== "string" ||
      !hashPattern.test(file.sha256)
    ) {
      throw new Error("The receipt contains an invalid file name, size, or fingerprint.");
    }
    if (names.has(file.name)) throw new Error("Each file in a set needs a distinct name.");
    names.add(file.name);
  }
  return {
    format,
    files: receipt.files.map(({ name, size, sha256 }) => ({ name, size, sha256 })).sort(byName),
  };
}

export async function fingerprint(files, onProgress = () => {}, stillCurrent = () => true) {
  if (!files.length || files.length > maxFiles) throw new Error("Choose between 1 and 500 files.");
  if (!globalThis.crypto?.subtle)
    throw new Error(
      "File comparison requires HTTPS or localhost. Open the secure version of this page.",
    );
  const entries = [];
  for (const file of files) {
    if (!stillCurrent()) throw new Error("Selection cancelled.");
    if (file.size > maxFileBytes)
      throw new Error(file.name + " exceeds 64 MiB. Choose smaller files.");
    onProgress(entries.length, files.length);
    const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
    const sha256 = Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
    entries.push({ name: file.name, size: file.size, sha256 });
  }
  return validate({ format, files: entries });
}

export function compare(reference, candidate) {
  const oldFiles = validate(reference).files;
  const newFiles = validate(candidate).files;
  const original = new Map(oldFiles.map((file) => [file.name, file]));
  const later = new Map(newFiles.map((file) => [file.name, file]));
  const rows = [];
  const key = (file) => file.size + ":" + file.sha256;
  function pair(kind, oldFile, newFile) {
    rows.push({ kind, before: oldFile, after: newFile });
    if (oldFile) original.delete(oldFile.name);
    if (newFile) later.delete(newFile.name);
  }
  for (const file of oldFiles) {
    const sameName = later.get(file.name);
    if (sameName && key(file) === key(sameName)) pair("same", file, sameName);
  }
  const digestBuckets = new Map();
  for (const file of later.values()) {
    const digest = key(file);
    if (!digestBuckets.has(digest)) digestBuckets.set(digest, []);
    digestBuckets.get(digest).push(file);
  }
  for (const file of original.values()) {
    const bucket = digestBuckets.get(key(file));
    if (bucket?.length) pair("renamed", file, bucket.shift());
  }
  for (const file of original.values()) {
    const sameName = later.get(file.name);
    if (sameName) pair("changed", file, sameName);
  }
  for (const file of original.values()) pair("missing", file, null);
  for (const file of later.values()) pair("added", null, file);
  const order = ["changed", "missing", "added", "renamed", "same"];
  return rows.sort(
    (a, b) =>
      order.indexOf(a.kind) - order.indexOf(b.kind) ||
      byName(a.before || a.after, b.before || b.after),
  );
}
