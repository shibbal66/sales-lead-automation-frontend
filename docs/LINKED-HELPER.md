# Linked Helper frontend

Open **Campaigns → a campaign → LinkedIn outreach → Open Linked Helper**.

1. Generate an incoming webhook in the desired Linked Helper Cloud Storage campaign, start the campaign (for the Multi-campaigns runner queue), enable Stand by mode, and keep Linked Helper running. Note Linked Helper's operational limits: cap URL-loaded profiles at **40/24h** to avoid LinkedIn logouts, and note that Standard plans cap webhooks at **20 profiles/day**.
2. Save the webhook URL in the panel. The input is masked and cleared after saving. Existing URLs are never retrieved, stored in browser storage, or prefilled. Replacing a webhook does not reset enrollment history. Optional `VITE_LINKED_HELPER_ALLOWED_HOSTS` can align client-side domain validation with backend `LINKED_HELPER_ALLOWED_HOSTS`.
3. Choose assigned campaign leads, up to 10 on a page. Each lead must have a valid LinkedIn (`linkedin.com/in/` or Sales Navigator) profile URL in the backend lead pool. Cross-page claim status and cross-campaign warnings are loaded per page via `GET /campaigns/:id/linkedin/lead-statuses`.
4. Each selected lead's message box starts from that lead's email text (the body without its subject line). If you leave it unchanged or blank, the backend sends the email in its outgoing mail format, including the sender signature; if you edit it, your text is sent exactly as written. Set the Linked Helper message action's template to the `{cs_message}` custom variable so these messages are sent. A lead with no message and no email is reported as “No message or email to send” and is not enrolled.
5. Click **Enroll N leads**, then review each result and enrollment history. Invitation/message timing and follow-ups run in Linked Helper, separately from Gmail outreach.

Acceptance means the enrollment request received a successful HTTP response; it does not confirm that a LinkedIn message was delivered. Pending or uncertain enrollments require checking Linked Helper before any retry. This UI never automatically retries enrollment. Rejected enrollments can be selected again after correcting configuration; clicking Enroll explicitly requests a retry, and the backend atomically reclaims rejected records only. Accepted, uncertain, and pending records remain protected. A failed request may have enrolled some leads, so uncertain attempted leads are disabled in the current panel session and history is refreshed. Invalid profiles return individual results, leaving other valid leads free to enroll; invalid and definitely rejected results are released for correction and retry. Known preflight validation errors also release the selection. Message drafts are retained for corrections. Backend uniqueness constraints remain the authoritative duplicate protection.

## Backend prerequisites

Deploy the backend Linked Helper routes, apply `sql/migrations/20261114_linked_helper.sql`, and configure `LINKED_HELPER_ENCRYPTION_KEY` on the **backend only**. No Linked Helper secrets or encryption keys belong in Vite environment variables.

The frontend uses the existing authenticated API client and these campaign-scoped endpoints:

- `GET/PUT /campaigns/:id/linkedin/configuration`
- `POST /campaigns/:id/linkedin/enroll`
- `GET /campaigns/:id/linkedin/enrollments?page=1&limit=20`

The API client adds the configured API base URL, including `/api`. Enrollment alone uses a 180-second request timeout to accommodate the backend's sequential per-profile requests. Other API requests retain their usual timeout.

The panel loads only when opened. Assigned leads and enrollment history have independent pagination. Selections clear when lead pages change; account/campaign changes and panel closure discard local drafts, webhook input, and pending UI results. Late responses cannot populate another campaign's panel. Loading failures disable enrollment and expose a Refresh action.

Delivery and reply callbacks are not yet implemented in the backend. No frontend sent/replied counts are inferred from enrollment results, and Gmail campaign statistics are unchanged.

## Validation

Coverage includes lazy loading, configuration gating, masked secret handling, webhook validation, per-lead messages, empty-message fallback, API paths and envelopes, history pagination, uncertain failures without automatic retries, duplicate suppression, and campaign/account changes including late responses.

Settings shows the saved campaign webhook count through `GET /campaigns/linkedin-status`, with refresh and unavailable states. Both Settings and the campaign panel explicitly label the live workflow as unverified. Saving a webhook checks URL format and stores it securely; it does not test an account or send a probe lead. Deploy the updated backend before this frontend. No additional database migration is required for these fixes beyond the original Linked Helper tables.
