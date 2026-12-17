"use client";
import { useEffect, useRef } from "react";
import { Sparkles } from "lucide-react";
import type {
  CopilotSuggestion,
} from "@/models/copilot.model";
import { cn } from "@/lib/utils";

export type ChatRole = "interviewer" | "candidate" | "copilot";

export interface ChatMessage {
  id: string;
  role: ChatRole;
  text?: string;
  suggestion?: CopilotSuggestion;
  pending?: boolean;
}

export function newChatId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

const SuggestionCard = ({ suggestion }: { suggestion: CopilotSuggestion }) => (
  <div className="grid gap-2 text-sm">
    {suggestion.outline.length > 0 && (
      <div>
        <p className="font-medium">Outline</p>
        <ol className="list-decimal pl-5">
          {suggestion.outline.map((line, index) => (
            <li key={index}>{line}</li>
          ))}
        </ol>
      </div>
    )}
    {suggestion.keyPoints.length > 0 && (
      <div>
        <p className="font-medium">Key points</p>
        <ul className="list-disc pl-5">
          {suggestion.keyPoints.map((line, index) => (
            <li key={index}>{line}</li>
          ))}
        </ul>
      </div>
    )}
    {suggestion.starHint && (
      <p>
        <span className="font-medium">STAR: </span>
        {suggestion.starHint}
      </p>
    )}
    {suggestion.followUpQuestions.length > 0 && (
      <div>
        <p className="font-medium">Ask them</p>
        <ul className="list-disc pl-5">
          {suggestion.followUpQuestions.map((line, index) => (
            <li key={index}>{line}</li>
          ))}
        </ul>
      </div>
    )}
    {suggestion.caution && (
      <p className="text-amber-600">{suggestion.caution}</p>
    )}
  </div>
);

const ROLE_LABEL: Record<ChatRole, string> = {
  interviewer: "Interviewer",
  candidate: "You",
  copilot: "Copilot",
};

interface ChatViewProps {
  messages: ChatMessage[];
  emptyHint?: string;
  heightClass?: string;
}

const ChatView = ({
  messages,
  emptyHint = "No messages yet.",
  heightClass = "h-[420px]",
}: ChatViewProps) => {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  return (
    <div
      ref={scrollRef}
      className={cn(
        "overflow-y-auto rounded-md border bg-background p-3",
        heightClass,
      )}
      aria-label="Interview chat"
    >
      {messages.length === 0 ? (
        <p className="text-sm text-muted-foreground">{emptyHint}</p>
      ) : (
        <div className="flex flex-col gap-3">
          {messages.map((message) => {
            if (message.role === "copilot") {
              return (
                <div
                  key={message.id}
                  className="max-w-[92%] self-start rounded-lg border border-primary/30 border-l-4 border-l-primary bg-primary/5 p-3"
                >
                  <p className="mb-1.5 flex items-center gap-1 text-xs font-semibold text-primary">
                    <Sparkles className="h-3 w-3" />
                    Copilot
                    {message.suggestion?.generatedBy && (
                      <span className="font-normal text-muted-foreground">
                        · {message.suggestion.generatedBy}
                      </span>
                    )}
                  </p>
                  {message.pending ? (
                    <p className="animate-pulse text-sm text-muted-foreground">
                      Thinking…
                    </p>
                  ) : message.suggestion ? (
                    <SuggestionCard suggestion={message.suggestion} />
                  ) : (
                    <p className="text-sm">{message.text}</p>
                  )}
                </div>
              );
            }

            const mine = message.role === "candidate";
            return (
              <div
                key={message.id}
                className={cn(
                  "max-w-[85%] rounded-lg p-3",
                  mine
                    ? "self-end bg-primary text-primary-foreground"
                    : "self-start bg-muted",
                )}
              >
                <p
                  className={cn(
                    "mb-1 text-xs font-semibold",
                    mine ? "text-primary-foreground/80" : "text-muted-foreground",
                  )}
                >
                  {ROLE_LABEL[message.role]}
                </p>
                <p className="whitespace-pre-wrap text-sm">{message.text}</p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ChatView;
