# SpeakUp Admin Panel 2.0

## Included modules
- Overview: user counts, 30-day active users, premium/free split, approved-payment revenue, sessions, today's AI counter, registrations today, pending payments, open feedback.
- Users: search, status filters, CSV export, grant 30-day Premium, delete non-admin accounts.
- Subscriptions: active/expired Premium accounts and expiry dates.
- AI Usage: today's per-user AI counter.
- Analytics: 14-day registration and speaking-session summaries, premium conversion and approved-payment revenue.
- Feedback & Support: list and update tickets, admin replies, and create internal tickets.

## API additions
- `GET /api/admin/overview`
- `GET /api/admin/subscriptions`
- `GET /api/admin/ai-usage`
- `GET /api/admin/analytics`
- `GET /api/admin/feedback`
- `POST /api/admin/feedback`
- `POST /api/admin/feedback/:id`
- `POST /api/feedback` (authenticated user submission)

All `/api/admin/*` endpoints use the existing `adminAuth` middleware. User feedback submission uses the existing authenticated user middleware; the email is taken from the authenticated account, not from the request body.

## Data limitations
The current app stores its main state in the `state` collection/document. This update keeps that architecture and adds a `feedback` array to the persisted state. AI usage currently stores daily counters, not a complete event history, so the AI Usage module intentionally reports today's counters and does not fabricate historical usage or provider costs. Analytics are derived from the existing user creation dates, retained speaking sessions, and approved payment records. Session history is limited by the existing application behavior.

## Notes
- Existing admin login and user-management/payment endpoints are retained.
- Feedback admin replies are stored in the ticket record; outbound email notifications are not implemented in this update.
- Run `npm ci`, then `npm run build` before deploying. Keep all production secrets in hosting environment variables, never in the ZIP or source control.
