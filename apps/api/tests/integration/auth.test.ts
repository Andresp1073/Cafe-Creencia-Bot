import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import { prisma } from "../../src/lib/prisma.js";
import {
  authHeadersFor,
  createTestSession,
  createTestUser,
  resetDatabase,
  TEST_ORIGIN,
} from "../helpers/db.js";

const app = createApp();

const loginRequest = (email: string, password: string) =>
  request(app).post("/api/v1/auth/login").set("Origin", TEST_ORIGIN).send({ email, password });

const getSetCookie = (response: request.Response): string => {
  const header = response.headers["set-cookie"] as string[] | string | undefined;
  if (Array.isArray(header)) {
    return header[0] ?? "";
  }
  return header ?? "";
};

const sessionHeaders = (session: { cookie: string; csrfToken: string }) => ({
  Cookie: session.cookie,
  Origin: TEST_ORIGIN,
  "X-CSRF-Token": session.csrfToken,
});

describe("autenticacion", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("inicia sesion con cookie HttpOnly, CSRF y sin exponer el JWT", async () => {
    const { user, password } = await createTestUser({
      email: "admin@test.local",
      role: "ADMIN",
    });

    const response = await loginRequest("  ADMIN@test.local ", password);

    expect(response.status).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.body.data.token).toBeUndefined();
    expect(response.body.data.csrfToken).toEqual(expect.any(String));
    expect(response.body.data.user).toMatchObject({ id: user.id, email: "admin@test.local" });
    expect(response.body.data.user).not.toHaveProperty("passwordHash");

    const setCookie = getSetCookie(response);
    expect(setCookie).toContain("cc_session=");
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Strict");
    expect(setCookie).toContain("Path=/api/v1");

    const sessions = await prisma.session.findMany({ where: { userId: user.id } });
    expect(sessions).toHaveLength(1);
    expect(sessions[0]?.csrfToken).toBe(response.body.data.csrfToken);
  });

  it("rechaza el login sin un Origin permitido", async () => {
    await createTestUser({ email: "staff@test.local" });

    const withoutOrigin = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "staff@test.local", password: "Password123!" });
    expect(withoutOrigin.status).toBe(403);
    expect(withoutOrigin.body.error.code).toBe("ORIGIN_NOT_ALLOWED");

    const badOrigin = await request(app)
      .post("/api/v1/auth/login")
      .set("Origin", "https://atacante.example")
      .send({ email: "staff@test.local", password: "Password123!" });
    expect(badOrigin.status).toBe(403);
    expect(badOrigin.body.error.code).toBe("ORIGIN_NOT_ALLOWED");
  });

  it("rechaza una contrasena incorrecta", async () => {
    await createTestUser({ email: "staff@test.local" });

    const response = await loginRequest("staff@test.local", "Incorrecta123!");

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHORIZED");
  });

  it("rechaza usuarios inactivos", async () => {
    await createTestUser({ email: "inactivo@test.local", isActive: false });

    const response = await loginRequest("inactivo@test.local", "Password123!");

    expect(response.status).toBe(401);
  });

  it("valida el cuerpo de la peticion", async () => {
    const response = await request(app)
      .post("/api/v1/auth/login")
      .set("Origin", TEST_ORIGIN)
      .send({ email: "no-es-email", password: "corta" });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("protege /auth/me con cookie de sesion y no acepta Bearer", async () => {
    const withoutSession = await request(app).get("/api/v1/auth/me");
    expect(withoutSession.status).toBe(401);

    const { user } = await createTestUser();
    const session = await createTestSession(user.id);

    const withBearer = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${session.token}`);
    expect(withBearer.status).toBe(401);

    const withCookie = await request(app).get("/api/v1/auth/me").set("Cookie", session.cookie);

    expect(withCookie.status).toBe(200);
    expect(withCookie.headers["cache-control"]).toBe("no-store");
    expect(withCookie.body.data.user.id).toBe(user.id);
    expect(withCookie.body.data.csrfToken).toBe(session.csrfToken);
    expect(withCookie.body.data.token).toBeUndefined();
  });

  it("rechaza sesiones expiradas, revocadas o de usuarios inactivos", async () => {
    const { user } = await createTestUser();
    const expired = await createTestSession(user.id, {
      expiresAt: new Date(Date.now() - 60_000),
    });
    const revoked = await createTestSession(user.id, { revokedAt: new Date() });

    expect((await request(app).get("/api/v1/auth/me").set("Cookie", expired.cookie)).status).toBe(
      401,
    );
    expect((await request(app).get("/api/v1/auth/me").set("Cookie", revoked.cookie)).status).toBe(
      401,
    );

    const active = await createTestSession(user.id);
    await prisma.user.update({ where: { id: user.id }, data: { isActive: false } });

    expect((await request(app).get("/api/v1/auth/me").set("Cookie", active.cookie)).status).toBe(
      401,
    );
  });

  it("actualiza el nombre del perfil sin pedir contrasena", async () => {
    const { user } = await createTestUser({ email: "admin@test.local", role: "ADMIN" });
    const headers = await authHeadersFor(user);

    const response = await request(app)
      .patch("/api/v1/auth/me")
      .set(headers)
      .send({ name: "  Administrador principal  ", email: "admin@test.local" });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      id: user.id,
      name: "Administrador principal",
      email: "admin@test.local",
      role: "ADMIN",
    });
    expect(response.body.data).not.toHaveProperty("passwordHash");
  });

  it("exige la contrasena actual para cambiar el correo y valida duplicados", async () => {
    const { user, password } = await createTestUser({
      email: "admin@test.local",
      role: "ADMIN",
    });
    await createTestUser({ email: "ocupado@test.local" });

    const withoutPassword = await request(app)
      .patch("/api/v1/auth/me")
      .set(await authHeadersFor(user))
      .send({ name: "Administrador", email: "nuevo@test.local" });

    expect(withoutPassword.status).toBe(400);
    expect(withoutPassword.body.error.code).toBe("BAD_REQUEST");

    const wrongPassword = await request(app)
      .patch("/api/v1/auth/me")
      .set(await authHeadersFor(user))
      .send({
        name: "Administrador",
        email: "nuevo@test.local",
        currentPassword: "Incorrecta123!",
      });

    expect(wrongPassword.status).toBe(400);

    const duplicate = await request(app)
      .patch("/api/v1/auth/me")
      .set(await authHeadersFor(user))
      .send({
        name: "Administrador",
        email: "ocupado@test.local",
        currentPassword: password,
      });

    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe("CONFLICT");

    const updated = await request(app)
      .patch("/api/v1/auth/me")
      .set(await authHeadersFor(user))
      .send({
        name: "Administrador",
        email: "  NUEVO@test.local ",
        currentPassword: password,
      });

    expect(updated.status).toBe(200);
    expect(updated.body.data.email).toBe("nuevo@test.local");

    const newLogin = await loginRequest("nuevo@test.local", password);
    expect(newLogin.status).toBe(200);
  });

  it("exige Origin y CSRF en mutaciones autenticadas", async () => {
    const { user } = await createTestUser({ role: "ADMIN" });
    const session = await createTestSession(user.id);
    const body = { name: "Nombre protegido", email: user.email };

    const withoutCsrf = await request(app)
      .patch("/api/v1/auth/me")
      .set("Cookie", session.cookie)
      .set("Origin", TEST_ORIGIN)
      .send(body);
    expect(withoutCsrf.status).toBe(403);
    expect(withoutCsrf.body.error.code).toBe("CSRF_INVALID");

    const wrongCsrf = await request(app)
      .patch("/api/v1/auth/me")
      .set("Cookie", session.cookie)
      .set("Origin", TEST_ORIGIN)
      .set("X-CSRF-Token", "token-invalido")
      .send(body);
    expect(wrongCsrf.status).toBe(403);
    expect(wrongCsrf.body.error.code).toBe("CSRF_INVALID");

    const otherUser = await createTestUser();
    const otherSession = await createTestSession(otherUser.user.id);
    const foreignCsrf = await request(app)
      .patch("/api/v1/auth/me")
      .set("Cookie", session.cookie)
      .set("Origin", TEST_ORIGIN)
      .set("X-CSRF-Token", otherSession.csrfToken)
      .send(body);
    expect(foreignCsrf.status).toBe(403);
    expect(foreignCsrf.body.error.code).toBe("CSRF_INVALID");

    const withoutOrigin = await request(app)
      .patch("/api/v1/auth/me")
      .set("Cookie", session.cookie)
      .set("X-CSRF-Token", session.csrfToken)
      .send(body);
    expect(withoutOrigin.status).toBe(403);
    expect(withoutOrigin.body.error.code).toBe("ORIGIN_NOT_ALLOWED");

    const badOrigin = await request(app)
      .patch("/api/v1/auth/me")
      .set("Cookie", session.cookie)
      .set("Origin", "https://atacante.example")
      .set("X-CSRF-Token", session.csrfToken)
      .send(body);
    expect(badOrigin.status).toBe(403);
    expect(badOrigin.body.error.code).toBe("ORIGIN_NOT_ALLOWED");

    const unchanged = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(unchanged.name).toBe(user.name);

    const valid = await request(app)
      .patch("/api/v1/auth/me")
      .set(sessionHeaders(session))
      .send(body);
    expect(valid.status).toBe(200);
  });

  it("cambia la contrasena, revoca todas las sesiones previas y crea una nueva", async () => {
    const { user, password } = await createTestUser({
      email: "admin@test.local",
      role: "ADMIN",
    });
    const newPassword = "NuevaPassword123!";
    const currentSession = await createTestSession(user.id);
    const otherSession = await createTestSession(user.id);

    const wrongCurrent = await request(app)
      .patch("/api/v1/auth/password")
      .set(sessionHeaders(currentSession))
      .send({ currentPassword: "Incorrecta123!", newPassword });

    expect(wrongCurrent.status).toBe(400);
    expect(wrongCurrent.body.error.code).toBe("BAD_REQUEST");

    const changed = await request(app)
      .patch("/api/v1/auth/password")
      .set(sessionHeaders(currentSession))
      .send({ currentPassword: password, newPassword });

    expect(changed.status).toBe(200);
    expect(changed.body.data).toEqual({
      changed: true,
      user: expect.objectContaining({ id: user.id, email: "admin@test.local" }),
      csrfToken: expect.any(String),
    });
    expect(changed.body.data.token).toBeUndefined();
    expect(changed.body.data.csrfToken).not.toBe(currentSession.csrfToken);

    const setCookie = getSetCookie(changed);
    expect(setCookie).toContain("cc_session=");
    expect(setCookie).toContain("HttpOnly");
    const newCookie = setCookie.split(";")[0] ?? "";

    const previousCurrent = await request(app)
      .get("/api/v1/auth/me")
      .set("Cookie", currentSession.cookie);
    expect(previousCurrent.status).toBe(401);

    const previousOther = await request(app)
      .get("/api/v1/auth/me")
      .set("Cookie", otherSession.cookie);
    expect(previousOther.status).toBe(401);

    const newSession = await request(app).get("/api/v1/auth/me").set("Cookie", newCookie);
    expect(newSession.status).toBe(200);
    expect(newSession.body.data.user.id).toBe(user.id);
    expect(newSession.body.data.csrfToken).toBe(changed.body.data.csrfToken);

    const storedSessions = await prisma.session.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "asc" },
    });
    expect(storedSessions).toHaveLength(3);
    expect(storedSessions.filter((session) => session.revokedAt === null)).toHaveLength(1);
    expect(storedSessions.find((session) => session.revokedAt === null)?.csrfToken).toBe(
      changed.body.data.csrfToken,
    );

    expect((await loginRequest("admin@test.local", password)).status).toBe(401);
    expect((await loginRequest("admin@test.local", newPassword)).status).toBe(200);
  });

  it("revoca la sesion en logout, limpia la cookie y es idempotente", async () => {
    const { user } = await createTestUser();
    const session = await createTestSession(user.id);

    const withoutCsrf = await request(app)
      .post("/api/v1/auth/logout")
      .set("Cookie", session.cookie)
      .set("Origin", TEST_ORIGIN);
    expect(withoutCsrf.status).toBe(403);
    expect(withoutCsrf.body.error.code).toBe("CSRF_INVALID");

    const activeAfterRejectedLogout = await request(app)
      .get("/api/v1/auth/me")
      .set("Cookie", session.cookie);
    expect(activeAfterRejectedLogout.status).toBe(200);

    const logout = await request(app).post("/api/v1/auth/logout").set(sessionHeaders(session));
    expect(logout.status).toBe(200);
    expect(logout.body).toEqual({ data: { loggedOut: true } });
    expect(getSetCookie(logout)).toMatch(/cc_session=;/);
    expect(getSetCookie(logout)).toMatch(/Expires=Thu, 01 Jan 1970/);

    const stored = await prisma.session.findUniqueOrThrow({
      where: { id: session.sessionId },
    });
    expect(stored.revokedAt).not.toBeNull();

    const afterLogout = await request(app).get("/api/v1/auth/me").set("Cookie", session.cookie);
    expect(afterLogout.status).toBe(401);

    const repeated = await request(app)
      .post("/api/v1/auth/logout")
      .set("Cookie", session.cookie)
      .set("Origin", TEST_ORIGIN);
    expect(repeated.status).toBe(200);
    expect(repeated.body).toEqual({ data: { loggedOut: true } });

    const withoutSession = await request(app)
      .post("/api/v1/auth/logout")
      .set("Origin", TEST_ORIGIN);
    expect(withoutSession.status).toBe(200);
  });

  it("rechaza cambios de contrasena invalidos o sin autenticacion", async () => {
    const withoutSession = await request(app)
      .patch("/api/v1/auth/password")
      .set("Origin", TEST_ORIGIN)
      .send({ currentPassword: "Password123!", newPassword: "NuevaPassword123!" });
    expect(withoutSession.status).toBe(401);

    const { user, password } = await createTestUser();
    const shortPassword = await request(app)
      .patch("/api/v1/auth/password")
      .set(await authHeadersFor(user))
      .send({ currentPassword: password, newPassword: "corta" });

    expect(shortPassword.status).toBe(400);
    expect(shortPassword.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("aplica CORS con credenciales solo para origenes permitidos", async () => {
    await createTestUser({ email: "cors@test.local", role: "ADMIN" });

    const preflight = await request(app)
      .options("/api/v1/admin/users")
      .set("Origin", TEST_ORIGIN)
      .set("Access-Control-Request-Method", "GET")
      .set("Access-Control-Request-Headers", "X-CSRF-Token");

    expect(preflight.status).toBe(204);
    expect(preflight.headers["access-control-allow-origin"]).toBe(TEST_ORIGIN);
    expect(preflight.headers["access-control-allow-credentials"]).toBe("true");

    const rejectedLogin = await request(app)
      .post("/api/v1/auth/login")
      .set("Origin", "https://atacante.example")
      .send({ email: "cors@test.local", password: "Password123!" });

    expect(rejectedLogin.status).toBe(403);
    expect(rejectedLogin.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("restringe el listado de usuarios a ADMIN", async () => {
    const { user: staff } = await createTestUser({ role: "STAFF" });
    const staffHeaders = await authHeadersFor(staff);
    const staffResponse = await request(app).get("/api/v1/admin/users").set(staffHeaders);
    expect(staffResponse.status).toBe(403);

    const { user: admin } = await createTestUser({ role: "ADMIN" });
    const adminHeaders = await authHeadersFor(admin);
    const adminResponse = await request(app).get("/api/v1/admin/users").set(adminHeaders);

    expect(adminResponse.status).toBe(200);
    expect(adminResponse.body.data).toHaveLength(2);
    expect(adminResponse.body.data[0]).not.toHaveProperty("passwordHash");
  });
});
