// Login / logout / "who am I". The session lives in admin_sessions; the cookie is HttpOnly so the
// browser JS cannot read it (the page never handles the token itself).
const auth = require("../lib/auth");
const { httpError, bodyText } = require("../lib/http");

async function login(ctx) {
  const username = bodyText(ctx.body, "username", 80);
  const password = String(ctx.body.password || "");
  if (!username || !password) throw httpError(400, "Nhập tên đăng nhập và mật khẩu");
  const out = await auth.login(username, password, ctx.ip, ctx.userAgent);
  ctx.res.setHeader("Set-Cookie", auth.cookieHeader(out.token));
  return { admin: out.admin };
}

async function logout(ctx) {
  await auth.logout(ctx.token);
  ctx.res.setHeader("Set-Cookie", auth.clearCookieHeader());
  return { ok: true };
}

async function me(ctx) {
  return { admin: ctx.admin, can_write: auth.can(ctx.admin.role, "gm") };
}

module.exports = { login, logout, me };
