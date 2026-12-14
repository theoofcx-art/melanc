CREATE TABLE public.site_settings (
 id boolean PRIMARY KEY DEFAULT true CONSTRAINT site_settings_singleton CHECK (id),
 maintenance_enabled boolean NOT NULL DEFAULT false
);
GRANT SELECT ON public.site_settings TO anon, authenticated;
GRANT ALL ON public.site_settings TO service_role;
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "maintenance status readable" ON public.site_settings FOR SELECT TO anon,authenticated USING (id=true);
INSERT INTO public.site_settings(id,maintenance_enabled) VALUES(true,false);

CREATE FUNCTION public.maintenance_admin_allowed() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT coalesce(lower(auth.jwt()->>'email')='theoofcx@gmail.com',false)
 AND EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=(select auth.uid()) AND role='admin')
$$;
REVOKE EXECUTE ON FUNCTION public.maintenance_admin_allowed() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.maintenance_admin_allowed() TO anon,authenticated,service_role;

CREATE FUNCTION public.maintenance_access_allowed() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT NOT coalesce((SELECT maintenance_enabled FROM public.site_settings WHERE id=true),true)
 OR public.maintenance_admin_allowed()
$$;
REVOKE EXECUTE ON FUNCTION public.maintenance_access_allowed() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.maintenance_access_allowed() TO anon,authenticated,service_role;

CREATE FUNCTION public.set_site_maintenance(_enabled boolean) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NOT public.has_role((select auth.uid()),'admin') THEN RAISE EXCEPTION 'Apenas administradores podem alterar a manutenção'; END IF;
 IF _enabled AND NOT EXISTS(SELECT 1 FROM auth.users u JOIN public.user_roles r ON r.user_id=u.id WHERE lower(u.email)='theoofcx@gmail.com' AND u.email_confirmed_at IS NOT NULL AND r.role='admin') THEN
 RAISE EXCEPTION 'A conta administrativa theoofcx@gmail.com precisa estar cadastrada, verificada e autorizada antes de ativar a manutenção';
 END IF;
 UPDATE public.site_settings SET maintenance_enabled=_enabled WHERE id=true;
 RETURN _enabled;
END $$;
REVOKE EXECUTE ON FUNCTION public.set_site_maintenance(boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.set_site_maintenance(boolean) TO authenticated;

DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['profiles','user_roles','posts','likes','comments','messages','follows','notifications','stickers','post_views','statuses','status_views','status_likes','user_frames','comment_likes','reposts','collab_invites','referrals','poll_options','poll_votes','wyp_replies'] LOOP
 EXECUTE format('CREATE POLICY "maintenance gate" ON public.%I AS RESTRICTIVE FOR ALL TO anon,authenticated USING ((select public.maintenance_access_allowed())) WITH CHECK ((select public.maintenance_access_allowed()))',t);
 END LOOP;
END $$;
CREATE POLICY "maintenance gate" ON storage.objects AS RESTRICTIVE FOR ALL TO anon,authenticated USING (bucket_id <> 'media' OR (select public.maintenance_access_allowed())) WITH CHECK (bucket_id <> 'media' OR (select public.maintenance_access_allowed()));