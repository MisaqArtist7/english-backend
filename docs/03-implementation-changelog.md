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

### Phase 2 (Batch 2): NestJS `PrismaModule` & `PrismaService`
- **Completed:**
  - Created global `PrismaModule` (`src/prisma/prisma.module.ts`) and `PrismaService` (`src/prisma/prisma.service.ts`) reading `DATABASE_URL` via NestJS `ConfigService` and loading `prisma/schema.json` at runtime without violating `tsconfig.build.json`'s `rootDir: ./src`.
  - Registered `PrismaModule` in `src/app.module.ts` and verified clean build and boot (`pnpm run build` + `node dist/main.js`).
- **Next Step:** Seed the default roles (`student`, `instructor`, `admin`) and implement the Auth module (OTP request, OTP verification, JWT issuance & AuthGuard).

### Phase 3 (Step 1): Default Roles Seeding
- **Completed:**
  - Created idempotent seed script `prisma/seed.ts` and added `db:seed` script to `package.json`.
  - Seeded default roles in `roles`: `student` (`دانشجو`), `instructor` (`استاد`), `admin` (`ادمین`), verified idempotency across repeated runs.
  - Enabled `app.enableShutdownHooks()` in `src/main.ts` so `PrismaService.onModuleDestroy()` runs on process termination.
- **Next Step:** Design and implement the `AuthModule` (OTP request, OTP verification, JWT access token, `JwtAuthGuard`, and `RolesGuard`).

### Phase 3 (Step 2): `AuthModule` (Unified Phone-OTP Auth, JWT & RBAC Guards)
- **Completed:**
  - Created `RequestOtpDto` and `VerifyOtpDto` (`src/auth/dto/`) with `class-validator` rules and Swagger `@ApiProperty` decorators.
  - Created `SmsService` (`src/auth/sms.service.ts`) with console logging in development and a clean provider hook for production SMS gateways.
  - Created `AuthService` (`src/auth/auth.service.ts`) implementing `requestOtp`, unified `verifyOtp` (login + first-time registration with automatic `student` role assignment), and `getMe`.
  - Created `JwtAuthGuard`, `RolesGuard`, `@Roles()`, and `@CurrentUser()` (`src/auth/guards/`, `src/auth/decorators/`).
  - Created `AuthController` (`src/auth/auth.controller.ts`) and `AuthModule` (`src/auth/auth.module.ts`), registered in `AppModule`.
  - Configured `.env.local`, `.env.prod`, `.env.example`, `.gitignore` (added `.env.prod`), and `ConfigModule` `envFilePath`.
  - Documented all 3 endpoints in `docs/02-api-contract.md` and verified end-to-end via live HTTP requests (`request-otp` -> `verify-otp` -> `me`).
- **Key Business Rules Implemented:**
  - 60-second OTP cooldown (`429 Too Many Requests`), previous unused OTP invalidation, 2-minute expiry, cryptographic `randomInt(100000, 1000000)`.
  - New users require `fullName` (checked before consuming OTP) and automatically receive the `student` role.
  - Banned users (`isBanned: true`) are blocked with `403 Forbidden`.
- **Next Step:** Design and implement the next domain batch in `prisma/schema.prisma` (e.g. `InstructorProfile`, `Course`, `CourseLesson`, `Enrollment`, and `LiveClass`).

### Phase 4 (Step 1): `InstructorProfile` & `InstructorsModule`
- **Completed:**
  - Added `InstructorProfile` model (`instructor_profiles`) in `prisma/schema.prisma` with 1-to-1 `userId` (`@unique`, cascade delete), `slug` (`@unique`), `birthDate` (`birth_date`), `languages` (`Json`), `certificates` (`Json?`), and synced `docs/01-architecture-and-db.md`.
  - Applied schema to PostgreSQL via `prisma contract emit` + `prisma db update`.
  - Created `InstructorsModule`, `InstructorsService`, `InstructorsController`, and DTOs (`ApplyInstructorDto`, `UpdateInstructorProfileDto` via `PartialType`, `VerifyInstructorDto`).
  - Verified live via smoke test (`POST /instructors/apply` + `GET /instructors/me`) confirming automatic `age` computation from `birthDate`.
  - Documented all 6 endpoints in `docs/02-api-contract.md`.
