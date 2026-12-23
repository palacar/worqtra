import { hash, compare } from "bcryptjs";

export const PASSWORD_ROUNDS = 10;

export function hashPassword(password: string) {
  return hash(password, PASSWORD_ROUNDS);
}

export function verifyPassword(password: string, passwordHash: string) {
  return compare(password, passwordHash);
}
