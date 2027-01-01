export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const origin = new URL(request.url).origin;
  const src = `${origin}/p/forms/${id}`;
  const body = `(function(){var s=document.currentScript;var f=document.createElement("iframe");f.src=${JSON.stringify(src)};f.style.width="100%";f.style.minHeight="720px";f.style.border="0";(s&&s.parentNode?s.parentNode:document.body).insertBefore(f,s);})();`;
  return new Response(body, { headers: { "Content-Type": "application/javascript; charset=utf-8" } });
}
