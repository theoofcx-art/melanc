CREATE TABLE public.frame_catalog (key text PRIMARY KEY CHECK (length(key) BETWEEN 1 AND 80), name text NOT NULL CHECK(length(name) BETWEEN 1 AND 60), image_path text NOT NULL, rule text NOT NULL CHECK(rule IN ('free','invite','winner','followers','views','likes','comments')), threshold integer NOT NULL DEFAULT 0 CHECK(threshold BETWEEN 0 AND 100000000), active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.frame_catalog TO authenticated; GRANT ALL ON public.frame_catalog TO service_role;
ALTER TABLE public.frame_catalog ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read frames" ON public.frame_catalog FOR SELECT TO authenticated USING(active OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "maintenance gate" ON public.frame_catalog AS RESTRICTIVE FOR ALL TO authenticated USING(public.maintenance_access_allowed()) WITH CHECK(public.maintenance_access_allowed());
INSERT INTO public.frame_catalog(key,name,image_path,rule,threshold) VALUES
('nyan','Arco-íris','/__l5e/assets-v1/fe6bd35d-2fa5-4f6a-b6f6-24c5573ef607/frame_nyan.png','invite',0),
('melancia','Melancia','/__l5e/assets-v1/7c6e32be-eb24-495b-b670-9fb7decaad3a/frame_melancia.png','free',0),
('estrelas','Estrelas','/__l5e/assets-v1/966543f2-c75c-4d25-aee5-8cf6b97504c6/frame_estrelas.png','free',0),
('luz','Luz','/__l5e/assets-v1/d4b94a9e-59ac-43cc-8c2a-6e77312d5281/frame_luz.png','free',0),
('galaxia','Galáxia','/__l5e/assets-v1/a47075b3-4c4c-46e3-b46c-e88650a05aff/frame_galaxia.png','free',0),
('katseye','KATSEYE','/__l5e/assets-v1/db4caa8e-1bae-4eae-baeb-54a6150aca9c/frame_katseye.png','free',0),
('ciano','Ciano','/__l5e/assets-v1/362aaf03-b2cc-4ee5-ba50-f58205390ff3/frame_ciano.png','free',0),
('nuvem','Nuvem','/__l5e/assets-v1/1fd6a7eb-543c-4b66-9d38-784833a8eca1/frame_nuvem.png','followers',10),
('neon','Neon','/__l5e/assets-v1/6bead9ab-6927-4645-a137-17f7f4b83c16/frame_neon.png','followers',20),
('cereja','Cereja','/__l5e/assets-v1/1188f598-c6e7-4907-89de-78c96cc32478/frame_cereja.png','followers',30),
('laco','Laço','/__l5e/assets-v1/1dedb9e2-63c3-47d3-8f94-e524f178f389/frame_laco.png','followers',40),
('ursinho','Ursinho do mel','/__l5e/assets-v1/e8af7f4a-dfe2-4142-a942-52b2bb386dc2/frame_ursinho_mel.png','followers',50),
('estrela_azul','Estrela azul','/__l5e/assets-v1/e9a3c2c3-b96c-4f2f-8477-451f61b5e574/frame_estrela_azul.png','followers',60),
('rosa','Rosa','/__l5e/assets-v1/b8f1b4b3-188e-4547-84b7-44abee7afcca/frame_rosa.png','followers',70),
('folhas','Folhas','/__l5e/assets-v1/6c019c98-a507-4d1c-ac7a-400f2e2bf3c2/frame_folhas.png','followers',80),
('melodia','Melodia','/__l5e/assets-v1/88addcbd-fad0-4dbb-9296-7912b8c1ad53/frame_melodia.png','followers',90),
('patinho','Patinho','/__l5e/assets-v1/c821afef-2e0c-4161-8dbe-8d1057f78359/frame_patinho.png','views',60),
('boia','Boia','/__l5e/assets-v1/7460ae5f-e95f-4fd8-a15c-46d05aa36374/frame_boia.png','views',150),
('mels_onda','Onda do Mels','/__l5e/assets-v1/26775bba-986e-402a-afcc-86197e5c920d/frame_mels_onda.png','winner',0),
('mels_dragao','Dragão do Mels','/__l5e/assets-v1/25b5ca2f-978b-48d4-b637-d732ee37d678/frame_mels_dragao.png','winner',0);
CREATE INDEX frame_catalog_image_idx ON public.frame_catalog(image_path);
CREATE OR REPLACE FUNCTION public.frame_unlocked(_user uuid,_key text) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE f public.frame_catalog; metric bigint := 0;
BEGIN
 SELECT * INTO f FROM public.frame_catalog WHERE key=_key AND active;
 IF NOT FOUND THEN RETURN false; END IF;
 IF EXISTS(SELECT 1 FROM public.user_frames WHERE user_id=_user AND frame=_key) THEN RETURN true; END IF;
 IF f.rule='free' THEN RETURN true; END IF;
 IF f.rule='winner' THEN RETURN EXISTS(SELECT 1 FROM public.profiles WHERE id=_user AND is_mels_winner); END IF;
 IF f.rule='followers' THEN SELECT count(*) INTO metric FROM public.follows WHERE following_id=_user;
 ELSIF f.rule='views' THEN SELECT coalesce(max(view_count),0) INTO metric FROM public.posts WHERE author_id=_user;
 ELSIF f.rule='likes' THEN SELECT coalesce(max(n),0) INTO metric FROM (SELECT count(*) n FROM public.likes l JOIN public.posts p ON p.id=l.post_id WHERE p.author_id=_user GROUP BY p.id) t;
 ELSIF f.rule='comments' THEN SELECT coalesce(max(n),0) INTO metric FROM (SELECT count(*) n FROM public.comments c JOIN public.posts p ON p.id=c.post_id WHERE p.author_id=_user GROUP BY p.id) t;
 ELSE RETURN false; END IF;
 RETURN metric>=f.threshold;
END $$;
REVOKE ALL ON FUNCTION public.frame_unlocked(uuid,text) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.my_unlocked_frames() RETURNS SETOF text LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT key FROM public.frame_catalog WHERE active AND auth.uid() IS NOT NULL AND public.maintenance_access_allowed() AND public.frame_unlocked(auth.uid(),key) $$;
REVOKE ALL ON FUNCTION public.my_unlocked_frames() FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.my_unlocked_frames() TO authenticated;
CREATE OR REPLACE FUNCTION public.protect_frame() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN IF new.frame IS DISTINCT FROM old.frame AND new.frame IS NOT NULL AND NOT public.frame_unlocked(new.id,new.frame) THEN RAISE EXCEPTION 'Moldura indisponível: você ainda não atingiu a regra de desbloqueio'; END IF; RETURN new; END $$;
CREATE POLICY "members read catalog images" ON storage.objects FOR SELECT TO authenticated USING(bucket_id='media' AND (SELECT auth.uid()) IS NOT NULL AND EXISTS(SELECT 1 FROM public.frame_catalog f WHERE f.active AND f.image_path=objects.name));