- **Key Business Rules Implemented:**
  - Computed `age` dynamically from `birthDate` on every profile response (never storing stale age in DB).
  - Public endpoints only expose `isVerified: true` profiles; admin verification (`PATCH /instructors/:id/verify`) automatically grants the `instructor` role in `user_roles`.
- **Next Step:** Design and implement Recorded Courses (`Course`, `CourseLesson`, `Enrollment`) and `CoursesModule`.

### Phase 4 (Step 2): Recorded Courses, Lessons & Enrollments (`CoursesModule`)
- **Completed:**
  - Added `Course` (with optional `discountPrice`), `CourseLesson`, and `Enrollment` models in `prisma/schema.prisma`, synced `docs/01-architecture-and-db.md`, and applied to PostgreSQL via `prisma contract emit` + `prisma db update`.
  - Added `OptionalJwtAuthGuard` (`src/auth/guards/optional-jwt-auth.guard.ts`) so public course pages can detect enrolled students without rejecting guests.
  - Created `CoursesModule`, `CoursesService`, `CoursesController`, and DTOs (`CreateCourseDto`, `UpdateCourseDto`, `CreateLessonDto`, `UpdateLessonDto`).
  - Verified live via smoke test confirming automatic `finalPrice`, `savingsAmount`, `discountPercent` computation and masking of paid lesson `videoUrl` (`isLocked: true`) for non-enrolled guests.
  - Documented all 8 endpoints in `docs/02-api-contract.md`.
- **Key Business Rules Implemented:**
  - `discountPrice` must be strictly less than `price`; pricing fields (`finalPrice`, `savingsAmount`, `discountPercent`) are dynamically calculated.
  - Paid lesson `videoUrl` and `attachmentUrl` are masked unless `isFreePreview` is true or the user is actively enrolled / course owner / admin.
  - Only verified instructors can create courses; only the owning instructor or admin can edit courses and manage lessons.
- **Next Step:** Design and implement Live Classes (`LiveClass`, `LiveClassEnrollment`) or Free Discussion Sessions (`DiscussionSession`, `DiscussionBooking`).

### SEO Update: `metaTitle` & `metaDescription`
- **Completed:**
  - Added optional `metaTitle` (`meta_title`, max 70 chars) and `metaDescription` (`meta_description`, max 170 chars) to `InstructorProfile` and `Course` in `prisma/schema.prisma`, `docs/01-architecture-and-db.md`, DTOs, and services.
  - Applied schema update to PostgreSQL via `prisma contract emit` + `prisma db update` and verified `pnpm run build`.
- **Next Step:** Implement Live Classes (`LiveClass` with `slug`, `metaTitle`, `metaDescription`, and `LiveClassEnrollment`) or Free Discussion Sessions.

### Phase 5 (Step 1): Free Discussions (`FreeDiscussion`, `DiscussionBooking`) & Course Discussion Bonus
- **Completed:**
  - Added `freeDiscussionBonus` (`free_discussion_bonus`, default `0`) to `Course` in `prisma/schema.prisma`, `docs/01-architecture-and-db.md`, `CreateCourseDto`, and `CoursesService` so courses can gift discussion credits upon purchase.
  - Added `FreeDiscussion` (`free_discussions`, including `questions Json?`) and `DiscussionBooking` (`discussion_bookings`) to `prisma/schema.prisma`, synced `docs/01-architecture-and-db.md`, and applied to PostgreSQL via `prisma contract emit` + `prisma db update`.
  - Created `DiscussionsModule`, `DiscussionsService`, `DiscussionsController`, and DTOs (`CreateDiscussionDto`, `UpdateDiscussionDto`).
  - Verified live via smoke test confirming `meetingUrl` masking for guests, 1-credit deduction + `meetingUrl` unlock on booking, and 1-credit refund on pre-start cancellation.
  - Documented all 7 endpoints in `docs/02-api-contract.md`.
- **Key Business Rules Implemented:**
  - `meetingUrl` is hidden (`null`) unless the requester holds an active booking, owns the session, or is an `admin`.
  - Capacity check (`bookedCount < maxCapacity`), duplicate-booking prevention (`@@unique([userId, discussionId])`), and re-booking after cancellation are all handled cleanly.
  - Cancelling before `startAt` refunds 1 credit when `accessType === "free_credit"`.
- **Next Step:** Implement Live Classes (`LiveClass` with SEO + `LiveClassEnrollment`) and then Commerce (`Coupon` & `Order` with fulfillment hook granting enrollments + `freeDiscussionBonus` credits).

