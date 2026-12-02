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
