# Frontend API Contract & Integration Reference

> **AI Agent Instructions:**
> This is a living API reference document maintained for the **Frontend team**.
> Whenever you create, modify, or deprecate an API endpoint, **append** a new section below using the exact template format shown below.
> - **Do NOT delete or overwrite** existing documented endpoints unless updating a changed route.
> - Always include exact HTTP methods, full route paths, authentication/role requirements, request payloads/query params, and realistic JSON response & error examples.

## Global API Conventions
- **Base URL:** `/api/v1`
- **Authentication:** `Authorization: Bearer <token>` (for protected routes)
- **Content-Type:** `application/json` (or `multipart/form-data` for receipt/file uploads)
- **Standard Error Format:**
  ```json
  {
    "success": false,
    "message": "Human-readable error summary",
    "errors": {
      "field_name": ["Validation error detail"]
    }
  }

---

## Authentication (`/api/v1/auth`)

### 1. Request OTP Code
- **Method & Path:** `POST /api/v1/auth/request-otp`
- **Authentication:** Public
- **Rate Limit:** 60 seconds cooldown per phone number (`429 Too Many Requests`)
- **Request Body:**
  ```json
  {
    "phone": "09123456789"
  }
  ```
- **Success Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "message": "OTP sent successfully",
      "expiresInSeconds": 120,
      "devCode": "855529"
    }
  }
  ```
  > Note: `devCode` is only returned when `NODE_ENV=development` and is omitted in production.
- **Error Example (`400 Bad Request`):**
  ```json
  {
    "success": false,
    "message": "Validation failed",
    "errors": {
      "phone": ["Phone number must be a valid 11-digit mobile number (e.g. 09123456789)"]
    }
  }
  ```

### 2. Verify OTP (Unified Login & Registration)
- **Method & Path:** `POST /api/v1/auth/verify-otp`
- **Authentication:** Public
- **Request Body:**
  ```json
  {
    "phone": "09123456789",
    "code": "855529",
    "fullName": "Ali Ahmadi"
  }
  ```
  > Note: `fullName` is required only when registering a new phone number; existing users may omit it.
- **Success Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "accessToken": "<jwt-access-token>",
      "isNewUser": true,
      "user": {
        "id": 1,
        "fullName": "Ali Ahmadi",
        "phone": "09123456789",
        "avatarUrl": null,
        "freeDiscussionCredits": 0,
        "roles": ["student"]
      }
    }
  }
  ```
- **Error Example (`401 Unauthorized`):**
  ```json
  {
    "success": false,
    "message": "Invalid or expired OTP code"
  }
  ```

### 3. Get Current Authenticated User
- **Method & Path:** `GET /api/v1/auth/me`
- **Authentication:** `Authorization: Bearer <token>` (Any authenticated role)
- **Success Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "id": 1,
      "fullName": "Ali Ahmadi",
      "phone": "09123456789",
      "avatarUrl": null,
      "freeDiscussionCredits": 0,
      "roles": ["student"],
      "createdAt": "2026-12-02T10:18:58.878Z"
    }
  }
  ```
- **Error Example (`401 Unauthorized`):**
  ```json
  {
    "success": false,
    "message": "Missing authorization token"
  }
  ```

---

## Instructors (`/api/v1/instructors`)

> Every instructor profile response automatically includes a computed `age` (`number | null`) derived live from `birthDate`.

