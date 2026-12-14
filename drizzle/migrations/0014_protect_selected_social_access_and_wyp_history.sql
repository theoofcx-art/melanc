CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT _user_id = (select auth.uid()) AND EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid,public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid,public.app_role) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.initialize_post_views() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN NEW.view_count := 0; RETURN NEW; END $$;
CREATE TRIGGER initialize_post_views BEFORE INSERT ON public.posts FOR EACH ROW EXECUTE FUNCTION public.initialize_post_views();

ALTER POLICY "follows readable" ON public.follows TO authenticated USING (
 follower_id = (select auth.uid()) OR following_id = (select auth.uid()) OR (public.can_view_user(follower_id) AND public.can_view_user(following_id))
);
ALTER POLICY "likes readable" ON public.likes TO authenticated USING (post_id IN (SELECT id FROM public.posts));
ALTER POLICY "reposts read" ON public.reposts TO authenticated USING (post_id IN (SELECT id FROM public.posts));
ALTER POLICY "comments readable" ON public.comments TO authenticated USING (post_id IN (SELECT id FROM public.posts));
ALTER POLICY "cl read" ON public.comment_likes TO authenticated USING (comment_id IN (SELECT id FROM public.comments));
ALTER POLICY "po read" ON public.poll_options TO authenticated USING (post_id IN (SELECT id FROM public.posts));
ALTER POLICY "pv read" ON public.poll_votes TO authenticated USING (post_id IN (SELECT id FROM public.posts));
CREATE INDEX IF NOT EXISTS selected_follows_following_idx ON public.follows(following_id,follower_id);
CREATE INDEX IF NOT EXISTS selected_comments_post_idx ON public.comments(post_id);
CREATE INDEX IF NOT EXISTS selected_posts_author_idx ON public.posts(author_id,created_at DESC);

ALTER POLICY "media read" ON storage.objects TO authenticated USING (
 bucket_id = 'media' AND (
 (storage.foldername(name))[1] = (select auth.uid())::text
 OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.avatar_url = objects.name OR p.banner_url = objects.name)
 OR EXISTS (SELECT 1 FROM public.posts p WHERE objects.name = ANY(p.media_urls) OR p.sticker = 'img:' || objects.name)
 OR EXISTS (SELECT 1 FROM public.statuses s WHERE s.media_path = objects.name)
 OR EXISTS (SELECT 1 FROM public.comments c WHERE c.sticker = 'img:' || objects.name)
 OR EXISTS (SELECT 1 FROM public.messages m WHERE m.sticker = 'img:' || objects.name AND (m.sender_id=(select auth.uid()) OR m.recipient_id=(select auth.uid())))
 )
);

CREATE TABLE public.wyp_replies (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 history jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX wyp_replies_user_created_idx ON public.wyp_replies(user_id,created_at DESC);
GRANT SELECT ON public.wyp_replies TO authenticated;
GRANT ALL ON public.wyp_replies TO service_role;
ALTER TABLE public.wyp_replies ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own generated replies" ON public.wyp_replies FOR SELECT TO authenticated USING (user_id=(select auth.uid()));