"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useApp } from "@/components/providers/app-provider";
import { Button } from "@/components/ui/button";
import { EmptyState, Notice } from "@/components/ui/empty-state";
import { apiFetch, type RetryAction } from "@/lib/client";

interface Node {
  id: string;
  type: string;
  title: string;
  href: string;
}

interface Edge {
  id: string;
  source: string;
  target: string;
  relation: string;
  origin: string;
}

interface Suggestion {
  source_type: string;
  source_id: string;
  source_title: string;
  target_type: string;
  target_id: string;
  target_title: string;
  relation: string;
}

export default function ConnectionsPage() {
  const { t } = useApp();
  const [nodes, setNodes] = useState<Node[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function load(onRetry?: RetryAction) {
    const [graph, suggested] = await Promise.all([
      apiFetch<{ nodes: Node[]; edges: Edge[] }>("/api/graph", { onRetry }),
      apiFetch<{ items: Suggestion[] }>("/api/graph/suggestions", { onRetry }),
    ]);
    setNodes(graph.nodes);
    setEdges(graph.edges);
    setSuggestions(suggested.items);
  }

  useEffect(() => {
    const handle = window.setTimeout(() => {
      void load().catch((err: unknown) => setError(err instanceof Error ? err.message : t.app.saveFailed));
    }, 0);
    return () => window.clearTimeout(handle);
    // Load the graph once when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const titles = new Map(nodes.map((node) => [node.id, node.title]));

  return (
    <div className="grid gap-6">
      <div>
        <h1 className="display text-4xl text-navy">{t.app.graphTitle}</h1>
        <p className="mt-2 max-w-2xl text-muted">{t.app.graphBody}</p>
      </div>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {nodes.length === 0 ? <EmptyState title={t.app.graphTitle} body={t.app.emptyNotesBody} /> : null}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {nodes.map((node) => (
          <Link key={`${node.type}-${node.id}`} href={node.href} className="panel p-4">
            <p className="text-xs uppercase tracking-wide text-muted">{node.type}</p>
            <p className="mt-1 font-medium">{node.title}</p>
          </Link>
        ))}
      </div>
      <section className="panel grid gap-3 p-5">
        <h2 className="font-medium">{t.nav.connections}</h2>
        {edges.length === 0 ? <p className="text-sm text-muted">{t.app.emptySearch}</p> : null}
        {edges.map((edge) => (
          <p key={edge.id} className="text-sm">
            {titles.get(edge.source) ?? edge.source} → {titles.get(edge.target) ?? edge.target}
            <span className="text-muted"> · {edge.relation}</span>
          </p>
        ))}
      </section>
      <section className="panel grid gap-3 p-5">
        <h2 className="font-medium">{t.app.suggested}</h2>
        {suggestions.length === 0 ? <Notice>{t.app.emptySearch}</Notice> : null}
        {suggestions.map((item) => (
          <div key={`${item.source_id}-${item.target_id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line p-3">
            <p className="text-sm">
              {item.source_title} → {item.target_title}
              <span className="text-muted"> · {item.relation}</span>
            </p>
            <Button
              variant="secondary"
              onClick={() => {
                const reload = () => void load(reload).catch(() => undefined);
                void apiFetch("/api/graph/links", {
                  method: "POST",
                  body: JSON.stringify({
                    source_type: item.source_type,
                    source_id: item.source_id,
                    target_type: item.target_type,
                    target_id: item.target_id,
                    relation: item.relation,
                  }),
                }).then(() => load(reload));
              }}
            >
              {t.app.saveConnection}
            </Button>
          </div>
        ))}
      </section>
    </div>
  );
}
