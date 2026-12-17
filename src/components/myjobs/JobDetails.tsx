"use client";
import {
  Company,
  JobLocation,
  JobResponse,
  JobSource,
  JobStatus,
  JobTitle,
  Tag,
} from "@/models/job.model";
import type { ContactInfo, CoverLetter } from "@/models/profile.model";
import { Badge } from "../ui/badge";
import { Card } from "../ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import {
  CalendarClock,
  FileText,
  FolderOpen,
  Mail,
  Sparkles,
  StickyNote,
  Users,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useTabQueryParam } from "@/hooks/useTabQueryParam";
import { useAgentChat } from "@/components/agent/AgentChatProvider";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../ui/alert-dialog";
import { NotesSection } from "./NotesSection";
import { useState, useMemo } from "react";
import { MatchDetails } from "../automations/MatchDetails";
import type { JobMatchData } from "@/models/ai.schemas";
import { DeleteAlertDialog } from "../DeleteAlertDialog";
import { AddJob } from "./AddJob";
import { deleteJobById, updateJobStatus } from "@/actions/job.actions";
import { toastError, toastSuccess } from "@/lib/toast";
import { JobDetailsHeader } from "./job-details/JobDetailsHeader";
import { JobSummaryCard } from "./job-details/JobSummaryCard";
import { JobDescriptionTab } from "./job-details/JobDescriptionTab";
import { JobTabEmptyState } from "./job-details/JobTabEmptyState";
import { CoverLetterTab } from "./job-details/CoverLetterTab";
import { useAutoMatch } from "./job-details/useAutoMatch";
import { JobContactsTab } from "./job-details/JobContactsTab";
import JobDocumentsTab from "./job-details/JobDocumentsTab";
import { JobTimelineTab } from "./job-details/timeline/JobTimelineTab";
import { useJobStages } from "./job-details/timeline/useJobStages";
import { UpdateStatusMenu } from "./job-details/timeline/UpdateStatusMenu";
import { AddStageDialog } from "@/components/AddStageDialog";
import { LinkInterviewersDialog } from "./job-details/timeline/LinkInterviewersDialog";
import { AddPrepQuestionsDialog } from "./job-details/timeline/AddPrepQuestionsDialog";
import type { JobStage, JobStageTypeRef } from "@/models/jobStage.model";

const JOB_DETAIL_TABS = [
  "description",
  "timeline",
  "match",
  "letter",
  "documents",
  "contacts",
  "notes",
] as const;

const TAB_TRIGGER =
  "gap-1.5 rounded-lg px-3 py-2 text-[13px] font-medium text-muted-foreground data-[state=active]:bg-primary/10 data-[state=active]:text-primary data-[state=active]:shadow-none";

type JobDetailsProps = {
  job: JobResponse;
  jobStatuses: JobStatus[];
  companies: Company[];
  titles: JobTitle[];
  locations: JobLocation[];
  sources: JobSource[];
  tags: Tag[];
  stageTypes: JobStageTypeRef[];
  contactInfo?: ContactInfo | null;
};

