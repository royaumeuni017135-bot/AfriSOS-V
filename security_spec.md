# AfriSOS Intelligence Security Spec

## 1. Data Invariants
- Only the Founder (authenticated user with Firebase custom claim `supremeFounder == true`) can create, update, or delete documents in the `/situations` collection.
- Anyone (authenticated or unauthenticated) can read situations.
- Users who are not the Founder cannot modify calculated/intelligent metrics, including `confidenceScore`, administrative `status`, `sourceCount`, or `confirmationCount`. In fact, non-Founders are blocked from ALL writes to this collection.

## 2. The "Dirty Dozen" Payloads (Adversarial Test Suite)
Below are 12 malicious payloads designed to attempt to break Identity, Integrity, or State in `/situations`:

1. **Unauthenticated Creation**: Anonymous user attempting to publish a fake critical situation.
2. **Authenticated Non-Founder Creation**: A standard authenticated user (`user_456`) attempting to create a situation.
3. **Admin Claim Spoofing**: A user trying to set a custom claim `role: "FOUNDER"` in their payload to bypass verification.
4. **Identity Spoofing**: A user attempting to write a situation claiming they are the founder, without the `supremeFounder` custom claim.
5. **Score Hijacking**: A user trying to force a `confidenceScore` of `100` on a fake situation.
6. **Administrative Status Shortcutting**: A user trying to set a situation's `status` to `RESOLVED` directly without authority.
7. **Source Count Manipulation**: A malicious actor attempting to increment `sourceCount` to `99` to trigger false alarms.
8. **Confirmation Count Poisoning**: A user attempting to spoof the community `confirmationCount`.
9. **Zombie Field Injection**: Injecting a "ghost field" `isAdminGranted: true` into a situation's payload.
10. **Unbounded ID Poisoning**: Attempting to create a situation with a 2MB long corrupted string as the document ID.
11. **Immutability Bypass**: Trying to alter the `createdAt` or `firstDetectedAt` timestamp of an existing situation.
12. **Unauthenticated Deletion**: An anonymous or standard user attempting to delete an active situation from the database.

## 3. Test Runner Concept
The tests verify that all the "Dirty Dozen" payloads above return `PERMISSION_DENIED` under all conditions unless verified with the custom claim `supremeFounder == true`.
