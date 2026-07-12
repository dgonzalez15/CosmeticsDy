import type { AdminSessionRecord, AdminUserRecord, LoginAttemptRecord } from "../../domain/types";
import type { LoginAttemptRepository, SessionRepository } from "../contracts";

export class MemorySessionRepository implements SessionRepository {
  private readonly users = new Map<string, AdminUserRecord>();
  private readonly sessions = new Map<string, AdminSessionRecord>();
  constructor(users: AdminUserRecord[] = []) { for (const user of users) this.users.set(user.email.toLowerCase(), { ...user }); }
  async getUserByEmail(email: string) { const value = this.users.get(email.toLowerCase()); return value ? { ...value } : null; }
  async getUserById(id: string) { const value = [...this.users.values()].find((user) => user.id === id); return value ? { ...value } : null; }
  async getSession(tokenHash: string) { const value = this.sessions.get(tokenHash); return value ? { ...value } : null; }
  async putSession(session: AdminSessionRecord) { this.sessions.set(session.tokenHash, { ...session }); }
  async revokeSession(tokenHash: string, revokedAt: string) { const value = this.sessions.get(tokenHash); if (value) this.sessions.set(tokenHash, { ...value, revokedAt }); }
}

export class MemoryLoginAttemptRepository implements LoginAttemptRepository {
  private readonly attempts = new Map<string, LoginAttemptRecord>();
  async get(identifierHash: string) { const value = this.attempts.get(identifierHash); return value ? { ...value } : null; }
  async put(record: LoginAttemptRecord) { this.attempts.set(record.identifierHash, { ...record }); }
  async delete(identifierHash: string) { this.attempts.delete(identifierHash); }
}
