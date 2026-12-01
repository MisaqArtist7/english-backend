```markdown
# Backend Implementation Changelog & Progress Log

> **AI Agent Instructions:**
> This is a living progress log tracking what has been built in the backend.
> After completing each feature, migration batch, service, or endpoint group, **append** a new entry at the bottom of this file.
> - **Do NOT erase** previous log entries.
> - Clearly list: (1) Completed tables/models/services, (2) Key business rules implemented, and (3) The next logical step in the roadmap so future sessions can resume seamlessly.

---

## Implementation History

<!-- AI AGENT: Append new progress entries below this line -->

### Phase 1: NestJS Project Setup & Core Configuration
- **Completed:**
  - Scaffolded NestJS (CommonJS + Jest) in `english-backend`.
  - Installed `@nestjs/config`, `@nestjs/swagger`, `swagger-ui-express`, `class-validator`, `class-transformer`.
  - Configured `ConfigModule.forRoot({ isGlobal: true })` in `src/app.module.ts` with `.env` and `.env.example`.
  - Configured global prefix `/api/v1`, CORS, `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`), and Swagger UI at `/docs` in `src/main.ts`.
  - Created `HttpExceptionFilter` (`src/common/filters/http-exception.filter.ts`) enforcing the `{ success: false, message, errors }` error envelope.
- **Next Step:** Initialize Prisma ORM, configure PostgreSQL connection, and generate the 19-table schema + initial migration.

### Phase 2 (Batch 1): Auth & RBAC Database Tables (`users`, `otp`, `roles`, `user_roles`)
- **Completed:**
  - Defined `User`, `Otp`, `Role`, and `UserRole` models in `prisma/schema.prisma` (Prisma 8) with `@map` / `@@map` snake_case database mapping.
  - Applied schema to PostgreSQL via `prisma db update` (`users`, `otp`, `roles`, `user_roles`, unique constraints, composite index `(phone, is_used)`, and cascade foreign keys).
  - Resolved `pnpm` + `prisma.config.ts` tooling (`prisma/config` import and `c12` devDependency) and restored `tsconfig.json` `nodenext` resolution for NestJS.
- **Key Business Rules Implemented:**
  - Unique `phone` per user (`users.phone`).
  - Composite index on `otp(phone, is_used)` for fast active-OTP lookups.
  - Many-to-many user-role assignment via `user_roles` with `@@unique([user_id, role_id])` and `onDelete: Cascade`.
- **Next Step:** Set up `PrismaModule` / `PrismaService` in NestJS and seed the default roles (`student`, `instructor`, `admin`), or continue adding the next batch of database models.
