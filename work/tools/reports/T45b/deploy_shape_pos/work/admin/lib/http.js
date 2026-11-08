// Small HTTP helpers shared by the admin API handlers: JSON bodies, query params and errors.
// No framework: the console is one static page plus a handful of JSON routes.
const MAX_BODY = 256 * 1024;

function httpError(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(httpError(413, "Dữ liệu gửi lên quá lớn"));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8").trim();
      if (!raw) return resolve({});
      try {
        const parsed = JSON.parse(raw);
        resolve(parsed && typeof parsed === "object" ? parsed : {});
      } catch (e) {
        reject(httpError(400, "Dữ liệu gửi lên không phải JSON hợp lệ"));
      }
    });
    req.on("error", reject);
  });
}

function json(res, status, body) {
  const payload = JSON.stringify(body === undefined ? null : body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(payload);
}

// Query helpers: every value arrives as a string, so the handlers normalise explicitly instead of
// trusting the client (and never interpolate it into SQL).
function qText(params, name) {
  const v = params.get(name);
  return v === null ? "" : String(v).trim();
}

function qInt(params, name, def) {
  const v = qText(params, name);
  if (v === "") return def;
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : def;
}

// Accepts a delta from a JSON body: undefined/null/"" -> 0, otherwise a safe integer.
function bodyInt(body, name, max) {
  const v = body[name];
  if (v === undefined || v === null || v === "") return 0;
  const n = Number(v);
  if (!Number.isFinite(n) || !Number.isInteger(n)) throw httpError(400, name + " phải là số nguyên");
  if (Math.abs(n) > max) throw httpError(400, name + " quá lớn");
  return n;
}

function bodyText(body, name, limit) {
  const v = body[name];
  if (v === undefined || v === null) return "";
  return String(v).trim().slice(0, limit || 500);
}

module.exports = { httpError, readBody, json, qText, qInt, bodyInt, bodyText };
