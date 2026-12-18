// Hearth page script, part "attachments": files and notes attached to a message. Served with the other parts as one /app.js (src/http/app-script.ts).
/* Attachments: the browser hides real paths, so files go to the server and Claude reads the copy.
   A note dragged from Obsidian arrives as an obsidian:// link and is read in place in the vault. */
let attachments = []; // { id, name, path?, ready: Promise, error? }

function renderAttachments() {
  const box = $("#attachments");
  box.hidden = !attachments.length;
  box.innerHTML = attachments.map((a) => `<span class="chip ${a.path ? "" : a.error ? "failed" : "loading"}" title="${esc(a.error || a.path || "Uploading…")}">
    ${esc(a.name)}<button type="button" class="linkish" data-unattach="${a.id}" aria-label="Remove ${esc(a.name)}">×</button></span>`).join("");
  box.querySelectorAll("[data-unattach]").forEach((b) => (b.onclick = () => {
    attachments = attachments.filter((a) => a.id !== b.dataset.unattach);
    renderAttachments();
  }));
}

function attach(form, names) {
  const items = names.map((name) => ({ id: crypto.randomUUID(), name }));
  const ready = fetch("/api/attach", { method: "POST", body: form })
    .then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error || r.status); return j; })
    .then((saved) => items.forEach((it, i) => Object.assign(it, saved[i])))
    .catch((e) => items.forEach((it) => (it.error = e.message)))
    .finally(renderAttachments);
  items.forEach((it) => (it.ready = ready));
  attachments.push(...items);
  renderAttachments();
}

function attachFiles(files) {
  if (!files.length) return;
  const form = new FormData();
  for (const f of files) form.append("file", f, f.name || "pasted.png");
  attach(form, [...files].map((f) => f.name || "pasted image"));
}

function attachObsidian(uris) {
  const form = new FormData();
  uris.forEach((u) => form.append("obsidian", u));
  attach(form, uris.map((u) => new URL(u).searchParams.get("file")?.split("/").pop() || "note"));
}

/** The message as Claude gets it: the text, then one line per attached path. Clears the chips. */
async function withAttachments(text) {
  const list = attachments;
  attachments = []; renderAttachments();
  await Promise.all(list.map((a) => a.ready));
  const ok = list.filter((a) => a.path);
  list.filter((a) => a.error).forEach((a) => append("msg error", esc(`${a.name}: ${a.error}`)));
  if (!ok.length) return text;
  return `${text.trim() || "Have a look at this."}\n\nAttached:\n${ok.map((a) => `- ${a.path}`).join("\n")}`;
}

$("#attach").onclick = () => $("#file").click();
$("#file").onchange = (e) => { attachFiles(e.target.files); e.target.value = ""; };
$("#input").addEventListener("paste", (e) => {
  const files = [...(e.clipboardData?.files ?? [])];
  if (files.length) { e.preventDefault(); attachFiles(files); }
});
{
  const chat = $("#chat");
  let depth = 0;
  chat.addEventListener("dragenter", (e) => { e.preventDefault(); depth++; chat.classList.add("dropping"); });
  chat.addEventListener("dragleave", () => { if (--depth <= 0) { depth = 0; chat.classList.remove("dropping"); } });
  chat.addEventListener("dragover", (e) => e.preventDefault());
  chat.addEventListener("drop", (e) => {
    e.preventDefault();
    depth = 0; chat.classList.remove("dropping");
    const dt = e.dataTransfer;
    const links = `${dt.getData("text/uri-list")}\n${dt.getData("text/plain")}`.split(/\s+/).filter((l) => l.startsWith("obsidian://"));
    if (links.length) attachObsidian([...new Set(links)]);
    else attachFiles(dt.files);
    openChat();
  });
}

