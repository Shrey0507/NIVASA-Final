# NIVASA checkpoint — 2026-12-08

## Recovery point
- Default branch: `main`
- Snapshot branch created before Firebase Cloud Messaging work: `backup/pre-fcm-2026-12-08`
- This branch is intentionally an unchanged copy of `main` at checkpoint creation.
- No FCM-related changes have yet been made at checkpoint time.

## Planned FCM implementation (opt-in, no paid messaging)
- Web push using Firebase Cloud Messaging.
- Only add client registration and permission flow after user opt-in.
- Store device token server-side under authenticated student identity; never expose service-account credentials or FCM server credentials in frontend.
- Notification event delivery should be server-side for grievance reply/status updates.
- Ensure token revocation/unregister, duplicate-token handling, and preference control.
- No SMS/WhatsApp integration; those are paid/third-party channels.

## Caution
A Git branch checkpoint is the recovery source of truth. ChatGPT memory is not a reliable backup for code. No build/deploy/test was performed at checkpoint.
