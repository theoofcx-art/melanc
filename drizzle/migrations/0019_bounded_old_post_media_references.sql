CREATE OR REPLACE FUNCTION public.referenced_media_paths(_paths text[]) RETURNS SETOF text LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT path FROM (
 SELECT unnest(media_urls) path FROM public.posts WHERE media_urls && _paths
 UNION SELECT substring(sticker from 5) FROM public.posts WHERE sticker=ANY(ARRAY(SELECT 'img:'||p FROM unnest(_paths) p))
 UNION SELECT avatar_url FROM public.profiles WHERE avatar_url=ANY(_paths)
 UNION SELECT banner_url FROM public.profiles WHERE banner_url=ANY(_paths)
 UNION SELECT media_path FROM public.statuses WHERE media_path=ANY(_paths)
 UNION SELECT path FROM public.stickers WHERE path=ANY(_paths)
 UNION SELECT substring(sticker from 5) FROM public.comments WHERE sticker=ANY(ARRAY(SELECT 'img:'||p FROM unnest(_paths) p))
 UNION SELECT substring(sticker from 5) FROM public.messages WHERE sticker=ANY(ARRAY(SELECT 'img:'||p FROM unnest(_paths) p))
 UNION SELECT image_path FROM public.frame_catalog WHERE image_path=ANY(_paths)
 ) refs WHERE path=ANY(_paths)
$$;
REVOKE ALL ON FUNCTION public.referenced_media_paths(text[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.referenced_media_paths(text[]) TO service_role;