"use client";
import { useCallback, useEffect, useState, useTransition } from "react";
import {
  deleteEmailSettings,
  getEmailSettings,
  saveEmailSettings,
  scanEmailSignals,
  EmailScanProposal,
} from "@/actions/email.actions";
import { applyEmailSignal } from "@/actions/signal.actions";
import { EmailSettingsView } from "@/models/email.model";
import type { JobStageTypeRef } from "@/models/jobStage.model";
import { toastError, toastSuccess } from "@/lib/toast";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";

interface EmailScanPanelProps {
  jobId: string;
  stageTypes: JobStageTypeRef[];
  onStageApplied: () => void;
}

const EmailScanPanel = ({
  jobId,
  stageTypes,
  onStageApplied,
}: EmailScanPanelProps) => {
  const [settings, setSettings] = useState<EmailSettingsView | null>(null);
  const [host, setHost] = useState("imap.gmail.com");
  const [port, setPort] = useState("993");
  const [user, setUser] = useState("");
  const [password, setPassword] = useState("");
  const [mailbox, setMailbox] = useState("INBOX");
  const [daysBack, setDaysBack] = useState("30");
  const [maxMessages, setMaxMessages] = useState("30");
  const [proposals, setProposals] = useState<EmailScanProposal[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [isSaving, startSaving] = useTransition();
  const [isScanning, startScanning] = useTransition();
  const [isApplying, startApplying] = useTransition();

  const load = useCallback(async () => {
    const result = await getEmailSettings();
    if (result.success && result.data) {
      const data = result.data;
      setSettings(data);
      setHost(data.host);
      setPort(String(data.port));
      setUser(data.user);
      setMailbox(data.mailbox);
      setDaysBack(String(data.daysBack));
      setMaxMessages(String(data.maxMessages));
      setShowForm(!data.configured);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const onSave = () => {
    startSaving(async () => {
      const result = await saveEmailSettings({
        host,
        port: Number(port) || 993,
        secure: true,
        user,
        password: password || undefined,
        mailbox: mailbox || "INBOX",
        daysBack: Number(daysBack) || 30,
        maxMessages: Number(maxMessages) || 30,
      });
      if (result.success && result.data) {
        setSettings(result.data);
        setPassword("");
        setShowForm(false);
        toastSuccess("Mailbox settings saved.");
      } else if (!result.success) {
        toastError(result.message);
      }
    });
  };

  const onScan = () => {
    startScanning(async () => {
      const result = await scanEmailSignals(jobId);
      if (result.success && result.data) {
        setProposals(result.data);
        if (result.data.length === 0) {
          toastSuccess("No matching emails found in the recent mailbox.");
        }
      } else if (!result.success) {
        toastError(result.message);
      }
    });
  };

  const onApply = (proposal: EmailScanProposal) => {
    const stageTypeId =
      proposal.signal.stageTypeId ??
      stageTypes.find((stage) => stage.value === proposal.signal.signal)?.id;
    if (!stageTypeId) {
      toastError("No stage matches this proposal; pick one manually above.");
      return;
    }
    startApplying(async () => {
      const result = await applyEmailSignal({
        jobId: proposal.jobId,
        stageTypeId,
        notes: proposal.signal.summary,
        outcome: proposal.signal.outcome,
      });
      if (result.success) {
        toastSuccess("Stage added.");
        setProposals((current) =>
          current.filter((entry) => entry !== proposal),
        );
        onStageApplied();
      } else {
        toastError(result.message);
      }
    });
  };

  if (!settings) return null;

  return (
    <div className="grid gap-3 rounded-md border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">Mailbox scan (IMAP)</h4>
        {settings.configured && (
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowForm((value) => !value)}
            >
              Settings
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                startSaving(async () => {
                  await deleteEmailSettings();
                  await load();
                })
              }
            >
              Disconnect
            </Button>
          </div>
        )}
      </div>

      {!settings.configured || showForm ? (
        <div className="grid gap-3">
          <p className="text-sm text-muted-foreground">
            For Gmail: host <code>imap.gmail.com</code>, your address, and an{" "}
            <strong>app password</strong> (not your account password). The
            password is encrypted and never shown back.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="imap-host">Host</Label>
              <Input
                id="imap-host"
                value={host}
                onChange={(event) => setHost(event.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="imap-port">Port</Label>
              <Input
                id="imap-port"
                type="number"
                value={port}
                onChange={(event) => setPort(event.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="imap-user">Email address</Label>
              <Input
                id="imap-user"
                value={user}
                onChange={(event) => setUser(event.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="imap-password">App password</Label>
              <Input
                id="imap-password"
                type="password"
                placeholder={
                  settings.hasPassword
                    ? `Saved (…${settings.passwordLast4}) — leave empty to keep`
                    : "App password"
                }
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="imap-mailbox">Mailbox</Label>
              <Input
                id="imap-mailbox"
                value={mailbox}
                onChange={(event) => setMailbox(event.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="grid gap-2">
                <Label htmlFor="imap-days">Days back</Label>
                <Input
                  id="imap-days"
                  type="number"
                  value={daysBack}
                  onChange={(event) => setDaysBack(event.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="imap-max">Max messages</Label>
                <Input
                  id="imap-max"
                  type="number"
                  value={maxMessages}
                  onChange={(event) => setMaxMessages(event.target.value)}
                />
              </div>
            </div>
          </div>
          <div>
            <Button onClick={onSave} disabled={isSaving || !user.trim()}>
              {isSaving ? "Saving…" : "Save mailbox"}
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid gap-3">
          <p className="text-sm text-muted-foreground">
            Scanning <strong>{settings.user}</strong> ({settings.mailbox},
            last {settings.daysBack} days) for emails about this application.
          </p>
          <div>
            <Button onClick={onScan} disabled={isScanning}>
              {isScanning ? "Scanning…" : "Scan mailbox"}
            </Button>
          </div>
        </div>
      )}

      {proposals.length > 0 && (
        <ul className="grid gap-2">
          {proposals.map((proposal, index) => (
            <li
              key={`${proposal.jobId}-${proposal.subject}-${index}`}
              className="rounded-md border p-3 text-sm"
            >
              <p className="font-medium">{proposal.subject}</p>
              <p className="text-xs text-muted-foreground">{proposal.from}</p>
              <p className="mt-1">
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs">
                  {proposal.signal.signal}
                </span>{" "}
                {proposal.signal.summary}
              </p>
              <div className="mt-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onApply(proposal)}
                  disabled={isApplying}
                >
                  Approve and add stage
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default EmailScanPanel;