### Phase 6 (Final): Complete 19-Table Schema & All Remaining Modules (`LiveClasses`, `Orders`, `Podcasts`, `Comments`, `Placement`, `SEO`)
- **Completed:**
  - Added all remaining 9 models (`LiveClass`, `LiveClassEnrollment`, `Coupon`, `Order`, `Podcast`, `Comment`, `PlacementTest`, `PlacementQuestion`, `PlacementAttempt`) to `prisma/schema.prisma` (with SEO fields `slug`, `metaTitle`, `metaDescription` and `discountPrice` / `freeDiscussionBonus` on `LiveClass`), synced `docs/01-architecture-and-db.md`, and applied all 36 operations to PostgreSQL via `prisma contract emit` + `prisma db update`.
  - Implemented `LiveClassesModule` (`src/live-classes/`), `OrdersModule` (`src/orders/`), `PodcastsModule` (`src/podcasts/`), `CommentsModule` (`src/comments/`), `PlacementModule` (`src/placement/`), and `SeoModule` (`src/seo/`), registered all 10 domain modules in `src/app.module.ts`.
  - Verified clean build (`pnpm run build`) and live end-to-end smoke test covering order creation with percentage coupon, receipt submission, admin approval triggering enrollment + `freeDiscussionBonus` credit grant, placement test server-side grading (`A1`–`C2`), and `GET /api/v1/seo/sitemap`.
  - Documented every endpoint in `docs/02-api-contract.md`.
- **Key Business Rules Implemented:**
  - Unified polymorphic checkout (`orders`) supporting both recorded courses and live classes, coupon validation, card-to-card approval workflow, and automatic fulfillment hook.
  - Polymorphic nested comment trees with admin moderation (`isApproved`).
  - Cheat-proof placement tests (correct answers never exposed on `GET`) with automated CEFR level determination.
  - Dynamic SEO sitemap endpoint for frontend `sitemap.xml` generation.
- **Next Step:** Connect `english-frontend` using `docs/02-api-contract.md` or `http://localhost:4000/docs`, and wire a real SMS provider in `src/auth/sms.service.ts` + payment gateway before production launch.

### Phase 7: AI Language Tutor Module (`AiModule` with Vercel AI SDK)
- **Completed:**
  - Installed `@nestjs/throttler` alongside existing `ai` and `@ai-sdk/openai` packages via `pnpm`, and documented `AI_API_KEY`, `AI_BASE_URL`, and `AI_MODEL` in `.env.example`.
  - Created `AiModule` in `src/ai/` (`ai.module.ts`, `ai.controller.ts`, `ai.service.ts`, `dto/ai-chat.dto.ts`, `prompts/tutor-system-prompt.ts`, `guards/ai-user-throttler.guard.ts`) and registered it in `src/app.module.ts`.
  - Implemented `POST /api/v1/ai/chat` protected by `JwtAuthGuard` and per-user `AiUserThrottlerGuard` (20 requests/hour per authenticated user), validating up to 20 recent messages, `language` (`english` | `german`), `level` (`A1`–`C2`), and optional `scenario` (`general_chat` | `ielts_speaking` | `german_embassy` | `writing_review`).
  - Integrated Vercel AI SDK (`createOpenAI({ apiKey, baseURL }).chat(model)` + `convertToModelMessages` + `streamText` + `pipeUIMessageStreamToResponse(res)`) for full compatibility with `@ai-sdk/react` (`useChat`) and OpenAI-compatible providers (Groq, OpenRouter, AvalAI, Liara AI).
  - Added Swagger documentation and appended the full streaming API contract to `docs/02-api-contract.md`.
- **Key Business Rules Implemented:**
  - System prompt dynamically adapts target language, CEFR complexity (`A1`–`C2`), and coaching scenario, delivering short target-language responses plus polite Persian (`فارسی`) grammar corrections.
  - Supports both Vercel AI SDK `UIMessage` (`parts`) and classic `content` payloads while remaining strictly compatible with global `ValidationPipe({ forbidNonWhitelisted: true })`.
  - Per-user rate limiting prevents abuse of external LLM quota without affecting other endpoints.
- **Next Step:** Configure `AI_API_KEY`, `AI_BASE_URL`, and `AI_MODEL` in `.env.local` / `.env.prod` and connect the frontend AI Tutor chat UI using `@ai-sdk/react` (`useChat`).