### 1. List Verified Instructors
- **Method & Path:** `GET /api/v1/instructors`
- **Authentication:** Public
- **Query Parameters:** `language` (optional: `english` | `german`)
- **Success Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": [
      {
        "id": 1,
        "userId": 3,
        "headline": "IELTS & German Coach",
        "slug": "sara-mohammadi",
        "bio": "Experienced language teacher with 7 years of IELTS and Goethe prep.",
        "birthDate": "1994-05-12T00:00:00.000Z",
        "age": 32,
        "languages": ["english", "german"],
        "certificates": ["CELTA", "Goethe C1"],
        "experienceYears": 7,
        "introVideoUrl": null,
        "isVerified": true,
        "user": {
          "id": 3,
          "fullName": "Sara Mohammadi",
          "avatarUrl": null
        }
      }
    ]
  }
  ```

### 2. Get Verified Instructor by Slug
- **Method & Path:** `GET /api/v1/instructors/:slug`
- **Authentication:** Public
- **Error Example (`404 Not Found`):**
  ```json
  {
    "success": false,
    "message": "Instructor not found"
  }
  ```

### 3. Apply as an Instructor
- **Method & Path:** `POST /api/v1/instructors/apply`
- **Authentication:** `Authorization: Bearer <token>`
- **Request Body:**
  ```json
  {
    "headline": "IELTS & German Coach",
    "slug": "sara-mohammadi",
    "bio": "Experienced language teacher with 7 years of IELTS and Goethe prep.",
    "birthDate": "1994-05-12",
    "languages": ["english", "german"],
    "certificates": ["CELTA", "Goethe C1"],
    "experienceYears": 7,
    "introVideoUrl": "https://cdn.example.com/videos/sara-intro.mp4"
  }
  ```
- **Success Response (`201 Created`):** Returns the created profile with `isVerified: false` and computed `age`.

### 4. Get / Update Own Instructor Profile
- **Methods & Paths:** `GET /api/v1/instructors/me` and `PATCH /api/v1/instructors/me`
- **Authentication:** `Authorization: Bearer <token>`
- **Request Body (`PATCH`):** Partial fields from `ApplyInstructorDto`.

### 5. Verify / Revoke Instructor (Admin Only)
- **Method & Path:** `PATCH /api/v1/instructors/:id/verify`
- **Authentication:** `Authorization: Bearer <token>` (Role: `admin`)
- **Request Body:**
  ```json
  {
    "isVerified": true
  }
  ```
- **Business Rule:** Setting `isVerified: true` automatically assigns the `instructor` role in `user_roles` if not already assigned.

---

## Courses & Lessons (`/api/v1/courses`)

> Every course response automatically includes computed pricing fields: `finalPrice`, `savingsAmount`, and `discountPercent`.

### 1. List Published Courses
- **Method & Path:** `GET /api/v1/courses`
- **Authentication:** Public
- **Query Parameters:**
  - `language` (optional: `english` | `german`)
  - `level` (optional: `A1` | `A2` | `B1` | `B2` | `C1` | `C2`)
- **Success Response (`200 OK`):** Returns published courses with instructor summary, `lessons` count, and computed pricing.

### 2. Get My Enrolled Courses
- **Method & Path:** `GET /api/v1/courses/my-enrollments`
- **Authentication:** `Authorization: Bearer <token>`
- **Success Response (`200 OK`):** Returns active enrollments with full course summary and pricing.

### 3. Get Course Details & Syllabus
- **Method & Path:** `GET /api/v1/courses/:slug`
- **Authentication:** Optional (`Authorization: Bearer <token>`)
- **Security Rule:** For lessons where `isFreePreview: false`, `videoUrl` and `attachmentUrl` are masked as `null` (`isLocked: true`) unless the user has an active `Enrollment`, owns the course, or is an `admin`.
- **Success Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "id": 1,
      "title": "IELTS Speaking Master",
      "slug": "ielts-speaking-test",
      "price": 1500000,
      "discountPrice": 1050000,
      "finalPrice": 1050000,
      "savingsAmount": 450000,
      "discountPercent": 30,
      "isEnrolled": false,
      "lessons": [
        {
          "id": 1,
          "title": "Free Intro",
          "isFreePreview": true,
          "videoUrl": "https://cdn.example.com/free.mp4",
          "isLocked": false
        },
        {
          "id": 2,
          "title": "Paid Deep Dive",
          "isFreePreview": false,
          "videoUrl": null,
          "isLocked": true
        }
      ]
    }
  }
  ```

### 4. Create / Update Course (Verified Instructor or Admin)
- **Methods & Paths:** `POST /api/v1/courses` and `PATCH /api/v1/courses/:id`
- **Authentication:** `Authorization: Bearer <token>` (Role: `instructor` or `admin`)
- **Validation Rule:** If `discountPrice` is provided, it must be strictly less than `price`.

