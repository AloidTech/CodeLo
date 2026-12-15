const crypto = require("crypto");

function isPlainObject(val) {
  return (
    val !== null &&
    typeof val === "object" &&
    !Array.isArray(val) &&
    !(val instanceof Date) &&
    !Buffer.isBuffer(val) &&
    !(val instanceof Uint8Array)
  );
}

function compareSebKeys(a, b) {
  const al = String(a).toLowerCase();
  const bl = String(b).toLowerCase();
  if (al < bl) return -1;
  if (al > bl) return 1;
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function serializeSebJsonValue(value, isRoot = false) {
  if (value === null || value === undefined) {
    return "";
  }
  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }
  if (typeof value === "number") {
    return String(value);
  }
  if (typeof value === "string") {
    // SEB Config Key spec wraps strings in quotes with no character escaping
    return `"${value}"`;
  }
  if (Buffer.isBuffer(value) || value instanceof Uint8Array) {
    return `"${Buffer.from(value).toString("base64")}"`;
  }
  if (value instanceof Date) {
    return `"${value.toISOString()}"`;
  }
  if (Array.isArray(value)) {
    const parts = [];
    for (const item of value) {
      if (isPlainObject(item) && Object.keys(item).length === 0) continue;
      parts.push(serializeSebJsonValue(item, false));
    }
    return `[${parts.join(",")}]`;
  }
  if (isPlainObject(value)) {
    const keys = Object.keys(value).filter((k) => {
      if (isRoot && k === "originatorVersion") return false;
      const v = value[k];
      if (v === undefined || v === null) return false;
      if (isPlainObject(v) && Object.keys(v).length === 0) return false;
      return true;
    });
    keys.sort(compareSebKeys);
    const entries = keys.map(
      (k) => `"${k}":${serializeSebJsonValue(value[k], false)}`,
    );
    return `{${entries.join(",")}}`;
  }
  return `"${String(value)}"`;
}

function serializeSebJson(configObj) {
  return serializeSebJsonValue(configObj || {}, true);
}

function computeSebConfigKey(configObj) {
  const json = serializeSebJson(configObj);
  return crypto.createHash("sha256").update(json, "utf8").digest("hex").toLowerCase();
}

function computeSebRequestHash(url, configKey) {
  const rawUrl = String(url || "");
  const hashIdx = rawUrl.indexOf("#");
  const cleanUrl = hashIdx === -1 ? rawUrl : rawUrl.slice(0, hashIdx);
  return crypto
    .createHash("sha256")
    .update(cleanUrl + String(configKey || ""), "utf8")
    .digest("hex")
    .toLowerCase();
}

module.exports = {
  serializeSebJson,
  computeSebConfigKey,
  computeSebRequestHash,
};
