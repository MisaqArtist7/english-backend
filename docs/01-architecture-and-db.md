# Project Specification: Online Language Learning Platform (English & German)

Act as a Senior Full-Stack Software Architect. We are building a production-ready online language learning platform supporting both **English** and **German** courses, live classes, free discussion sessions, SEO-optimized podcasts, placement tests, and a flexible commerce system.

**Tech Stack:** [INSERT YOUR STACK HERE, e.g., Laravel / Node.js / Django + MySQL / PostgreSQL]

---

## 1. Core Business Logic & Domain Rules

1. **Authentication & RBAC (Multi-Role System):**
   - Users authenticate via phone number and OTP (`otp`).
   - Users can hold multiple roles simultaneously (`student`, `instructor`, `admin`) via the `user_roles` pivot table.
   - Users with the `instructor` role have an extended `instructor_profiles` record containing their bio, languages (`json`), certificates (`json`), intro video, and admin verification status (`is_verified`).

2. **Free Discussion Sessions (`discussion_sessions` & `discussion_bookings`):**
   - Verified instructors schedule free or credit-based group speaking sessions with a `max_capacity`.
   - New or eligible students receive `free_discussion_credits` in their `users` record.
   - Booking a session creates a `discussion_bookings` record (enforcing a unique constraint on `(user_id, discussion_id)` to prevent duplicate bookings).

3. **Recorded Courses vs. Live Online Classes:**
   - **Recorded Courses (`courses`, `course_lessons`, `enrollments`):** Self-paced video courses ordered by `sort_order`. Lessons support `is_free_preview` and downloadable `attachment_url`. Unique constraint on `(course_id, slug)` and `(course_id, user_id)` for enrollments.
   - **Live Classes (`live_classes`, `live_class_enrollments`):** Scheduled cohort-based (`group`) or 1-on-1 (`private`) online classes via meeting links (`meeting_url`) with `max_capacity`, `total_sessions`, and `schedule_description`. Unique constraint on `(user_id, live_class_id)`.

4. **Commerce, Coupons & Dual Payment Flow (`coupons`, `orders`):**
   - `orders` uses a polymorphic pattern (`orderable_type`: `'course'` | `'live_class'`, `orderable_id`) so a single checkout flow handles both recorded courses and live classes.
   - Supports usage-limited discount codes (`coupons` with `max_uses`, `used_count`, `expires_at`).
   - **Phase 1 Payment (`card_to_card`):** User uploads a transfer receipt (`receipt_image_url`), setting order status to `'pending_approval'`. Admin reviews and approves (`'paid'`) or rejects (`'rejected'` with `admin_note`).
   - **Phase 2 Payment (`gateway`):** Ready for online payment gateway integration using `ref_id`.
   - **Fulfillment Hook:** Whenever an order transitions to `'paid'`, automatically increment `coupons.used_count` (if a coupon was applied) and create the corresponding record in `enrollments` or `live_class_enrollments`.

5. **SEO Content & Nested Comments (`podcasts`, `comments`):**
   - `podcasts` stores external audio links (`audio_url`) alongside full text `transcription` (`TEXT`/`LONGTEXT`) for SEO indexing.
   - `comments` is polymorphic (`commentable_type`: `'podcast'` | `'course'`, `commentable_id`) and supports nested replies via self-referencing `parent_id`, requiring admin moderation (`is_approved`) before public display.

6. **Automated Placement Tests (`placement_tests`, `placement_questions`, `placement_attempts`):**
   - Multiple-choice tests per language (`english`, `german`). Questions store choices in a `json` array (`options`) and validate against `correct_option_index` on the backend to calculate `score` and assign `determined_level` (e.g., `A1`–`C2`).

---

## 2. Complete Database Schema (DBML)

Use the following exact schema to generate migrations, models, relationships, indexes, and constraints:

