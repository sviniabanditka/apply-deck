"use client";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import {
  debriefInterview,
  mockInterviewTurn,
  suggestAnswer,
} from "@/actions/copilot.actions";
import { getJobsList } from "@/actions/job.actions";
import { getJobStages } from "@/actions/jobStage.actions";
import type {
  Debrief,
} from "@/models/copilot.model";
import ChatView, { ChatMessage, newChatId } from "./ChatView";
import {
  downsample,
  encodeWavPcm16,
  floatToInt16,
  isSilent,
} from "@/lib/copilot/audio";
import { toastError, toastSuccess } from "@/lib/toast";
import { Button } from "../ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { Textarea } from "../ui/textarea";
import Loading from "../Loading";

interface JobOption {
  id: string;
  label: string;
}

interface StageOption {
  id: string;
  label: string;
}

interface MockTurnItem {
  role: "interviewer" | "candidate";
  text: string;
}

type AudioChannel = "system" | "mic";

interface ChannelCapture {
  context: AudioContext;
  stop: () => void;
}

const CopilotContainer = ({
  initialJobId,
  initialStageId,
}: {
  initialJobId?: string;
  initialStageId?: string;
}) => {
  const [jobs, setJobs] = useState<JobOption[]>([]);
  const [stages, setStages] = useState<StageOption[]>([]);
  const [jobId, setJobId] = useState("");
  const [stageId, setStageId] = useState("");
  const [loading, setLoading] = useState(true);

  // Live
  const [question, setQuestion] = useState("");
  const [liveMessages, setLiveMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [systemOn, setSystemOn] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [autoSuggest, setAutoSuggest] = useState(true);
  const [segmentsSent, setSegmentsSent] = useState(0);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const [lastSegmentAt, setLastSegmentAt] = useState<string | null>(null);
  const [lastHeard, setLastHeard] = useState<string | null>(null);
  const [isSuggesting, startSuggesting] = useTransition();
  const capturesRef = useRef<Partial<Record<AudioChannel, ChannelCapture>>>({});
  const suggestTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const jobIdRef = useRef(jobId);
  jobIdRef.current = jobId;
  const questionRef = useRef(question);
  questionRef.current = question;
  const autoSuggestRef = useRef(autoSuggest);
  autoSuggestRef.current = autoSuggest;

  // Mock
  const [history, setHistory] = useState<MockTurnItem[]>([]);
  const [mockMessages, setMockMessages] = useState<ChatMessage[]>([]);
  const [lastGeneratedBy, setLastGeneratedBy] = useState<string | null>(null);
  const [answer, setAnswer] = useState("");
  const [isMocking, startMocking] = useTransition();

  // Debrief
  const [transcript, setTranscript] = useState("");
  const [debrief, setDebrief] = useState<
    (Debrief & { createdQuestions: number; linked: boolean }) | null
  >(null);
  const [isDebriefing, startDebriefing] = useTransition();

  useEffect(() => {
    getJobsList(1, 100)
      .then((result: any) => {
        if (result?.success) {
          const options = (result.data ?? []).map((job: any) => ({
            id: job.id,
            label: `${job.JobTitle?.label ?? "Job"}${
              job.Company?.label ? ` · ${job.Company.label}` : ""
            }`,
          }));
          setJobs(options);
          const preferred =
            initialJobId && options.some((o: JobOption) => o.id === initialJobId)
              ? initialJobId
              : options[0]?.id;
          if (preferred) setJobId(preferred);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const loadStages = useCallback(
    async (id: string) => {
      if (!id) {
        setStages([]);
        return;
      }
      const result: any = await getJobStages(id);
      if (Array.isArray(result)) {
        setStages(
          result.map((stage: any) => ({
            id: stage.id,
            label: stage.StageType?.label ?? "Stage",
          })),
        );
        if (initialStageId && result.some((stage: any) => stage.id === initialStageId)) {
          setStageId(initialStageId);
        }
      }
    },
    [],
  );

  useEffect(() => {
    setStageId("");
    setLiveMessages([]);
    setQuestion("");
    setHistory([]);
    setMockMessages([]);
    setDebrief(null);
    void loadStages(jobId);
  }, [jobId, loadStages]);

  const stageIdRef = useRef(stageId);
  stageIdRef.current = stageId;

  // Appends transcribed text to the live chat, growing the last bubble of the
  // same speaker instead of fragmenting every 2s segment into a new message.
  const appendLiveText = useCallback(
    (role: "interviewer" | "candidate", text: string) => {
      setLiveMessages((prev) => {
        const last = prev[prev.length - 1];
        if (last && last.role === role && !last.suggestion && !last.pending) {
          const grown = [...prev];
          grown[grown.length - 1] = {
            ...last,
            text: `${last.text ?? ""} ${text}`.trim(),
          };
          return grown;
        }
        return [...prev, { id: newChatId(), role, text }];
      });
    },
    [],
  );

  const requestSuggestion = useCallback(
    async (questionText: string) => {
      const currentJob = jobIdRef.current;
      if (!currentJob) return;
      const pendingId = newChatId();
      setLiveMessages((prev) => [
        ...prev,
        { id: pendingId, role: "copilot", pending: true },
      ]);

      const result = await suggestAnswer({
        jobId: currentJob,
        stageId: stageIdRef.current || undefined,
        question: questionText.slice(-1200),
      });

      setLiveMessages((prev) =>
        prev.map((message) => {
          if (message.id !== pendingId) return message;
          if (result.success && result.data) {
            return { id: pendingId, role: "copilot", suggestion: result.data };
          }
          return {
            id: pendingId,
            role: "copilot",
            text: result.success
              ? "No suggestion returned."
              : (result.message ?? "Suggestion failed."),
          };
        }),
      );
      if (!result.success) toastError(result.message);
    },
    [],
  );

  const scheduleAutoSuggest = useCallback(() => {
    if (suggestTimerRef.current) clearTimeout(suggestTimerRef.current);
    suggestTimerRef.current = setTimeout(() => {
      const currentQuestion = questionRef.current.trim();
      if (currentQuestion.length < 10) return;
      void requestSuggestion(currentQuestion);
    }, 1500);
  }, [requestSuggestion]);

  const sendSegment = useCallback(
    async (channel: AudioChannel, wav: Blob) => {
      const form = new FormData();
      form.append("audio", wav, "segment.wav");
      form.append("channel", channel);
      const response = await fetch("/api/copilot/transcribe", {
        method: "POST",
        body: form,
      }).catch(() => null);
      if (!response) {
        setCaptureError("Transcription request failed (network).");
        return;
      }
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setCaptureError(
          typeof data?.error === "string"
            ? data.error
            : `Transcription failed (HTTP ${response.status}).`,
        );
        return;
      }

      setSegmentsSent((count) => count + 1);
      setLastSegmentAt(new Date().toLocaleTimeString());

      const data = await response.json().catch(() => null);
      const text = typeof data?.text === "string" ? data.text.trim() : "";
      setLastHeard(
        text ? `${channel === "system" ? "Interviewer" : "You"}: ${text}` : "(empty transcription)",
      );
      if (!text) return;

      if (channel === "system") {
        appendLiveText("interviewer", text);
        setQuestion((current) => `${current} ${text}`.trim().slice(-1200));
        if (autoSuggestRef.current) scheduleAutoSuggest();
      } else {
        appendLiveText("candidate", text);
      }
    },
    [appendLiveText, scheduleAutoSuggest],
  );

  const startChannel = useCallback(
    async (channel: AudioChannel, stream: MediaStream) => {
      const context = new AudioContext();
      // A context created after the share-picker await can start suspended;
      // without resume() the processor below never fires.
      await context.resume().catch(() => undefined);
      const source = context.createMediaStreamSource(stream);
      const processor = context.createScriptProcessor(4096, 1, 1);
      const mute = context.createGain();
      mute.gain.value = 0;
      source.connect(processor);
      processor.connect(mute);
      mute.connect(context.destination);

      const targetSamples = context.sampleRate * 3; // ~3s segments (2s fragments whisper often drops)
      let pending: Float32Array[] = [];
      let pendingCount = 0;

      processor.onaudioprocess = (event) => {
        const data = new Float32Array(event.inputBuffer.getChannelData(0));
        pending.push(data);
        pendingCount += data.length;
        if (pendingCount < targetSamples) return;

        const merged = new Float32Array(pendingCount);
        let offset = 0;
        for (const chunk of pending) {
          merged.set(chunk, offset);
          offset += chunk.length;
        }
        pending = [];
        pendingCount = 0;

        if (isSilent(merged)) return;
        const wav = encodeWavPcm16(
          floatToInt16(downsample(merged, context.sampleRate)),
        );
        void sendSegment(channel, wav);
      };

      stream.getAudioTracks().forEach((track) => {
        track.onended = () => {
          stopChannel(channel);
        };
      });

      capturesRef.current[channel] = {
        context,
        stop: () => {
          processor.onaudioprocess = null;
          processor.disconnect();
          source.disconnect();
          void context.close();
          stream.getTracks().forEach((track) => track.stop());
        },
      };
    },
    [sendSegment],
  );

  const stopChannel = useCallback((channel: AudioChannel) => {
    capturesRef.current[channel]?.stop();
    delete capturesRef.current[channel];
    if (channel === "system") setSystemOn(false);
    else setMicOn(false);
  }, []);

  const toggleSystemAudio = async () => {
    if (systemOn) {
      stopChannel("system");
      return;
    }
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getDisplayMedia({
          audio: true,
          video: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getDisplayMedia({
          audio: true,
          video: true,
        });
      }
      if (stream.getAudioTracks().length === 0) {
        stream.getTracks().forEach((track) => track.stop());
        toastError(
          "No tab audio was shared. In the picker, choose a browser tab (not the whole screen) and enable its audio.",
        );
        return;
      }
      // NOTE: video tracks are deliberately not stopped here — stopping them
      // ends the capture session in some browsers. They are unused.
      await startChannel("system", stream);
      setSystemOn(true);
      setCaptureError(null);
    } catch {
      toastError("Could not start tab audio capture.");
    }
  };

  const toggleMic = async () => {
    if (micOn) {
      stopChannel("mic");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      await startChannel("mic", stream);
      setMicOn(true);
      setCaptureError(null);
    } catch {
      toastError("Could not access the microphone.");
    }
  };

  useEffect(
    () => () => {
      capturesRef.current.system?.stop();
      capturesRef.current.mic?.stop();
      if (suggestTimerRef.current) clearTimeout(suggestTimerRef.current);
    },
    [],
  );

  const onSuggest = () => {
    const text = chatInput.trim();
    if (!jobId || text.length < 3) return;
    setLiveMessages((prev) => [
      ...prev,
      { id: newChatId(), role: "interviewer", text },
    ]);
    setQuestion(text);
    setChatInput("");
    startSuggesting(() => requestSuggestion(text));
  };

  const onMockStart = () => {
    if (!jobId) return;
    startMocking(async () => {
      const result = await mockInterviewTurn({
        jobId,
        stageId: stageId || undefined,
        history: [],
      });
      if (result.success && result.data) {
        if (result.data.generatedBy) setLastGeneratedBy(result.data.generatedBy);
        const first: MockTurnItem = {
          role: "interviewer",
          text: result.data.nextQuestion,
        };
        setHistory([first]);
        setMockMessages([{ id: newChatId(), ...first }]);
      } else if (!result.success) {
        toastError(result.message);
      }
    });
  };

  const onMockAnswer = () => {
    if (!jobId) return;
    const nextHistory: MockTurnItem[] = [
      ...history,
      { role: "candidate", text: answer },
    ];
    startMocking(async () => {
      const result = await mockInterviewTurn({
        jobId,
        stageId: stageId || undefined,
        history: nextHistory,
      });
      if (result.success && result.data) {
        const data = result.data;
        if (data.generatedBy) setLastGeneratedBy(data.generatedBy);
        const next: MockTurnItem = {
          role: "interviewer",
          text: data.nextQuestion,
        };
        setHistory([...nextHistory, next]);
        setMockMessages((prev) => [
          ...prev,
          { id: newChatId(), role: "candidate", text: answer },
          ...(data.feedback
            ? [
                {
                  id: newChatId(),
                  role: "copilot" as const,
                  text: `Feedback: ${data.feedback}`,
                },
              ]
            : []),
          { id: newChatId(), ...next },
        ]);
        setAnswer("");
        if (data.isFinal) toastSuccess("Mock interview wrapped up.");
      } else if (!result.success) {
        toastError(result.message);
      }
    });
  };

  const onDebrief = () => {
    if (!jobId) return;
    startDebriefing(async () => {
      const result = await debriefInterview({
        jobId,
        stageId: stageId || undefined,
        transcript,
      });
      if (result.success && result.data) {
        setDebrief(result.data);
        toastSuccess(
          `Debrief saved: ${result.data.createdQuestions} new question(s) in the bank.`,
        );
      } else if (!result.success) {
        toastError(result.message);
      }
    });
  };

  if (loading) return <Loading />;

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Interview copilot</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <p className="text-sm text-muted-foreground">
            Suggestions are built from your profile, prep pack and retrieved
            notes. Use live mode only where recording and AI assistance are
            allowed and disclosed.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="copilot-job">Job</Label>
              <select
                id="copilot-job"
                className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                value={jobId}
                onChange={(event) => setJobId(event.target.value)}
              >
                <option value="">Choose a job…</option>
                {jobs.map((job) => (
                  <option key={job.id} value={job.id}>
                    {job.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="copilot-stage">Stage (optional)</Label>
              <select
                id="copilot-stage"
                className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                value={stageId}
                onChange={(event) => setStageId(event.target.value)}
              >
                <option value="">No stage</option>
                {stages.map((stage) => (
                  <option key={stage.id} value={stage.id}>
                    {stage.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

                  </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-6">
          <Tabs defaultValue="live">
            <TabsList className="mb-4">
              <TabsTrigger value="live">Live</TabsTrigger>
              <TabsTrigger value="mock">Mock interview</TabsTrigger>
              <TabsTrigger value="debrief">Debrief</TabsTrigger>
            </TabsList>

            <TabsContent value="live" className="grid gap-4">
              <div className="grid gap-3 rounded-md border p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant={systemOn ? "destructive" : "outline"}
                    onClick={toggleSystemAudio}
                  >
                    {systemOn ? "Stop tab audio" : "Share tab audio"}
                  </Button>
                  <Button
                    variant={micOn ? "destructive" : "outline"}
                    onClick={toggleMic}
                  >
                    {micOn ? "Stop microphone" : "Microphone"}
                  </Button>
                  <label className="ml-auto flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={autoSuggest}
                      onChange={(event) => setAutoSuggest(event.target.checked)}
                    />
                    Auto-suggest
                  </label>
                </div>
                <p className="text-xs text-muted-foreground">
                  Share the browser tab where the call runs and enable its
                  audio. Audio is transcribed in ~2s segments by the STT
                  provider below; the interviewer channel triggers suggestions.
                </p>
                {(segmentsSent > 0 || captureError) && (
                  <p className="text-xs text-muted-foreground">
                    Segments transcribed: {segmentsSent}
                    {lastSegmentAt ? ` · last at ${lastSegmentAt}` : ""}
                    {lastHeard && <> · {lastHeard}</>}
                    {captureError && (
                      <span className="text-red-600"> · {captureError}</span>
                    )}
                  </p>
                )}
              </div>

              <ChatView
                messages={liveMessages}
                emptyHint="Share the call tab audio above — the interviewer's words will appear here, followed by copilot suggestions."
              />
              <div className="flex gap-2">
                <Input
                  id="live-question"
                  placeholder="…or type what they just asked"
                  value={chatInput}
                  onChange={(event) => setChatInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") onSuggest();
                  }}
                />
                <Button
                  onClick={onSuggest}
                  disabled={isSuggesting || !jobId || chatInput.trim().length < 3}
                >
                  {isSuggesting ? "Thinking…" : "Suggest"}
                </Button>
              </div>

                          </TabsContent>

            <TabsContent value="mock" className="grid gap-4">
              {history.length === 0 ? (
                <div>
                  <Button onClick={onMockStart} disabled={isMocking || !jobId}>
                    {isMocking ? "Starting…" : "Start mock interview"}
                  </Button>
                </div>
              ) : (
                <>
                  <ChatView
                    messages={mockMessages}
                    emptyHint="Start the mock interview to begin."
                  />
                  {lastGeneratedBy && (
                    <p className="text-xs text-muted-foreground">
                      Generated by {lastGeneratedBy}
                    </p>
                  )}
                  <div className="flex gap-2">
                    <Input
                      placeholder="Your answer…"
                      value={answer}
                      onChange={(event) => setAnswer(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" && answer.trim()) onMockAnswer();
                      }}
                    />
                    <Button
                      onClick={onMockAnswer}
                      disabled={isMocking || !answer.trim()}
                    >
                      {isMocking ? "…" : "Answer"}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={onMockStart}
                      disabled={isMocking}
                    >
                      Restart
                    </Button>
                  </div>
                </>
              )}
            </TabsContent>

            <TabsContent value="debrief" className="grid gap-4">
              <div className="grid gap-2">
                <Label htmlFor="debrief-transcript">
                  Transcript or notes from the interview
                </Label>
                <Textarea
                  id="debrief-transcript"
                  className="min-h-[200px]"
                  placeholder="Paste the transcript or your notes…"
                  value={transcript}
                  onChange={(event) => setTranscript(event.target.value)}
                />
              </div>
              <div>
                <Button
                  onClick={onDebrief}
                  disabled={isDebriefing || !jobId || transcript.trim().length < 30}
                >
                  {isDebriefing ? "Analyzing…" : "Analyze and bank questions"}
                </Button>
              </div>
              {debrief && (
                <div className="grid gap-3 rounded-md border p-4 text-sm">
                  <p>{debrief.summary}</p>
                  {debrief.generatedBy && (
                    <p className="text-xs text-muted-foreground">
                      Generated by {debrief.generatedBy}
                    </p>
                  )}
                  {debrief.questionsAsked.length > 0 && (
                    <div>
                      <p className="font-medium">Questions asked</p>
                      <ul className="list-disc pl-5">
                        {debrief.questionsAsked.map((line, index) => (
                          <li key={index}>{line}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {debrief.nextSteps.length > 0 && (
                    <div>
                      <p className="font-medium">Next steps</p>
                      <ul className="list-disc pl-5">
                        {debrief.nextSteps.map((line, index) => (
                          <li key={index}>{line}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
};

export default CopilotContainer;