function JobDetails({
  job,
  jobStatuses,
  companies,
  titles,
  locations,
  sources,
  tags,
  stageTypes,
  contactInfo,
}: JobDetailsProps) {
  const {
    open: openChat,
    clear: clearChat,
    sendMessage,
    approvalPending,
    busy: chatBusy,
  } = useAgentChat();
  const [showClearChatConfirm, setShowClearChatConfirm] = useState(false);
  const [pendingChatMessage, setPendingChatMessage] = useState("");
  const [editJobTarget, setEditJobTarget] = useState<JobResponse | null>(
    null,
  );
  const [deleteAlertOpen, setDeleteAlertOpen] = useState(false);
  const [noteOpenTrigger, setNoteOpenTrigger] = useState(0);
  const [notesCount, setNotesCount] = useState(0);
  const [contactLinks, setContactLinks] = useState(job.contactLinks ?? []);
  const {
    stages,
    currentStage,
    selectedStage,
    selectedStageId,
    selectStage,
    reload: reloadStages,
  } = useJobStages(job.id, job.stages ?? []);
  // Derived, never mirrored: the status is the current stage's parent status,
  // and six server-side write paths keep Job.statusId equal to it. State here
  // would go stale on every stage add, edit or delete that moves the status.
  // job.Status covers the stageless job, which keeps whatever status it had.
  const currentStatus = currentStage?.StageType.Status ?? job.Status;
  const [addStageTarget, setAddStageTarget] = useState<
    { mode: "create" } | { mode: "edit"; stage: JobStage } | null
  >(null);
  const [linkInterviewersOpen, setLinkInterviewersOpen] = useState(false);
  const [prepQuestionsOpen, setPrepQuestionsOpen] = useState(false);
  const router = useRouter();
  const [activeTab, handleTabChange] = useTabQueryParam(
    JOB_DETAIL_TABS,
    "description",
  );
  const goBack = () => router.back();

  // Derived from the server prop, not local state: the chat saves the match
  // server-side and fires router.refresh(), so mirrored state would go stale.
  const parsedMatchData = useMemo(() => {
    if (!job.matchData) return null;
    try {
      return JSON.parse(job.matchData) as JobMatchData;
    } catch {
      return null;
    }
  }, [job.matchData]);

  // Every generated pair lands in job.coverLetterLinks. Older data and mock
  // fixtures may only carry the legacy Job.CoverLetter pointer, so merge both
  // and de-duplicate by id.
  const coverLetters = useMemo<CoverLetter[]>(() => {
    const seen = new Set<string>();
    const list: CoverLetter[] = [];
    const add = (letter: CoverLetter | null | undefined) => {
      if (!letter) return;
      const key = letter.id ?? `${letter.title}:${letter.createdAt}`;
      if (seen.has(key)) return;
      seen.add(key);
      list.push(letter);
    };
    for (const link of job.coverLetterLinks ?? []) add(link.coverLetter);
    add(job.CoverLetter);
    return list;
  }, [job.coverLetterLinks, job.CoverLetter]);

  const jobLabel = `${job.JobTitle?.label ?? "this job"}${
    job.Company?.label ? ` at ${job.Company.label}` : ""
  }`;

  // Panel first so a failed clear can never leave a button looking dead, and
  // the message is sent either way — a conversation that would not clear is no
  // reason to withhold it.
  const startChat = async (text: string) => {
    openChat();
    try {
      await clearChat();
    } catch {
      // Reported by the action itself; the message still goes out.
    }
    void sendMessage({ parts: [{ type: "text", text }] });
  };

  const requestChat = (text: string) => {
    if (approvalPending) {
      setPendingChatMessage(text);
      setShowClearChatConfirm(true);
      return;
    }
    void startChat(text);
  };

  const onMatch = () => requestChat(`Match my resume to ${jobLabel}`);
  const onCoverLetter = () =>
    requestChat(`Write a cover letter for ${jobLabel}`);
  const onGenerateCv = () =>
    requestChat(`Tailor my CV to ${jobLabel}`);

  useAutoMatch(onMatch);

  // Doubles as the busy gate: the header button, the empty state and
  // Regenerate all key on this one reason.
  const coverLetterBlockedReason =
    job.descriptionCompleteness === "title-only"
      ? "Add a job description first"
      : chatBusy
        ? "The assistant is busy"
        : undefined;
  const cvBlockedReason =
    job.descriptionCompleteness === "title-only"
      ? "Add a job description first"
      : chatBusy
        ? "The assistant is busy"
        : undefined;

  const onEditJob = () => {
    setEditJobTarget({ ...job, Status: currentStatus });
  };

  const resetEditJob = () => setEditJobTarget(null);

  const onAddNote = () => {
    handleTabChange("notes");
    setNoteOpenTrigger((prev) => prev + 1);
  };

  const onChangeStatus = async (status: JobStatus) => {
    const { success, message } = await updateJobStatus(job.id, status);
    if (success) {
      // The status change appends a stage server-side, and the badge reads
      // that stage, so this is awaited rather than fired off.
      await reloadStages();
      // applied/appliedDate may have changed too, and they come from the prop.
      router.refresh();
      toastSuccess(`Job has been updated successfully`);
    } else {
      toastError(message);
    }
  };

  const onDeleteJob = async () => {
    const { success, message } = await deleteJobById(job.id);
    if (success) {
      toastSuccess(`Job has been deleted successfully`);
      router.push("/dashboard/myjobs");
    } else {
      toastError(message);
    }
  };

  return (
    <>
      <div className="space-y-5 py-6">
        <JobDetailsHeader
          job={job}
          coverLetterBlockedReason={coverLetterBlockedReason}
          cvBlockedReason={cvBlockedReason}
          chatBusy={chatBusy}
          onBack={goBack}
          onMatch={onMatch}
          onCoverLetter={onCoverLetter}
          onGenerateCv={onGenerateCv}
          onEdit={onEditJob}
          onDelete={() => setDeleteAlertOpen(true)}
          onAddNote={onAddNote}
          updateStatusMenu={
            <UpdateStatusMenu
              targetStage={selectedStage ?? currentStage}
              jobStatuses={jobStatuses}
              currentStatusId={currentStatus.id}
              onChangeStatus={onChangeStatus}
              onAddStage={() => setAddStageTarget({ mode: "create" })}
              onLinkInterviewers={() => setLinkInterviewersOpen(true)}
              onAddPrepQuestions={() => setPrepQuestionsOpen(true)}
            />
          }
        />

        <JobSummaryCard
          job={job}
          currentStatus={currentStatus}
          matchData={parsedMatchData}
        />

        <Tabs value={activeTab} onValueChange={handleTabChange}>
          <TabsList className="h-auto w-full justify-start gap-1 overflow-x-auto rounded-xl border bg-card p-1 shadow-xs">
            <TabsTrigger value="description" className={TAB_TRIGGER}>
              <FileText className="h-3.5 w-3.5" />
              Description
            </TabsTrigger>
            <TabsTrigger value="timeline" className={TAB_TRIGGER}>
              <CalendarClock className="h-3.5 w-3.5" />
              Timeline
              {stages.length > 0 && (
                <Badge
                  variant="secondary"
                  className="ml-1 h-5 min-w-5 px-1.5 text-[11px] font-semibold"
                >
                  {stages.length}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="match" className={TAB_TRIGGER}>
              <Sparkles className="h-3.5 w-3.5" />
              AI Match
            </TabsTrigger>
            <TabsTrigger value="letter" className={TAB_TRIGGER}>
              <Mail className="h-3.5 w-3.5" />
              Cover Letter
            </TabsTrigger>
            <TabsTrigger value="documents" className={TAB_TRIGGER}>
              <FolderOpen className="h-3.5 w-3.5" />
              Documents
            </TabsTrigger>
            <TabsTrigger value="contacts" className={TAB_TRIGGER}>
              <Users className="h-3.5 w-3.5" />
              Contacts
              {contactLinks.length > 0 && (
                <Badge
                  variant="secondary"
                  className="ml-1 h-5 min-w-5 px-1.5 text-[11px] font-semibold"
                >
                  {contactLinks.length}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="notes" className={TAB_TRIGGER}>
              <StickyNote className="h-3.5 w-3.5" />
              Notes
              {notesCount > 0 && (
                <Badge
                  variant="secondary"
                  className="ml-1 h-5 min-w-5 px-1.5 text-[11px] font-semibold"
                >
                  {notesCount}
                </Badge>
              )}
            </TabsTrigger>
          </TabsList>
          <TabsContent value="description" className="mt-4">
            <Card className="p-5 sm:p-6">
              <JobDescriptionTab
                description={job?.description}
                jobUrl={job?.jobUrl}
              />
            </Card>
          </TabsContent>
          <TabsContent value="match" className="mt-4">
            <Card className="p-5 sm:p-6">
              {parsedMatchData && parsedMatchData.analyzed !== false ? (
                <MatchDetails matchData={parsedMatchData} />
              ) : (
                <JobTabEmptyState
                  icon={Sparkles}
                  title="No match analysis yet"
                  description="Run an AI match to see how your resume lines up with this posting, and where the gaps are."
                  actionLabel="Match with AI"
                  onAction={onMatch}
                  actionDisabled={chatBusy}
                  actionTitle={chatBusy ? "The assistant is busy" : undefined}
                />
              )}
            </Card>
          </TabsContent>
          <TabsContent value="timeline" className="mt-4">
            <JobTimelineTab
              stages={stages}
              stageTypes={stageTypes}
              selectedStageId={selectedStageId}
              currentStageId={currentStage?.id ?? null}
              onSelect={selectStage}
              onAddStage={() => setAddStageTarget({ mode: "create" })}
              onEditStage={(stage) => setAddStageTarget({ mode: "edit", stage })}
              onLinkInterviewers={() => setLinkInterviewersOpen(true)}
              onAddPrepQuestions={() => setPrepQuestionsOpen(true)}
              onChanged={reloadStages}
            />
          </TabsContent>
          <TabsContent value="letter" className="mt-4">
            <Card className="p-6">
              <CoverLetterTab
                letters={coverLetters}
                blockedReason={coverLetterBlockedReason}
                onGenerate={onCoverLetter}
                contactInfo={contactInfo}
              />
            </Card>
          </TabsContent>
          {/* forceMount keeps ⋮ → Add a Note and the count badge working off-tab. */}
          <TabsContent
            value="notes"
            className="mt-4 data-[state=inactive]:hidden"
            forceMount
          >
            <Card className="p-6">
              <NotesSection
                jobId={job.id}
                openTrigger={noteOpenTrigger}
                onCountChange={setNotesCount}
              />
            </Card>
          </TabsContent>
          <TabsContent value="documents" className="mt-4">
            <Card className="p-6">
              <JobDocumentsTab
                jobId={job.id}
                resume={job.Resume}
                stageTypes={stageTypes}
                onStageApplied={() => {
                  void reloadStages();
                  router.refresh();
                }}
              />
            </Card>
          </TabsContent>
          <TabsContent value="contacts" className="mt-4">
            <Card className="p-6">
              <JobContactsTab
                jobId={job.id}
                links={contactLinks}
                onLinksChange={setContactLinks}
                companies={companies}
                locations={locations}
              />
            </Card>
          </TabsContent>
        </Tabs>
      </div>
      <AddJob
        jobStatuses={jobStatuses}
        companies={companies}
        jobTitles={titles}
        locations={locations}
        jobSources={sources}
        tags={tags}
        editJob={editJobTarget}
        resetEditJob={resetEditJob}
        hideTrigger
        redirectPath={`/dashboard/myjobs/${job.id}?tab=${activeTab}`}
      />
      <AddStageDialog
        open={!!addStageTarget}
        jobId={job.id}
        jobLabel={`${job.JobTitle?.label ?? ""}${
          job.Company?.label ? ` · ${job.Company.label}` : ""
        }`}
        stage={addStageTarget?.mode === "edit" ? addStageTarget.stage : null}
        stageTypes={stageTypes}
        jobStatuses={jobStatuses}
        onOpenChange={(open) => !open && setAddStageTarget(null)}
        onSaved={() => {
          void reloadStages();
          router.refresh();
        }}
      />
      <LinkInterviewersDialog
        open={linkInterviewersOpen}
        stage={selectedStage ?? currentStage}
        onOpenChange={setLinkInterviewersOpen}
        onLinked={() => {
          void reloadStages();
          router.refresh();
        }}
      />
      <AddPrepQuestionsDialog
        open={prepQuestionsOpen}
        stage={selectedStage ?? currentStage}
        onOpenChange={setPrepQuestionsOpen}
        onAdded={() => void reloadStages()}
      />
      <DeleteAlertDialog
        pageTitle="job"
        open={deleteAlertOpen}
        onOpenChange={setDeleteAlertOpen}
        onDelete={onDeleteJob}
      />
      {/* CLEAR CHAT BEFORE AN AI ACTION CONFIRM */}
      <AlertDialog
        open={showClearChatConfirm}
        onOpenChange={setShowClearChatConfirm}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear the assistant conversation?</AlertDialogTitle>
            <AlertDialogDescription>
              A job is waiting for your approval in the assistant. Starting this
              clears the conversation, and that job will not be saved.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void startChat(pendingChatMessage)}>
              Clear and continue
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export default JobDetails;
