CREATE OR REPLACE FUNCTION public.can_read_shared_media(_path text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.avatar_url = _path OR p.banner_url = _path
    )
    OR EXISTS (
      SELECT 1 FROM public.posts p
      WHERE _path = ANY(p.media_urls) OR p.sticker = 'img:' || _path
    )
    OR EXISTS (
      SELECT 1 FROM public.statuses s
      WHERE s.media_path = _path
    )
    OR EXISTS (
      SELECT 1 FROM public.comments c
      WHERE c.sticker = 'img:' || _path
    )
    OR EXISTS (
      SELECT 1 FROM public.messages m
      WHERE m.sticker = 'img:' || _path
        AND (m.sender_id = auth.uid() OR m.recipient_id = auth.uid())
    )
    OR EXISTS (
      SELECT 1 FROM public.frame_catalog f
      WHERE f.active AND f.image_path = _path
    )
  );
$$;

REVOKE ALL ON FUNCTION public.can_read_shared_media(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_read_shared_media(text) TO authenticated;

ALTER POLICY "media read" ON storage.objects
TO authenticated
USING (
  bucket_id = 'media'
  AND owner_id = (SELECT auth.uid())::text
);

DROP POLICY "members read catalog images" ON storage.objects;