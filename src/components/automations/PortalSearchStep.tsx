"use client";

import type { JobBoard, PortalSourceConfig } from "@/models/automation.model";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PlusCircle, Trash2 } from "lucide-react";

export type PortalConfigValue = PortalSourceConfig;

const PROVIDER_META: Record<string, { label: string; hint: string }> = {
  linkedin: {
    label: "LinkedIn",
    hint: "Public guest search. Automated access is against LinkedIn's terms, so keep the volume low.",
  },
  freehire: {
    label: "freehire.me",
    hint: "Tech-focused aggregator with a public REST API. Set FREEHIRE_API_URL to use your own instance.",
  },
  dou: {
    label: "DOU.ua",
    hint: "Ukrainian IT job board. Searches by keywords; descriptions are fetched per posting.",
  },
  djinni: {
    label: "Djinni",
    hint: "Ukrainian IT job board with anonymous candidate profiles. Searches by keywords.",
  },
  jobico: {
    label: "Jobico",
    hint: "Ukrainian jobs feed — one full listing feed, filtered locally by your keywords.",
  },
  workua: {
    label: "Work.ua",
    hint: "Ukrainian job board behind Cloudflare bot protection: server-side fetch may be blocked, in which case the run reports it and other channels still complete.",
  },
  remoteok: {
    label: "RemoteOK",
    hint: "Global remote jobs via the public API; the feed is filtered locally by your keywords. Their terms ask for a followed link back (saved jobs keep it).",
  },
  arbeitnow: {
    label: "Arbeitnow",
    hint: "EU and remote openings from the public API (latest page), filtered locally.",
  },
  himalayas: {
    label: "Himalayas",
    hint: "Global remote jobs from the public feed, filtered locally by your keywords.",
  },
  wwr: {
    label: "We Work Remotely",
    hint: "The programming category RSS feed, filtered locally by your keywords.",
  },
  workingnomads: {
    label: "Working Nomads",
    hint: "Remote jobs feed (public JSON), filtered locally by your keywords.",
  },
  relocate: {
    label: "Relocate.me",
    hint: "International relocation jobs by skill page; the first keyword selects the page.",
  },
  jobgether: {
    label: "Jobgether",
    hint: "May be bot-blocked for server-side fetch; a blocked channel reports an error and other channels still complete.",
  },
  remoterocketship: {
    label: "Remote Rocketship",
    hint: "May be bot-blocked for server-side fetch; a blocked channel reports an error and other channels still complete.",
  },
  wttj: {
    label: "Welcome to the Jungle",
    hint: "May be bot-blocked for server-side fetch; a blocked channel reports an error and other channels still complete.",
  },
  indeed: {
    label: "Indeed",
    hint: "May be bot-blocked for server-side fetch; a blocked channel reports an error and other channels still complete.",
  },
  flexjobs: {
    label: "FlexJobs",
    hint: "May be bot-blocked for server-side fetch; a blocked channel reports an error and other channels still complete.",
  },
  fractionaljobs: {
    label: "Fractional Jobs",
    hint: "May be bot-blocked for server-side fetch; a blocked channel reports an error and other channels still complete.",
  },
  gofractional: {
    label: "GoFractional",
    hint: "May be bot-blocked for server-side fetch; a blocked channel reports an error and other channels still complete.",
  },
  eures: {
    label: "EURES",
    hint: "May be bot-blocked for server-side fetch; a blocked channel reports an error and other channels still complete.",
  },
  stepstone: {
    label: "StepStone",
    hint: "May be bot-blocked for server-side fetch; a blocked channel reports an error and other channels still complete.",
  },
  bayt: {
    label: "Bayt",
    hint: "May be bot-blocked for server-side fetch; a blocked channel reports an error and other channels still complete.",
  },
  robotaua: {
    label: "Robota.ua",
    hint: "Ukrainian job board behind Cloudflare bot protection: server-side fetch may be blocked, in which case the run reports it and other channels still complete.",
  },
};

const emptyQuery = () => ({
  keywords: "",
  location: "",
  remote: undefined as "remote" | "hybrid" | "onsite" | undefined,
  limit: 10,
  jobageDays: 30,
});

interface PortalSearchStepProps {
  provider: JobBoard;
  value: PortalConfigValue;
  onChange: (next: PortalConfigValue) => void;
}

export function PortalSearchStep({
  provider,
  value,
  onChange,
}: PortalSearchStepProps) {
  const meta = PROVIDER_META[provider] ?? { label: provider, hint: "" };
  const queries = value.queries ?? [];

  const updateQuery = (index: number, patch: Record<string, unknown>) => {
    onChange({
      ...value,
      queries: queries.map((query, i) =>
        i === index ? { ...query, ...patch } : query,
      ),
    });
  };

  const removeQuery = (index: number) => {
    onChange({ ...value, queries: queries.filter((_, i) => i !== index) });
  };

  const addQuery = () => {
    onChange({ ...value, queries: [...queries, emptyQuery()] });
  };

  return (
    <div className="space-y-4">
      <div className="rounded-md border p-3 text-sm text-muted-foreground">
        <span className="font-medium text-foreground">{meta.label}:</span>{" "}
        {meta.hint}
      </div>

      {queries.length === 0 && (
        <p className="text-sm text-muted-foreground">
          No queries yet. Add one below.
        </p>
      )}

      {queries.map((query, index) => (
        <div key={index} className="space-y-3 rounded-md border p-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">Query {index + 1}</span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => removeQuery(index)}
              aria-label={`Remove query ${index + 1}`}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>

          <div className="grid gap-2">
            <Label htmlFor={`keywords-${index}`}>Keywords</Label>
            <Input
              id={`keywords-${index}`}
              placeholder="e.g. PHP Laravel backend"
              value={query.keywords}
              onChange={(event) =>
                updateQuery(index, { keywords: event.target.value })
              }
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor={`location-${index}`}>Location (optional)</Label>
            <Input
              id={`location-${index}`}
              placeholder="e.g. remote, Ukraine"
              value={query.location ?? ""}
              onChange={(event) =>
                updateQuery(index, { location: event.target.value })
              }
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="grid gap-2">
              <Label htmlFor={`remote-${index}`}>Workplace</Label>
              <select
                id={`remote-${index}`}
                className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                value={query.remote ?? ""}
                onChange={(event) =>
                  updateQuery(index, {
                    remote: (event.target.value || undefined) as
                      | "remote"
                      | "hybrid"
                      | "onsite"
                      | undefined,
                  })
                }
              >
                <option value="">Any</option>
                <option value="remote">Remote</option>
                <option value="hybrid">Hybrid</option>
                <option value="onsite">On-site</option>
              </select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor={`limit-${index}`}>Max results</Label>
              <Input
                id={`limit-${index}`}
                type="number"
                min={1}
                max={100}
                value={query.limit ?? 10}
                onChange={(event) =>
                  updateQuery(index, {
                    limit: Number(event.target.value) || undefined,
                  })
                }
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor={`jobage-${index}`}>Posted within (days)</Label>
              <Input
                id={`jobage-${index}`}
                type="number"
                min={1}
                max={365}
                value={query.jobageDays ?? 30}
                onChange={(event) =>
                  updateQuery(index, {
                    jobageDays: Number(event.target.value) || undefined,
                  })
                }
              />
            </div>
          </div>
        </div>
      ))}

      <Button type="button" variant="outline" onClick={addQuery}>
        <PlusCircle className="mr-2 h-4 w-4" />
        Add query
      </Button>
    </div>
  );
}