### 5. Manage Course Lessons (Owner Instructor or Admin)
- **Add Lesson:** `POST /api/v1/courses/:id/lessons`
- **Update Lesson:** `PATCH /api/v1/courses/lessons/:lessonId`
- **Delete Lesson:** `DELETE /api/v1/courses/lessons/:lessonId`
- **Authentication:** `Authorization: Bearer <token>` (Role: `instructor` or `admin`)

---

## SEO Fields Convention (Instructors, Courses, Live Classes, Podcasts)
All public indexable entities support optional SEO fields in create/update payloads and return them in responses:
- `metaTitle` (`string | null`, max 70 chars) — custom `<title>` tag; frontend should fall back to `title` / `headline` if `null`.
- `metaDescription` (`string | null`, max 170 chars) — custom `<meta name="description">`; frontend should fall back to `description` / `bio` excerpt if `null`.

---

## Free Discussions (`/api/v1/discussions`)

> `meetingUrl` is masked as `null` on public endpoints unless the user has an active booking (`status: "reserved"`), owns the session, or is an `admin`.
> Courses also support an optional `freeDiscussionBonus` (`int`, default `0`) defining how many `freeDiscussionCredits` are gifted to the student upon purchasing that course.

### 1. List Upcoming Discussion Sessions
- **Method & Path:** `GET /api/v1/discussions`
- **Authentication:** Optional (`Authorization: Bearer <token>`)
- **Query Parameters:** `language` (`english` | `german`), `level` (`A1`–`C2`)
- **Success Response (`200 OK`):** Returns scheduled sessions ordered by `startAt` asc with `bookedCount`, `remainingCapacity`, `isBooked`, `questions`, and conditional `meetingUrl`.

### 2. Get My Discussion Bookings
- **Method & Path:** `GET /api/v1/discussions/my-bookings`
- **Authentication:** `Authorization: Bearer <token>`
- **Success Response (`200 OK`):** Returns the authenticated user's bookings along with full session details and `meetingUrl`.

### 3. Get Single Discussion Session
- **Method & Path:** `GET /api/v1/discussions/:id`
- **Authentication:** Optional (`Authorization: Bearer <token>`)

### 4. Schedule / Update Discussion Session (Verified Instructor or Admin)
- **Create:** `POST /api/v1/discussions`
- **Update:** `PATCH /api/v1/discussions/:id`
- **Authentication:** `Authorization: Bearer <token>` (Role: `instructor` or `admin`)
- **Request Body (`POST`):**
  ```json
  {
    "topic": "Travel Stories & Cultural Differences",
    "questions": ["What is the most memorable trip you have ever taken?"],
    "startAt": "2026-12-10T18:00:00.000Z",
    "durationMinutes": 60,
    "maxCapacity": 8,
    "meetingUrl": "https://meet.google.com/abc-defg-hij",
    "language": "english",
    "level": "B1"
  }
  ```

### 5. Book a Seat in a Discussion Session
- **Method & Path:** `POST /api/v1/discussions/:id/book`
- **Authentication:** `Authorization: Bearer <token>`
- **Business Rule:** Verifies `remainingCapacity > 0` and `user.freeDiscussionCredits > 0`, deducts 1 credit, and returns `meetingUrl` + `remainingCredits`.
- **Success Response (`201 Created`):**
  ```json
  {
    "success": true,
    "data": {
      "booking": {
        "id": 1,
        "discussionId": 1,
        "userId": 6,
        "accessType": "free_credit",
        "status": "reserved"
      },
      "meetingUrl": "https://meet.google.com/secret-room",
      "remainingCredits": 0
    }
  }
  ```

