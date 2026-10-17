import type { Role } from "../generated/prisma/enums";

export type AuthUser = {
  id: string;
  email: string;
  displayName: string;
  role: Role;
};

declare global {
  namespace Express {
    interface Request {
      /** Set by `requireAuth`. Always comes from the verified token + database, never the client. */
      user?: AuthUser;
    }
  }
}
