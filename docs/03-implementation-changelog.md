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
