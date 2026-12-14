ALTER POLICY "media read" ON storage.objects TO authenticated USING (
 bucket_id = 'media'
 AND (select auth.uid()) IS NOT NULL
 AND (
 owner_id = (select auth.uid())::text
 OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.avatar_url = objects.name OR p.banner_url = objects.name)
 OR EXISTS (SELECT 1 FROM public.posts p WHERE objects.name = ANY(p.media_urls) OR p.sticker = 'img:' || objects.name)
 OR EXISTS (SELECT 1 FROM public.statuses s WHERE s.media_path = objects.name)
 OR EXISTS (SELECT 1 FROM public.comments c WHERE c.sticker = 'img:' || objects.name)
 OR EXISTS (SELECT 1 FROM public.messages m WHERE m.sticker = 'img:' || objects.name AND (m.sender_id=(select auth.uid()) OR m.recipient_id=(select auth.uid())))
 )
);