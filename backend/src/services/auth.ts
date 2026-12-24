import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { adminUsers } from '../db/schema.js';

/** Crea el admin si no existe ese email. Si ya existe, no pisa la contraseña. */
export async function ensureAdmin(db: Db, admin?: { email: string; password: string }): Promise<void> {
  if (!admin) return;
  const email = admin.email.trim().toLowerCase();
  const [existing] = await db.select({ id: adminUsers.id }).from(adminUsers).where(eq(adminUsers.email, email));
  if (existing) return;
  const passwordHash = await bcrypt.hash(admin.password, 10);
  await db.insert(adminUsers).values({ email, passwordHash }).onConflictDoNothing();
}

// Hash válido de una contraseña cualquiera: se compara igual cuando el email no existe,
// para que el tiempo de respuesta no revele qué emails están registrados.
const DUMMY_HASH = bcrypt.hashSync('sin-usuario', 10);

/** Devuelve el id del admin si las credenciales son correctas; si no, null. */
export async function verifyCredentials(db: Db, emailInput: string, password: string): Promise<number | null> {
  const email = emailInput.trim().toLowerCase();
  const [user] = await db.select().from(adminUsers).where(eq(adminUsers.email, email));
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  return user && ok ? user.id : null;
}
