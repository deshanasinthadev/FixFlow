# Copilot security and privacy

- Protected routes use the existing JWT and active-account check. Conversation ownership is required for reading, sending, deleting and resolving actions. Repair queries reuse server authorization predicates.
- A stored proposal expires after ten minutes. Confirming uses a row lock and the same transaction as the domain write. The actor and repair are recorded in existing repair events. Cancelling or deleting cannot reverse a previously committed domain operation.
- Copilot selects from predefined operations. Chat messages, model text and retrieved excerpts are treated as data and rendered through React text interpolation. The application does not pass model or document text to SQL, a shell, or action dispatch.
- The server limits messages to 1,000 characters, caps conversations and turns, serializes changes per owner, and rate-limits turns by account. The loopback predictor has a timeout and schema checks. Service credentials remain server-side.
- A chat can be deleted on demand. There is no automatic retention purge. Stored chat text and pending proposal inputs can include customer-provided sensitive information, so restrict database access and define a retention policy before use with real customer data.
- Browser speech recognition may use the browser vendor's speech service. Use text input when local-only input is required. No vision endpoint or cloud media upload has been enabled.
