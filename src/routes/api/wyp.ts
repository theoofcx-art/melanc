import { createFileRoute } from "@tanstack/react-router";
import { streamChatCompletion, GatewayError } from "@lovable.dev/ai-gateway";
import { verifyBearer } from "@/lib/wyp.server";
import { wypHistorySchema, wypRequestSchema } from "@/lib/wyp-chat";

const SYSTEM = `Você é a Wyp, a assistente de IA da rede social Melan 🍉🎄. Responda em português do Brasil (ou no idioma do usuário), de forma simpática, clara e direta. Ajude com dúvidas gerais, estudos (explique passo a passo), conversas e pesquisas. Use a busca na web para informações atuais e cite os links quando usar. Formate com markdown leve.`;
type zHistory = { role: "user" | "assistant"; content: string }[];

export const Route = createFileRoute("/api/wyp")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const uid = await verifyBearer(request);
        if (!uid) return new Response("Unauthorized", { status: 401 });
        const parsed = wypRequestSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return new Response("Bad request", { status: 400 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        let history: zHistory = [];
        if (parsed.data.replyId) {
          const { data, error } = await supabaseAdmin.from("wyp_replies").select("history").eq("id", parsed.data.replyId).eq("user_id", uid).maybeSingle();
          if (error) return Response.json({ error: "Não consegui carregar a conversa." }, { status: 503 });
          if (!data) return Response.json({ error: "Conversa indisponível." }, { status: 404 });
          const stored = wypHistorySchema.safeParse(data.history);
          if (!stored.success || stored.data.length >= 60) return Response.json({ error: "Comece uma nova conversa." }, { status: 400 });
          history = stored.data;
        }
        const messages: zHistory = [...history, { role: "user", content: parsed.data.prompt }];
        try {
          const result = await streamChatCompletion({
            model: "google/gemini-3-flash-preview",
            tools: [{ type: "google_search" }],
            messages: [{ role: "system", content: SYSTEM }, ...messages],
          });
          const encoder = new TextEncoder();
          const body = new ReadableStream<Uint8Array>({
            async start(controller) {
              const send = (event: unknown) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
              let answer = "";
              try {
                for await (const event of result) {
                  send(event);
                  answer += event.choices?.[0]?.delta?.content ?? "";
                }
                if (answer) {
                  const { data, error } = await supabaseAdmin.from("wyp_replies").insert({ user_id: uid, history: [...messages, { role: "assistant", content: answer }] }).select("id").single();
                  if (error) throw new Error("History save failed");
                  send({ replyId: data.id });
                }
              } catch {
                send({ error: { message: "A Wyp não conseguiu concluir a resposta. Tente novamente." } });
              } finally { controller.close(); }
            },
          });
          return new Response(body, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "private, no-store" } });
        } catch (error) {
          const status = error instanceof GatewayError ? error.httpStatus ?? 503 : 503;
          return Response.json({ error: status === 402 ? "Créditos de IA esgotados." : "A Wyp não conseguiu responder." }, { status });
        }
      },
    },
  },
});
