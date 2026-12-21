# BrushTime publisher rollout

Deploy the API first, then the web app in the same maintenance window. Old clients cannot load protected pages. Back up the database and confirm that an ADMIN account can sign in before deploying. Retain the existing JWT secret and database settings. No new packages are needed.

## Render server settings

- PUBLIC_APP_URL should be https://brush-time-stories.netlify.app with no trailing slash. Use an HTTPS staging origin when testing. Include that origin in the server CORS allowlist.
- RESEND_API_KEY is a server-only sending key.
- MAIL_FROM is a sender address on a verified Resend domain. Disable email click tracking and never log recovery URLs. Check delivery with an inbox you control.
- Without mail configuration the invitation and forgot-password routes return 503. Existing sign-in continues to work.
- Start with one server instance. Rate limits are per process and reset on restart. Configure trusted proxy handling for your actual deployment and a shared limiter before scaling. Verify R2 is private and purge previously cached public responses. Review server and storage logs for earlier access.
- Run node --test server/src/access.test.js and npm run build from the project root. Tests use simulated mail, database and object storage. Test real delivery and persistence on staging.

## Netlify settings

Keep VITE_API_URL set to the Render API origin. Set VITE_OPERATOR_NAME, VITE_PRIVACY_EMAIL and VITE_POLICY_DATE to public, approved values and rebuild. Leave secrets out of VITE variables. The policy pages display a draft warning until these fields are set. The warning is not a legal review or a launch gate.

## First publisher

1. Use /admin with an existing administrator. Review existing staff records. Old ADMIN accounts retain full admin rights. Do not share an admin account or invite an existing admin as a publisher.
2. Open Publisher invitations. Verify the recipient independently. Enter the email and send. Repeat for a pending invite to replace the previous link. Each invitation lasts 24 hours. The recipient opens the link once, accepts the terms, chooses a password and signs in at /publisher. The password form clears the link from browser history. Reopen the email link if the form is refreshed.
3. Existing stories keep their saved status. Old uploads were stored as drafts. Locate Sally and Anastasia, choose Assign publisher, enter the activated address and double-check it. This is a one-way handoff from the UI. It grants publication and permanent deletion rights. The book ID and link remain unchanged.
4. Bob can publish the book for all logged-in readers. New uploads start as drafts. Use Unpublish to hide a book. Deletion removes stored pages and the database record. Keep an independent original. Administrators retain control over all titles.
5. Verify with separate browser profiles for a reader, the publisher and another publisher. Confirm the reader sees only published stories, the second publisher cannot manage the first publisher’s work, and the original reader URL works after publication. Verify live page loading, narration, recovery and old-session rejection. Do not test deletion on a real title.
6. /forgot-password is for readers. /forgot-password?kind=staff serves publishers and administrators. Links last 20 minutes. Reader and staff credentials remain independent even at the same address.

## Before inviting families

Confirm the operator, privacy officer, monitored contact, hosting locations, subprocessors, account closure, retention and backup schedules, complaint handling and incident response. Review the drafts at /privacy and /terms with a qualified adviser for the launch jurisdictions. Confirm publication and narration rights with each publisher. Adult checkboxes are self-attestations, not verified parental consent. The app does not record versioned acceptance. Consider stronger staff authentication and sign-in email verification before a wider rollout.
