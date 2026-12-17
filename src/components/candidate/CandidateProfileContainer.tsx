"use client";
import { useEffect, useState, useTransition } from "react";
import {
  getCandidateProfile,
  importCandidateProfileMarkdown,
  saveCandidateProfile,
} from "@/actions/candidateProfile.actions";
import { CandidateProfileData } from "@/models/candidateProfile.model";
import { toastError, toastSuccess } from "@/lib/toast";
import { Button, buttonVariants } from "../ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import Loading from "../Loading";
import { cn } from "@/lib/utils";
import { Upload } from "lucide-react";

type IdentityState = {
  fullName: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
};

type DocsState = {
  profileMarkdown: string;
  behavioralMarkdown: string;
  writingStyleMarkdown: string;
};

type PreferencesState = {
  salaryBaseline: string;
  targetRoles: string;
  targetSectors: string;
  dealBreakers: string;
  languages: string;
};

const emptyIdentity: IdentityState = {
  fullName: "",
  headline: "",
  email: "",
  phone: "",
  location: "",
};

const emptyDocs: DocsState = {
  profileMarkdown: "",
  behavioralMarkdown: "",
  writingStyleMarkdown: "",
};

const emptyPreferences: PreferencesState = {
  salaryBaseline: "",
  targetRoles: "",
  targetSectors: "",
  dealBreakers: "",
  languages: "",
};

const toLines = (value: string): string[] =>
  value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

const parseLanguages = (value: string) =>
  toLines(value)
    .map((line) => {
      const [language, ...rest] = line.split(":");
      return { language: language.trim(), level: rest.join(":").trim() };
    })
    .filter((entry) => entry.language);