```dbml
Table users {
  id int [pk, increment]
  full_name varchar [not null]
  phone varchar [unique, not null]
  avatar_url varchar [null]
  free_discussion_credits int [default: 0, not null]
  is_banned boolean [default: false, not null]
  created_at timestamp
  updated_at timestamp
}

Table roles {
  id int [pk, increment]
  name varchar [unique, not null]
  label varchar [not null]
  description varchar [null]
}

Table user_roles {
  user_id int [not null, ref: > users.id]
  role_id int [not null, ref: > roles.id]

  indexes {
    (user_id, role_id) [pk]
  }
}

Table otp {
  id int [pk, increment]
  phone varchar [not null]
  otp_code varchar [not null]
  is_used boolean [default: false, not null]
  expires_at timestamp [not null]
  created_at timestamp
  updated_at timestamp

  indexes {
    (phone, is_used)
  }
}

Table instructor_profiles {
  id int [pk, increment]
  user_id int [unique, not null, ref: - users.id]
  headline varchar [not null]
  slug varchar [unique, not null]
  bio text [not null]
  birth_date timestamp [null]
  languages json [not null]
  certificates json [null]
  experience_years int [default: 0]
  intro_video_url varchar [null]
  meta_title varchar [null]
  meta_description varchar [null]
  is_verified boolean [default: false, not null]
  created_at timestamp
  updated_at timestamp
}

Table free_discussions {
  id int [pk, increment]
  instructor_id int [not null, ref: > instructor_profiles.id]
  topic varchar [not null]
  questions json [null]
  start_at timestamp [not null]
  duration_minutes int [not null]
  max_capacity int [not null]
  language varchar [not null]
  level varchar [not null]
  meeting_url varchar [not null]
  status varchar [default: 'scheduled', not null]
  created_at timestamp
  updated_at timestamp
}

Table discussion_bookings {
  id int [pk, increment]
  discussion_id int [not null, ref: > free_discussions.id]
  user_id int [not null, ref: > users.id]
  access_type varchar [not null]
  status varchar [default: 'reserved', not null]
  created_at timestamp

  indexes {
    (user_id, discussion_id) [unique]
  }
}

Table courses {
  id int [pk, increment]
  instructor_id int [not null, ref: > instructor_profiles.id]
  title varchar [not null]
  slug varchar [unique, not null]
  description text [not null]
  thumbnail_url varchar [not null]
  language varchar [not null]
  level varchar [not null]
  price int [not null]
  discount_price int [null]
  free_discussion_bonus int [default: 0, not null]
  meta_title varchar [null]
  meta_description varchar [null]
  status varchar [default: 'draft', not null]
  created_at timestamp
  updated_at timestamp
}

Table course_lessons {
  id int [pk, increment]
  course_id int [not null, ref: > courses.id]
  title varchar [not null]
  slug varchar [not null]
  description text [null]
  video_url varchar [not null]
  is_free_preview boolean [default: false, not null]
  attachment_url varchar [null]
  sort_order int [not null]
  duration_minutes int [not null]
  created_at timestamp
  updated_at timestamp

  indexes {
    (course_id, slug) [unique]
  }
}

Table enrollments {
  id int [pk, increment]
  user_id int [not null, ref: > users.id]
  course_id int [not null, ref: > courses.id]
  enrolled_at timestamp [not null]
  status varchar [default: 'active', not null]

  indexes {
    (course_id, user_id) [unique]
  }
}

Table live_classes {
  id int [pk, increment]
  instructor_id int [not null, ref: > instructor_profiles.id]
  title varchar [not null]
  slug varchar [unique, not null]
  description text [null]
  class_type varchar [not null]
  language varchar [not null]
  level varchar [not null]
  max_capacity int [not null]
  total_sessions int [not null]
  schedule_description varchar [not null]
  starts_at timestamp [not null]
  ends_at timestamp [not null]
  meeting_url varchar [not null]
  price int [not null]
  discount_price int [null]
  free_discussion_bonus int [default: 0, not null]
  meta_title varchar [null]
  meta_description varchar [null]
  status varchar [default: 'open', not null]
  created_at timestamp
  updated_at timestamp
}

Table live_class_enrollments {
  id int [pk, increment]
  user_id int [not null, ref: > users.id]
  live_class_id int [not null, ref: > live_classes.id]
  enrolled_at timestamp [not null]
  status varchar [default: 'active', not null]

  indexes {
    (user_id, live_class_id) [unique]
  }
}

Table coupons {
  id int [pk, increment]
  code varchar [unique, not null]
  discount_type varchar [not null]
  discount_value int [not null]
  max_uses int [null]
  used_count int [default: 0, not null]
  expires_at timestamp [null]
  is_active boolean [default: true, not null]
  created_at timestamp
}

Table orders {
  id int [pk, increment]
  user_id int [not null, ref: > users.id]
  orderable_id int [not null]
  orderable_type varchar [not null]
  coupon_id int [null, ref: - coupons.id]
  original_amount int [not null]
  discount_amount int [default: 0, not null]
  final_amount int [not null]
  payment_method varchar [default: 'card_to_card', not null]
  receipt_image_url varchar [null]
  ref_id varchar [null]
  status varchar [default: 'pending', not null]
  admin_note varchar [null]
  paid_at timestamp [null]
  created_at timestamp

  indexes {
    (orderable_type, orderable_id)
  }
}

Table podcasts {
  id int [pk, increment]
  title varchar [not null]
  slug varchar [unique, not null]
  description text [null]
  transcription text [not null]
  audio_url varchar [not null]
  cover_image_url varchar [null]
  episode_number int [null]
  language varchar [not null]
  level varchar [not null]
  duration_minutes int [null]
  meta_title varchar [null]
  meta_description varchar [null]
  status varchar [default: 'draft', not null]
  created_at timestamp
  updated_at timestamp
}

Table comments {
  id int [pk, increment]
  user_id int [not null, ref: > users.id]
  parent_id int [null, ref: - comments.id]
  commentable_id int [not null]
  commentable_type varchar [not null]
  body text [not null]
  is_approved boolean [default: false, not null]
  created_at timestamp
  updated_at timestamp

  indexes {
    (commentable_type, commentable_id)
  }
}

Table placement_tests {
  id int [pk, increment]
  title varchar [not null]
  slug varchar [unique, not null]
  description text [null]
  language varchar [not null]
  duration_minutes int [null]
  meta_title varchar [null]
  meta_description varchar [null]
  is_active boolean [default: true, not null]
  created_at timestamp
  updated_at timestamp
}

Table placement_questions {
  id int [pk, increment]
  test_id int [not null, ref: > placement_tests.id]
  question_text text [not null]
  options json [not null]
  correct_option_index int [not null]
  points int [default: 1, not null]
  sort_order int [not null]
}

Table placement_attempts {
  id int [pk, increment]
  user_id int [not null, ref: > users.id]
  test_id int [not null, ref: > placement_tests.id]
  score int [not null]
  max_score int [not null]
  determined_level varchar [not null]
  completed_at timestamp [not null]
}