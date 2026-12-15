// Storage cleanup shared by the admin button and the daily scheduled job.
export const INACTIVE_DAYS = 30;
export const OLD_MEDIA_DAYS = 30;

type Admin = any;

async function listAll(admin: Admin, prefix: string) {
  const out: { path: string; size: number; created: string }[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await admin.storage.from("media").list(prefix, { limit: 1000, offset });
    if (error) throw new Error(error.message);
    if (!data?.length) break;
    for (const f of data) {
      const p = prefix ? `${prefix}/${f.name}` : f.name;
      if (!f.id) out.push(...(await listAll(admin, p)));
      else out.push({ path: p, size: f.metadata?.size ?? 0, created: f.created_at });
    }
    if (data.length < 1000) break;
  }
  return out;
}

async function readAllReferences(admin: Admin, table: string, columns: string, order: string) {
  const rows: any[] = [];
  for (;;) {
    const { data, error } = await admin.from(table).select(columns).order(order).range(rows.length, rows.length + 499);
    if (error) throw new Error(error.message);
    if (!data?.length) return rows;
    rows.push(...data);
  }
}
async function referencedPaths(admin: Admin) {
  const refs = new Set<string>();
  const add = (v: unknown) => { if (typeof v === "string" && v) refs.add(v.startsWith("img:") ? v.slice(4) : v); };
  const [posts, profiles, statuses, stickers, comments, messages, frames] = await Promise.all([
    readAllReferences(admin, "posts", "media_urls,sticker,id", "id"),
    readAllReferences(admin, "profiles", "avatar_url,banner_url,id", "id"),
    readAllReferences(admin, "statuses", "media_path,id", "id"),
    readAllReferences(admin, "stickers", "path,id", "id"),
    readAllReferences(admin, "comments", "sticker,id", "id"),
    readAllReferences(admin, "messages", "sticker,id", "id"),
    readAllReferences(admin, "frame_catalog", "image_path,key", "key"),
  ]);
  posts.forEach((r: any) => { r.media_urls?.forEach(add); add(r.sticker); });
  profiles.forEach((r: any) => { add(r.avatar_url); add(r.banner_url); });
  statuses.forEach((r: any) => add(r.media_path));
  stickers.forEach((r: any) => add(r.path));
  comments.forEach((r: any) => add(r.sticker));
  messages.forEach((r: any) => add(r.sticker));
  frames.forEach((r: any) => add(r.image_path));
  return refs;
}

async function inactiveUsers(admin: Admin) {
  const cutoff = Date.now() - INACTIVE_DAYS * 86400000;
  const { data: roles, error: roleError } = await admin.from("user_roles").select("user_id").eq("role", "admin");
  if (roleError) throw new Error(roleError.message);
  const admins = new Set((roles ?? []).map((r: any) => r.user_id));
  const res: { id: string; email?: string }[] = [];
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(error.message);
    const users = data?.users ?? [];
    for (const u of users) {
      const last = new Date(u.last_sign_in_at ?? u.created_at).getTime();
      if (last < cutoff && !admins.has(u.id)) res.push({ id: u.id, email: u.email });
    }
    if (users.length < 1000) break;
  }
  return res;
}

export async function storageReport(admin: Admin) {
  const [files, refs, inactive] = await Promise.all([listAll(admin, ""), referencedPaths(admin), inactiveUsers(admin)]);
  const byUser = new Map<string, number>();
  files.forEach((f) => byUser.set(f.path.split("/")[0], (byUser.get(f.path.split("/")[0]) ?? 0) + f.size));
  const orphans = files.filter((f) => !refs.has(f.path));
  return {
    totalFiles: files.length,
    totalBytes: files.reduce((s, f) => s + f.size, 0),
    orphanFiles: orphans.length,
    orphanBytes: orphans.reduce((s, f) => s + f.size, 0),
    inactiveUsers: inactive.length,
    topUsers: [...byUser.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([id, bytes]) => ({ id, bytes })),
    biggest: [...files].sort((a, b) => b.size - a.size).slice(0, 10),
  };
}