### 6. Cancel a Booking
- **Method & Path:** `DELETE /api/v1/discussions/:id/book`
- **Authentication:** `Authorization: Bearer <token>`
- **Business Rule:** Allowed only before `startAt`; sets booking status to `"cancelled"` and refunds 1 credit if `accessType === "free_credit"`.
- **Success Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "cancelled": true,
      "creditRefunded": true,
      "remainingCredits": 1
    }
  }
  ```

---

## Live Classes (`/api/v1/live-classes`)

> Includes computed pricing (`finalPrice`, `savingsAmount`, `discountPercent`), `enrolledCount`, `remainingCapacity`, and `isEnrolled`. `meetingUrl` is masked as `null` unless the user is enrolled, owns the class, or is an `admin`.

- `GET /api/v1/live-classes` (Optional Auth; query: `language`, `level`, `classType=group|private`)
- `GET /api/v1/live-classes/my-enrollments` (Auth — student's active live classes with `meetingUrl`)
- `GET /api/v1/live-classes/:slug` (Optional Auth — details & SEO metadata)
- `POST /api/v1/live-classes` (Auth: `instructor` | `admin`)
- `PATCH /api/v1/live-classes/:id` (Auth: Owner `instructor` | `admin`)

---

## Orders & Coupons (`/api/v1/orders`)

### 1. Coupons (Admin Only)
- `POST /api/v1/orders/coupons` (Auth: `admin`) — `{ code, discountType: "percentage"|"fixed", discountValue, maxUses?, expiresAt?, isActive? }`
- `GET /api/v1/orders/coupons` (Auth: `admin`)

### 2. Create Order (Course or Live Class)
- **Method & Path:** `POST /api/v1/orders`
- **Authentication:** `Authorization: Bearer <token>`
- **Request Body:**
  ```json
  {
    "orderableType": "course",
    "orderableId": 1,
    "couponCode": "WELCOME20",
    "paymentMethod": "card_to_card"
  }
  ```
- **Success Response (`201 Created`):** Returns order snapshot with `originalAmount`, `discountAmount`, `finalAmount`, and `status` (`"pending"`, or `"paid"` if `finalAmount === 0`).

### 3. Submit Card-to-Card Receipt
- **Method & Path:** `PATCH /api/v1/orders/:id/receipt`
- **Authentication:** `Authorization: Bearer <token>` (Order owner)
- **Request Body:** `{ "receiptImageUrl": "https://cdn.example.com/receipt.jpg" }`
- **Effect:** Updates status to `"pending_approval"`.

### 4. Review Order & Automatic Fulfillment (Admin Only)
- **Method & Path:** `PATCH /api/v1/orders/:id/review`
- **Authentication:** `Authorization: Bearer <token>` (Role: `admin`)
- **Request Body:** `{ "decision": "paid" | "rejected", "adminNote": "Verified" }`
- **Fulfillment Hook (`paid`):** Increments `coupons.usedCount`, creates `Enrollment` or `LiveClassEnrollment`, and adds `freeDiscussionBonus` credits to `users.free_discussion_credits`.

### 5. List Orders
- `GET /api/v1/orders/my` (Auth — current user's orders)
- `GET /api/v1/orders?status=pending_approval` (Auth: `admin`)

---

## Podcasts (`/api/v1/podcasts`)

- `GET /api/v1/podcasts` (Public; query: `language`, `level` — published episodes only)
- `GET /api/v1/podcasts/:slug` (Public — full SEO `transcription`, `audioUrl`, `metaTitle`, `metaDescription`)
- `POST /api/v1/podcasts` (Auth: `admin` | `instructor`)
- `PATCH /api/v1/podcasts/:id` (Auth: `admin` | `instructor`)
- `DELETE /api/v1/podcasts/:id` (Auth: `admin`)

---

## Comments (`/api/v1/comments`)

- `GET /api/v1/comments?commentableType=course|podcast&commentableId=1` (Public — returns approved nested comment trees with `replies[]`)
- `POST /api/v1/comments` (Auth — `{ commentableType, commentableId, parentId?, body }`; created with `isApproved: false`)
- `GET /api/v1/comments/pending` (Auth: `admin` — moderation queue)
- `PATCH /api/v1/comments/:id/approve` (Auth: `admin`)
- `DELETE /api/v1/comments/:id` (Auth: `admin`)

---

## Placement Tests (`/api/v1/placement-tests`)

- `GET /api/v1/placement-tests` (Public; optional `language=english|german`)
- `GET /api/v1/placement-tests/:slug` (Public — returns ordered questions with `correctOptionIndex` hidden)
- `POST /api/v1/placement-tests/:id/submit` (Auth — `{ answers: [{ questionId, selectedOptionIndex }] }` -> returns `{ attempt: { score, maxScore, determinedLevel }, percentage }`)
- `GET /api/v1/placement-tests/my-attempts` (Auth)
- `POST /api/v1/placement-tests` (Auth: `admin` | `instructor`)
- `POST /api/v1/placement-tests/:id/questions` (Auth: `admin` | `instructor`)

---

## SEO Sitemap (`/api/v1/seo/sitemap`)

- **Method & Path:** `GET /api/v1/seo/sitemap`
- **Authentication:** Public
- **Success Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "instructors": [{ "slug": "sara-mohammadi", "updatedAt": "..." }],
      "courses": [{ "slug": "ielts-speaking-band-8", "updatedAt": "..." }],
      "liveClasses": [{ "slug": "ielts-intensive-cohort", "updatedAt": "..." }],
      "podcasts": [{ "slug": "everyday-english-idioms-ep-1", "updatedAt": "..." }],
      "placementTests": [{ "slug": "general-english-placement", "updatedAt": "..." }]
    }
  }
  ```

