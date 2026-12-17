"use client";
import { useEffect, useState, useTransition } from "react";
import { RefreshCw, Search } from "lucide-react";
import {
  getCorpusStats,
  reindexCorpus,
  searchKnowledge,
} from "@/actions/retrieval.actions";
import { CorpusStats, KnowledgeHit } from "@/models/knowledge.model";
import { toastError, toastInfo, toastSuccess } from "@/lib/toast";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Input } from "../ui/input";

const KnowledgeContainer = () => {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<KnowledgeHit[] | null>(null);
  const [stats, setStats] = useState<CorpusStats | null>(null);
  const [isSearching, startSearching] = useTransition();
  const [isIndexing, startIndexing] = useTransition();

  const loadStats = async () => {
    const result = await getCorpusStats();
    if (result.success && result.data) setStats(result.data);
  };

  useEffect(() => {
    void loadStats();
  }, []);

  const onSearch = () => {
    startSearching(async () => {
      const result = await searchKnowledge(query);
      if (result.success && result.data) setHits(result.data);
      else if (!result.success) toastError(result.message);
    });
  };

  const onReindex = () => {
    startIndexing(async () => {
      const result = await reindexCorpus();
      if (result.success && result.data) {
        toastSuccess(
          `Indexed ${result.data.chunks} chunk(s), ${result.data.embedded} embedded.`,
        );
        if (result.data.warning) toastInfo(result.data.warning);
        await loadStats();
      } else if (!result.success) {
        toastError(result.message);
      }
    });
  };

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle>Knowledge search</CardTitle>
          <Button
            variant="outline"
            onClick={onReindex}
            disabled={isIndexing}
          >
            <RefreshCw
              className={`mr-2 h-4 w-4 ${isIndexing ? "animate-spin" : ""}`}
            />
            {isIndexing ? "Indexing…" : "Reindex corpus"}
          </Button>
        </CardHeader>
        <CardContent className="grid gap-4">
          <p className="text-sm text-muted-foreground">
            {stats
              ? `${stats.total} chunk(s) indexed, ${stats.embedded} with embeddings${
                  stats.embeddingModel ? ` (${stats.embeddingModel})` : ""
                }.`
              : "Index stats unavailable."}
            {stats && Object.keys(stats.byType).length > 0 && (
              <>
                {" "}
                {Object.entries(stats.byType)
                  .map(([type, count]) => `${type}: ${count}`)
                  .join(" · ")}
              </>
            )}
          </p>

          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              onSearch();
            }}
          >
            <Input
              placeholder="Search your profile, resumes, postings, questions, notes…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <Button type="submit" disabled={isSearching || query.trim().length < 2}>
              <Search className="mr-2 h-4 w-4" />
              {isSearching ? "Searching…" : "Search"}
            </Button>
          </form>

          {hits !== null && (
            <div>
              {hits.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Nothing matched. Try different words, or reindex the corpus.
                </p>
              ) : (
                <ul className="divide-y">
                  {hits.map((hit) => (
                    <li key={hit.id} className="py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary" className="text-[11px]">
                          {hit.sourceType}
                        </Badge>
                        <span className="text-sm font-medium">{hit.title}</span>
                        <span className="ml-auto text-xs text-muted-foreground">
                          {Math.round(hit.score * 100)}%
                          {hit.vectorScore !== null ? " hybrid" : " keyword"}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {hit.snippet}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default KnowledgeContainer;