export async function runCleanup(admin: Admin) {
  const { deletedUsers } = await deleteInactiveAccounts(admin);
  // Old posts' media (>30 days) and expired statuses are removed with their rows.
  const old = new Date(Date.now() - OLD_MEDIA_DAYS * 86400000).toISOString();
  await admin.from("posts").delete().lt("created_at", old).neq("media_urls", "{}");
  await admin.from("statuses").delete().lt("created_at", new Date(Date.now() - 86400000).toISOString());
  // Files no longer referenced anywhere (older than 1 hour, so uploads in progress survive).
  const [files, refs] = await Promise.all([listAll(admin, ""), referencedPaths(admin)]);
  const hourAgo = Date.now() - 3600000;
  const orphans = files.filter((f) => !refs.has(f.path) && new Date(f.created).getTime() < hourAgo);
  let freed = 0;
  for (let i = 0; i < orphans.length; i += 100) {
    const batch = orphans.slice(i, i + 100);
    await admin.storage.from("media").remove(batch.map((f) => f.path));
    freed += batch.reduce((s, f) => s + f.size, 0);
  }
  return { deletedUsers, deletedFiles: orphans.length, freedBytes: freed };
}

export async function deleteInactiveAccounts(admin: Admin) {
  const inactive = await inactiveUsers(admin);
  let deletedUsers = 0;
  for (const u of inactive) {
    const files = await listAll(admin, u.id);
    if (files.length) {
      const { error } = await admin.storage.from("media").remove(files.map((f) => f.path));
      if (error) throw new Error(error.message);
    }
    const { error } = await admin.auth.admin.deleteUser(u.id);
    if (error) throw new Error(error.message);
    deletedUsers++;
  }
  return { deletedUsers };
}

/** Separate manual action: all post kinds older than 30 days, never accounts. */
export async function deleteOldPosts(admin: Admin, now = Date.now()) {
  const cutoff = new Date(now - 30 * 86400000).toISOString();
  let deletedPosts = 0, deletedFiles = 0;
  for (;;) {
    const { data, error } = await admin.from("posts").select("id,media_urls,sticker").lt("created_at", cutoff).order("created_at").order("id").limit(100);
    if (error) throw new Error(error.message);
    if (!data?.length) break;
    const paths = new Set<string>();
    data.forEach((p: any) => { p.media_urls?.forEach((v: string) => paths.add(v)); if (p.sticker?.startsWith("img:")) paths.add(p.sticker.slice(4)); });
    const { data: removed, error: deleteError } = await admin.from("posts").delete().in("id", data.map((p: any) => p.id)).lt("created_at", cutoff).select("id");
    if (deleteError) throw new Error(deleteError.message);
    if (!removed?.length) throw new Error("As publicações mudaram; atualize a contagem e tente novamente.");
    deletedPosts += removed.length;
    if (paths.size) {
      const { data: referenced, error: referenceError } = await admin.rpc("referenced_media_paths", { _paths: [...paths] });
      if (referenceError) throw new Error(`${deletedPosts} publicações apagadas; não foi possível verificar os arquivos compartilhados. Nenhum desses arquivos foi apagado.`);
      const refs = new Set<string>(referenced ?? []);
      const unused = [...paths].filter(p => !refs.has(p) && !/^(https?:|data:|blob:|\/)/.test(p));
      for (let i = 0; i < unused.length; i += 100) {
        const batch = unused.slice(i, i + 100);
        const { error: mediaError } = await admin.storage.from("media").remove(batch);
        if (mediaError) throw new Error(`${deletedPosts} publicações apagadas, mas alguns arquivos não puderam ser removidos. Use a limpeza de armazenamento.`);
        deletedFiles += batch.length;
      }
    }
  }
  return { deletedPosts, deletedFiles };
}