---

## AI Language Tutor (`/api/v1/ai`)

### 1. Stream AI Tutor Chat (`@ai-sdk/react` `useChat` Compatible)
- **Method & Path:** `POST /api/v1/ai/chat`
- **Authentication:** `Authorization: Bearer <token>` (Any authenticated role)
- **Rate Limit:** 20 requests per hour per authenticated user (`429 Too Many Requests`)
- **Request Body:**
  ```json
  {
    "messages": [
      {
        "id": "msg_1",
        "role": "user",
        "parts": [
          {
            "type": "text",
            "text": "Hi! Yesterday I go to the park and meet my friend."
          }
        ]
      }
    ],
    "language": "english",
    "level": "B1",
    "scenario": "general_chat"
  }
  ```
  - `messages` (**required**): Array of 1 to 20 recent chat messages. Supports both Vercel AI SDK `UIMessage` (`{ id?, role, parts: [{ type: "text", text }], metadata? }`) and classic `{ role, content }` formats.
  - `language` (**required**): `"english"` | `"german"`
  - `level` (**required**): `"A1"` | `"A2"` | `"B1"` | `"B2"` | `"C1"` | `"C2"`
  - `scenario` (optional, default `"general_chat"`): `"general_chat"` | `"ielts_speaking"` | `"german_embassy"` | `"writing_review"`
  - Optional transport fields automatically sent by `@ai-sdk/react` (`id`, `trigger`, `messageId`) are accepted.
- **Success Response (`200 OK` — Streaming):**
  - **Content-Type:** `text/event-stream; charset=utf-8` (Vercel AI SDK UI Message Stream via `pipeUIMessageStreamToResponse`, bypassing the standard `{ success, data }` JSON wrapper).
  - **Behavior:** Replies concisely in the target language (`english` or `german`) matched to the learner's CEFR level and selected scenario, followed by polite grammar/vocabulary corrections in Persian (`**💡 اصلاح و نکته:**`).
- **Frontend Integration Example (`@ai-sdk/react`):**
  ```ts
  import { useChat } from '@ai-sdk/react';
  import { DefaultChatTransport } from 'ai';

  const { messages, sendMessage, status } = useChat({
    transport: new DefaultChatTransport({
      api: `${process.env.NEXT_PUBLIC_API_URL}/api/v1/ai/chat`,
      headers: { Authorization: `Bearer ${accessToken}` },
      body: { language: 'english', level: 'B1', scenario: 'general_chat' },
    }),
  });
  ```
- **Error Example (`400 Bad Request`):**
  ```json
  {
    "success": false,
    "message": "Validation failed",
    "errors": {
      "messages": ["A maximum of 20 recent messages is allowed per request"]
    }
  }
  ```
- **Error Example (`401 Unauthorized`):**
  ```json
  {
    "success": false,
    "message": "Missing authorization token"
  }
  ```
- **Error Example (`429 Too Many Requests`):**
  ```json
  {
    "success": false,
    "message": "ThrottlerException: Too Many Requests"
  }
  ```
- **Error Example (`503 Service Unavailable`):**
  ```json
  {
    "success": false,
    "message": "AI tutor service is not configured (missing AI_API_KEY)"
  }
  ```
