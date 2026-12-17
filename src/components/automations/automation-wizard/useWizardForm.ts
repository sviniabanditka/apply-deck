"use client";

import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  CreateAutomationSchema,
  type CreateAutomationInput,
} from "@/models/automation.schema";
import {
  createAutomation,
  updateAutomation,
} from "@/actions/automation.actions";
import { toastSuccess, toastError } from "@/lib/toast";
import type {
  AutomationWithResume,
  JobBoard,
  PortalSourceConfig,
} from "@/models/automation.model";
import { isPortalBoard } from "@/models/automation.model";
import type { AtsConfigValue } from "../AtsSearchStep";
import {
  EMPTY_ATS,
  EMPTY_PORTAL,
  STEPS,
  deriveSharedOptions,
  hasSourceChannel,
  parseEditSourceConfig,
  type AtsKey,
  type PortalKey,
  type SourceKey,
} from "./wizardConfig";

interface UseWizardFormArgs {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  automations: AutomationWithResume[];
  onSuccess: () => void;
  editAutomation?: AutomationWithResume | null;
}

export function useWizardForm({
  open,
  onOpenChange,
  automations,
  onSuccess,
  editAutomation,
}: UseWizardFormArgs) {
  const [step, setStep] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Which channel the Search step is currently editing. Independent of the
  // automation's primary board: several channels can be configured and one
  // run searches them all.
  const [editingBoard, setEditingBoard] = useState<SourceKey>(
    (editAutomation?.jobBoard as SourceKey) ?? "greenhouse",
  );

  const form = useForm<CreateAutomationInput>({
    resolver: zodResolver(CreateAutomationSchema),
    mode: "onChange",
    defaultValues: {
      name: editAutomation?.name ?? "",
      jobBoard: (editAutomation?.jobBoard as JobBoard) ?? "greenhouse",
      keywords: editAutomation?.keywords ?? "",
      location: editAutomation?.location ?? "",
      sourceConfig: parseEditSourceConfig(editAutomation?.sourceConfig),
      resumeId: editAutomation?.resumeId ?? "",
      matchThreshold: editAutomation?.matchThreshold ?? 80,
      scheduleHour: editAutomation?.scheduleHour ?? 8,
    },
  });

  useEffect(() => {
    if (open) {
      form.reset({
        name: editAutomation?.name ?? "",
        jobBoard: (editAutomation?.jobBoard as JobBoard) ?? "greenhouse",
        keywords: editAutomation?.keywords ?? "",
        location: editAutomation?.location ?? "",
        sourceConfig: parseEditSourceConfig(editAutomation?.sourceConfig),
        resumeId: editAutomation?.resumeId ?? "",
        matchThreshold: editAutomation?.matchThreshold ?? 80,
        scheduleHour: editAutomation?.scheduleHour ?? 8,
      });
      setStep(0);
      setEditingBoard(
        (editAutomation?.jobBoard as SourceKey) ?? "greenhouse",
      );
    }
  }, [open, editAutomation, form]);

  const formValues = form.watch();

  const onSubmit = async (data: CreateAutomationInput) => {
    setIsSubmitting(true);
    try {
      const result = editAutomation
        ? await updateAutomation(editAutomation.id, data)
        : await createAutomation(data);

      if (result.success) {
        toastSuccess(
          editAutomation
            ? "Your automation has been updated successfully."
            : "Your automation has been created and will run at the scheduled time.",
          editAutomation ? "Automation updated" : "Automation created",
        );
        form.reset();
        setStep(0);
        onOpenChange(false);
        onSuccess();
      } else {
        toastError(result.message || "Something went wrong");
      }
    } catch (error) {
      toastError("Failed to save automation");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Picking a primary board in Basics switches the editor to that channel.
  useEffect(() => {
    setEditingBoard(formValues.jobBoard as SourceKey);
  }, [formValues.jobBoard]);

  const sourceKey: SourceKey = editingBoard;
  const isPortal = isPortalBoard(editingBoard);
  const atsConfig: AtsConfigValue = isPortal
    ? EMPTY_ATS
    : ((formValues.sourceConfig?.[sourceKey as AtsKey] ??
        EMPTY_ATS) as AtsConfigValue);
  const portalConfig: PortalSourceConfig = isPortal
    ? ((formValues.sourceConfig?.[sourceKey as PortalKey] ??
        EMPTY_PORTAL) as PortalSourceConfig)
    : EMPTY_PORTAL;

  const canGoNext = () => {
    switch (step) {
      case 0:
        return (
          (formValues.name?.trim().length ?? 0) > 0 &&
          (Object.keys(formValues.sourceConfig ?? {}) as SourceKey[]).some(
            (board) => hasSourceChannel(formValues.sourceConfig, board),
          )
        );
      case 1: {
        const selected = (Object.keys(formValues.sourceConfig ?? {}) as SourceKey[]).filter(
          (board) => hasSourceChannel(formValues.sourceConfig, board),
        );
        if (selected.length === 0) return false;
        const atsBoards = selected.filter((board) => !isPortalBoard(board));
        const portalSelected = selected.some((board) => isPortalBoard(board));
        const companiesOk = atsBoards.every(
          (board) =>
            (((formValues.sourceConfig as any)?.[board]?.companies?.length ?? 0) > 0),
        );
        const phrasesOk =
          !portalSelected ||
          deriveSharedOptions(formValues.sourceConfig).phrases.length > 0;
        return companiesOk && phrasesOk;
      }
      case 2:
        return (formValues.resumeId?.length ?? 0) > 0;
      case 3:
      case 4:
        return true;
      default:
        return false;
    }
  };

  // Hours already claimed by the user's other automations. Only one automation
  // may run per hourly slot, so the schedule step rejects a taken hour.
  const takenHours = new Set(
    automations
      .filter((a) => a.id !== editAutomation?.id)
      .map((a) => a.scheduleHour),
  );

  const nextStep = () => {
    if (step === 4 && takenHours.has(formValues.scheduleHour)) {
      form.setError("scheduleHour", {
        message: `Another automation already runs at ${(
          formValues.scheduleHour ?? 8
        )
          .toString()
          .padStart(2, "0")}:00. Please choose a different time.`,
      });
      return;
    }
    if (step < STEPS.length - 1) {
      setStep(step + 1);
    }
  };

  const prevStep = () => {
    if (step > 0) {
      setStep(step - 1);
    }
  };

  const handleClose = () => {
    form.reset();
    setStep(0);
    onOpenChange(false);
  };

  return {
    form,
    formValues,
    step,
    isSubmitting,
    sourceKey,
    editingBoard,
    setEditingBoard,
    isPortal,
    atsConfig,
    portalConfig,
    takenHours,
    canGoNext,
    nextStep,
    prevStep,
    handleClose,
    onSubmit,
  };
}