const CandidateProfileContainer = () => {
  const [identity, setIdentity] = useState<IdentityState>(emptyIdentity);
  const [docs, setDocs] = useState<DocsState>(emptyDocs);
  const [preferences, setPreferences] =
    useState<PreferencesState>(emptyPreferences);
  const [loading, setLoading] = useState(true);
  const [isPending, startTransition] = useTransition();
  const [isImporting, startImport] = useTransition();

  const hydrate = (profile: CandidateProfileData) => {
    setIdentity({
      fullName: profile.fullName ?? "",
      headline: profile.headline ?? "",
      email: profile.email ?? "",
      phone: profile.phone ?? "",
      location: profile.location ?? "",
    });
    setDocs({
      profileMarkdown: profile.profileMarkdown ?? "",
      behavioralMarkdown: profile.behavioralMarkdown ?? "",
      writingStyleMarkdown: profile.writingStyleMarkdown ?? "",
    });
    setPreferences({
      salaryBaseline: profile.preferences?.salaryBaseline ?? "",
      targetRoles: (profile.preferences?.targetRoles ?? []).join("\n"),
      targetSectors: (profile.preferences?.targetSectors ?? []).join("\n"),
      dealBreakers: (profile.preferences?.dealBreakers ?? []).join("\n"),
      languages: (profile.preferences?.languages ?? [])
        .map((entry) => `${entry.language}: ${entry.level}`)
        .join("\n"),
    });
  };

  useEffect(() => {
    let cancelled = false;
    getCandidateProfile()
      .then((result) => {
        if (cancelled) return;
        if (result.success && result.data) hydrate(result.data);
        else if (!result.success) toastError(result.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const onSave = () => {
    startTransition(async () => {
      const result = await saveCandidateProfile({
        ...identity,
        ...docs,
        preferences: {
          salaryBaseline: preferences.salaryBaseline,
          targetRoles: toLines(preferences.targetRoles),
          targetSectors: toLines(preferences.targetSectors),
          dealBreakers: toLines(preferences.dealBreakers),
          languages: parseLanguages(preferences.languages),
        },
      });
      if (result.success) {
        toastSuccess("Candidate profile saved.");
        if (result.data) hydrate(result.data);
      } else {
        toastError(result.message);
      }
    });
  };

  const onImportFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    startImport(async () => {
      const input = { profileMarkdown: "", behavioralMarkdown: "", writingStyleMarkdown: "" };
      for (const file of Array.from(files)) {
        const text = await file.text();
        const name = file.name.toLowerCase();
        if (name.includes("behavioral")) input.behavioralMarkdown = text;
        else if (name.includes("writing")) input.writingStyleMarkdown = text;
        else input.profileMarkdown = text;
      }
      if (!input.profileMarkdown) {
        input.profileMarkdown = input.behavioralMarkdown || input.writingStyleMarkdown;
        input.behavioralMarkdown = "";
        input.writingStyleMarkdown = "";
      }
      const result = await importCandidateProfileMarkdown(input);
      if (result.success) {
        toastSuccess("Profile imported from markdown.");
        if (result.data) hydrate(result.data);
      } else {
        toastError(result.message);
      }
    });
  };

  if (loading) return <Loading />;

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle>Candidate profile</CardTitle>
        <div className="flex items-center gap-2">
          <label
            className={cn(
              buttonVariants({ variant: "outline" }),
              "cursor-pointer",
              isImporting && "pointer-events-none opacity-50",
            )}
          >
            <Upload className="h-4 w-4" />
            {isImporting ? "Importing…" : "Import markdown"}
            <input
              type="file"
              accept=".md,.markdown,text/markdown,text/plain"
              multiple
              className="hidden"
              onChange={(event) => onImportFiles(event.target.files)}
            />
          </label>
          <Button onClick={onSave} disabled={isPending}>
            {isPending ? "Saving…" : "Save"}
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="identity">
          <TabsList className="mb-4">
            <TabsTrigger value="identity">Identity</TabsTrigger>
            <TabsTrigger value="profile">Profile</TabsTrigger>
            <TabsTrigger value="behavioral">Behavioral</TabsTrigger>
            <TabsTrigger value="writing">Writing style</TabsTrigger>
            <TabsTrigger value="preferences">Preferences</TabsTrigger>
          </TabsList>

          <TabsContent value="identity" className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="fullName">Full name</Label>
              <Input
                id="fullName"
                value={identity.fullName}
                onChange={(event) =>
                  setIdentity({ ...identity, fullName: event.target.value })
                }
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="headline">Headline</Label>
              <Input
                id="headline"
                value={identity.headline}
                onChange={(event) =>
                  setIdentity({ ...identity, headline: event.target.value })
                }
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={identity.email}
                onChange={(event) =>
                  setIdentity({ ...identity, email: event.target.value })
                }
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="phone">Phone</Label>
              <Input
                id="phone"
                value={identity.phone}
                onChange={(event) =>
                  setIdentity({ ...identity, phone: event.target.value })
                }
              />
            </div>
            <div className="grid gap-2 sm:col-span-2">
              <Label htmlFor="location">Location</Label>
              <Input
                id="location"
                value={identity.location}
                onChange={(event) =>
                  setIdentity({ ...identity, location: event.target.value })
                }
              />
            </div>
          </TabsContent>

          <TabsContent value="profile" className="grid gap-2">
            <Label htmlFor="profileMarkdown">
              Candidate profile (markdown)
            </Label>
            <Textarea
              id="profileMarkdown"
              className="min-h-[420px] font-mono text-xs"
              value={docs.profileMarkdown}
              onChange={(event) =>
                setDocs({ ...docs, profileMarkdown: event.target.value })
              }
            />
          </TabsContent>

          <TabsContent value="behavioral" className="grid gap-2">
            <Label htmlFor="behavioralMarkdown">
              Behavioral profile (markdown)
            </Label>
            <Textarea
              id="behavioralMarkdown"
              className="min-h-[420px] font-mono text-xs"
              value={docs.behavioralMarkdown}
              onChange={(event) =>
                setDocs({ ...docs, behavioralMarkdown: event.target.value })
              }
            />
          </TabsContent>

          <TabsContent value="writing" className="grid gap-2">
            <Label htmlFor="writingStyleMarkdown">
              Writing style guide (markdown)
            </Label>
            <Textarea
              id="writingStyleMarkdown"
              className="min-h-[420px] font-mono text-xs"
              value={docs.writingStyleMarkdown}
              onChange={(event) =>
                setDocs({
                  ...docs,
                  writingStyleMarkdown: event.target.value,
                })
              }
            />
          </TabsContent>

          <TabsContent value="preferences" className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="salaryBaseline">Salary baseline</Label>
              <Input
                id="salaryBaseline"
                value={preferences.salaryBaseline}
                onChange={(event) =>
                  setPreferences({
                    ...preferences,
                    salaryBaseline: event.target.value,
                  })
                }
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="targetRoles">
                Target roles (one per line)
              </Label>
              <Textarea
                id="targetRoles"
                value={preferences.targetRoles}
                onChange={(event) =>
                  setPreferences({
                    ...preferences,
                    targetRoles: event.target.value,
                  })
                }
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="targetSectors">
                Target sectors (one per line)
              </Label>
              <Textarea
                id="targetSectors"
                value={preferences.targetSectors}
                onChange={(event) =>
                  setPreferences({
                    ...preferences,
                    targetSectors: event.target.value,
                  })
                }
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="dealBreakers">
                Deal-breakers (one per line)
              </Label>
              <Textarea
                id="dealBreakers"
                value={preferences.dealBreakers}
                onChange={(event) =>
                  setPreferences({
                    ...preferences,
                    dealBreakers: event.target.value,
                  })
                }
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="languages">
                Languages (one per line, e.g. English: B2)
              </Label>
              <Textarea
                id="languages"
                value={preferences.languages}
                onChange={(event) =>
                  setPreferences({
                    ...preferences,
                    languages: event.target.value,
                  })
                }
              />
            </div>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
};

export default CandidateProfileContainer;
