"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowDown, ArrowDownUp, ArrowUp, Check, FolderOpen, GripVertical, Plus, X } from "lucide-react";
import type { AdminProject } from "@/types/admin";
import { categoryLabel } from "@/lib/projects";

export function ProjectList({ projects }: { projects: AdminProject[] }) {
  const router = useRouter();
  const [reordering, setReordering] = useState(false);
  const [order, setOrder] = useState<AdminProject[]>(projects);
  const [dragId, setDragId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const list = reordering ? order : projects;
  const changed = order.some((project, index) => project.id !== projects[index]?.id);

  const start = () => { setOrder(projects); setError(""); setMessage(""); setReordering(true); };
  const cancel = () => { setOrder(projects); setError(""); setReordering(false); };
  const move = (from: number, to: number) => setOrder((current) => {
    if (to < 0 || to >= current.length || from === to) return current;
    const next = [...current];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    return next;
  });
  async function save() {
    setSaving(true);
    setError("");
    const response = await fetch("/api/admin/projects/order", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ ids: order.map((project) => project.id) }) });
    const result = await response.json().catch(() => null);
    setSaving(false);
    if (!response.ok) { setError(result?.error ?? "The project order could not be saved."); return; }
    setReordering(false);
    setMessage("Project order saved. The public website now shows projects in this order.");
    router.refresh();
  }

  return <div className="space-y-5">
    <div className="flex flex-col justify-between gap-4 border-b border-black/[.07] pb-5 sm:flex-row sm:items-end">
      <div><h1 className="text-2xl font-bold tracking-tight sm:text-[1.75rem]">Projects</h1><p className="mt-1 text-sm text-ink/50">{reordering ? "Drag cards, or use the arrows, to set the order projects appear in on the public website. Drafts keep their place but are hidden until published." : "Group photographs into named Electrical or Fibre project collections."}</p></div>
      <div className="flex flex-wrap gap-2">
        {reordering ? <>
          <button type="button" onClick={cancel} disabled={saving} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-black/12 bg-white px-4 text-sm font-bold disabled:opacity-50"><X size={16}/> Cancel</button>
          <button type="button" onClick={() => void save()} disabled={saving || !changed} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-wine px-5 text-sm font-bold text-white disabled:opacity-50"><Check size={16}/> {saving ? "Saving…" : "Save order"}</button>
        </> : <>
          {projects.length > 1 && <button type="button" onClick={start} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-wine/25 bg-white px-4 text-sm font-bold text-wine"><ArrowDownUp size={16}/> Reorder</button>}
          <Link href="/admin/projects/new" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-wine px-5 text-sm font-bold text-white"><Plus size={17}/> Create project</Link>
        </>}
      </div>
    </div>
    {message && !reordering && <p role="status" className="rounded-md bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-800">{message}</p>}
    {error && <p role="alert" className="rounded-md bg-red-50 px-4 py-3 text-sm font-bold text-red-700">{error}</p>}
    {list.length ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{list.map((project, index) => {
      const card = <>
        <div className="relative flex aspect-[16/9] items-center justify-center bg-charcoal text-white/25">{project.coverMediaId?<Image src={`/api/admin/media/${project.coverMediaId}/file?variant=md`} alt="" fill unoptimized sizes="(max-width: 640px) 100vw, 33vw" className="object-cover"/>:<span className="grid place-items-center gap-2 text-xs font-bold"><FolderOpen size={42}/>No cover image yet</span>}
          {reordering && <span className="absolute left-3 top-3 grid size-9 place-items-center rounded-full bg-wine text-sm font-black text-white shadow">{index + 1}</span>}
        </div>
        <div className="p-5"><div className="flex items-center justify-between gap-3"><span className="text-[.65rem] font-black uppercase tracking-wider text-wine">{categoryLabel(project.category)}</span><span className={`rounded-full px-2.5 py-1 text-[.6rem] font-black uppercase ${project.status === "Published" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>{project.status}</span></div><h2 className="mt-3 text-lg font-bold group-hover:text-wine">{project.title}</h2><p className="mt-2 text-xs text-ink/45">{project.galleryCount} photograph{project.galleryCount===1?"":"s"} · Updated {project.updatedAt}</p></div>
      </>;
      if (!reordering) return <Link key={project.id} href={`/admin/projects/${project.id}`} className="group overflow-hidden rounded-xl border border-black/[.08] bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">{card}</Link>;
      return <div key={project.id} draggable={!saving}
        onDragStart={(event) => { setDragId(project.id); event.dataTransfer.effectAllowed = "move"; }}
        onDragOver={(event) => { event.preventDefault(); if (!dragId || dragId === project.id) return; const from = order.findIndex((item) => item.id === dragId); move(from, index); }}
        onDragEnd={() => setDragId(null)}
        className={`overflow-hidden rounded-xl border bg-white shadow-sm transition ${dragId === project.id ? "border-wine opacity-60 ring-2 ring-wine/20" : "border-black/[.08]"} cursor-grab active:cursor-grabbing`}>
        {card}
        <div className="flex items-center justify-between gap-2 border-t border-black/[.06] px-3 py-2">
          <span className="inline-flex items-center gap-1 text-xs font-bold text-ink/45"><GripVertical size={15}/> Drag to move</span>
          <div className="flex gap-1">
            <button type="button" aria-label={`Move ${project.title} earlier`} title="Move earlier" disabled={saving || index === 0} onClick={() => move(index, index - 1)} className="grid size-9 place-items-center rounded-md hover:bg-black/5 disabled:opacity-30"><ArrowUp size={16}/></button>
            <button type="button" aria-label={`Move ${project.title} later`} title="Move later" disabled={saving || index === order.length - 1} onClick={() => move(index, index + 1)} className="grid size-9 place-items-center rounded-md hover:bg-black/5 disabled:opacity-30"><ArrowDown size={16}/></button>
          </div>
        </div>
      </div>;
    })}</div> : <div className="rounded-xl border border-dashed border-black/15 bg-white px-6 py-16 text-center"><FolderOpen className="mx-auto text-ink/20" size={42}/><h2 className="mt-4 text-lg font-bold">No project collections yet</h2><p className="mt-2 text-sm text-ink/50">Create a project, then add its photographs.</p><Link href="/admin/projects/new" className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-md bg-wine px-5 text-sm font-bold text-white"><Plus size={17}/> Create first project</Link></div>}
  </div>;
}
