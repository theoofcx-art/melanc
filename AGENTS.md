<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Melan
- Uploaded media lives in a private storage bucket; store object paths in rows and resolve them with `useMediaUrl` (signed URLs), because the workspace blocks public buckets.
- Admin rights come only from `user_roles` (granted by DB trigger on verified email); admin actions run in server functions that re-check `has_role`.
- Wyp AI calls go through server routes under `src/routes/api/` that verify the bearer token before calling the AI gateway.

- Store Deezer track canonical URLs in the existing posts.spotify_url attachment slot; resolve fresh preview URLs through authenticated server functions to avoid schema changes and expiring audio links.
- Deezer previews use a shared player that pauses off-center, when the tab hides, or another media player starts; browser autoplay restrictions retain manual play as a fallback.
- Keep inactive-account deletion separate from full storage cleanup and authorize both through the existing admin role check, so admins can remove dormant accounts without deleting unrelated older posts.
- Wyp text requests carry only a prompt and an owner-scoped server reply reference; persist assistant history on the server and never accept client-authored assistant turns.
- Social reaction reads inherit their post's visibility, and media reads require an accessible attachment or ownership; private-account follows must remain scoped to participants or permitted viewers.
- Signed media links expire quickly and refresh before expiration, with account-scoped caches, to limit access after permissions change.
- Direct storage reads require actual object ownership; shared attachments and catalog images are signed by an authenticated server function only after a SECURITY INVOKER permission check with the caller's RLS. Run opt-in media integration tests with a fresh self session and owned/shared/unattached fixture paths to exercise live policies without changing data.
- Maintenance is a persisted singleton setting with restrictive policies added to all application tables and media storage; keep existing privacy policies unchanged and extend the maintenance gate to new tables.
- Enforce maintenance on API and server-function requests independently of the page screen; preserve the signed cleanup callback and require the designated verified admin plus a database role for bypass.
- Keep administrative sign-in reachable during maintenance and reject activation until the designated verified admin exists, to prevent locking everyone out.

- The persisted frame_catalog is the runtime source of names, images and rules; avatars, gifting and profile selection consume it, and protect_frame enforces eligibility on the server. Preserve bundled frame keys for existing gifts.
- Frame artwork is processed locally into centered transparent PNGs; keep PNG uploads uncompressed, signed and referenced during cleanup to preserve their alpha channel.
- Manual old-post deletion is separate from account cleanup, uses a fixed strict 30-day cutoff and batches, and removes only attachment paths no longer referenced anywhere.
