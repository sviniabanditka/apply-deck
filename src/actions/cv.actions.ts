"use server";
import { z } from "zod";
import prisma from "@/lib/db";
import { handleError } from "@/lib/utils";
import { requireUser } from "./shared";
import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/models/action.model";
import {
  TailoredCvDraftSchema,
  type TailoredCvDraft,
} from "@/models/tailoredCv.schema";
import { SectionType } from "@/models/profile.model";
import {
  buildTailoredCvTitle,
  experienceDescriptionToHtml,
  paragraphsToHtml,
  pickTailoredExperience,
  selectTailoredSkills,
} from "@/lib/tailoredCv";

const TAILOR_INCLUDE = {
  ContactInfo: true,
  ResumeSections: {
    include: {
      summary: true,
      workExperiences: true,
      educations: true,
      licenseOrCertifications: true,
      others: true,
      skills: { include: { Tag: true } },
    },
  },
} as const;

export interface SaveTailoredCvInput {
  jobId: string;
  masterResumeId: string;
  draft: z.input<typeof TailoredCvDraftSchema>;
}

// Persists a tailored CV as a new Resume owned by the user, copied from the
// master resume's contact/sections/roles and linked to the job through
// Job.resumeId. The master resume is never modified.
export const saveTailoredCvForJob = async (
  input: SaveTailoredCvInput,
): Promise<ActionResult<{ id: string; title: string }>> => {
  try {
    const user = await requireUser();
    const job = await prisma.job.findFirst({
      where: { id: input.jobId, userId: user.id },
      include: { JobTitle: true, Company: true },
    });
    if (!job) throw new Error("Job not found");

    const master = await prisma.resume.findFirst({
      where: { id: input.masterResumeId, profile: { userId: user.id } },
      include: TAILOR_INCLUDE,
    });
    if (!master) throw new Error("Master resume not found");

    const draft: TailoredCvDraft = TailoredCvDraftSchema.parse(input.draft);

    const existing = await prisma.resume.findMany({
      where: { profile: { userId: user.id } },
      select: { title: true },
    });
    const title = buildTailoredCvTitle(
      job.Company?.label,
      job.JobTitle?.label,
      existing.map((r) => r.title),
    );

    const masterSkills = master.ResumeSections.flatMap((section) =>
      section.skills.map((skill) => ({
        tagId: skill.tagId,
        category: skill.category,
        label: skill.Tag?.label ?? "",
      })),
    );
    const selectedSkills = selectTailoredSkills(masterSkills, draft.skills);

    const created = await prisma.$transaction(
      async (tx) => {
        const newResume = await tx.resume.create({
          data: { profileId: master.profileId, title },
          select: { id: true },
        });

        if (master.ContactInfo) {
          const c = master.ContactInfo;
          await tx.contactInfo.create({
            data: {
              resumeId: newResume.id,
              firstName: c.firstName,
              lastName: c.lastName,
              headline: draft.headline || c.headline,
              email: c.email,
              phone: c.phone,
              address: c.address,
              url1: c.url1,
              url1Label: c.url1Label,
              url2: c.url2,
              url2Label: c.url2Label,
            },
          });
        }

        let summaryWritten = false;
        let skillsWritten = false;
        let experienceIndex = 0;

        const writeSkills = async (
          sectionId: string,
          rows: { tagId: string; category: string | null }[],
        ) => {
          if (rows.length === 0) return;
          await tx.skill.createMany({
            data: rows.map((row, index) => ({
              resumeSectionId: sectionId,
              tagId: row.tagId,
              category: row.category,
              order: index,
            })),
          });
        };

        const writeSummary = async (
          sectionTitle: string,
          content: string,
        ) => {
          const summary = await tx.summary.create({ data: { content } });
          await tx.resumeSection.create({
            data: {
              resumeId: newResume.id,
              sectionTitle,
              sectionType: SectionType.SUMMARY,
              summaryId: summary.id,
            },
          });
        };

        for (const section of master.ResumeSections) {
          if (section.sectionType === SectionType.SUMMARY) {
            const content = !summaryWritten
              ? paragraphsToHtml(draft.summary)
              : (section.summary?.content ?? paragraphsToHtml(draft.summary));
            await writeSummary(section.sectionTitle, content);
            summaryWritten = true;
            continue;
          }

          const createdSection = await tx.resumeSection.create({
            data: {
              resumeId: newResume.id,
              sectionTitle: section.sectionTitle,
              sectionType: section.sectionType,
            },
            select: { id: true },
          });

          if (section.sectionType === SectionType.SKILLS) {
            const rows = !skillsWritten
              ? selectedSkills.map((s) => ({
                  tagId: s.tagId,
                  category: s.category,
                }))
              : section.skills.map((s) => ({
                  tagId: s.tagId,
                  category: s.category,
                }));
            await writeSkills(createdSection.id, rows);
            skillsWritten = true;
            continue;
          }

          for (const work of section.workExperiences) {
            const tailored = pickTailoredExperience(
              work.description,
              draft.experience[experienceIndex],
            );
            experienceIndex++;
            await tx.workExperience.create({
              data: {
                resumeSectionId: createdSection.id,
                companyId: work.companyId,
                jobTitleId: work.jobTitleId,
                locationId: work.locationId,
                startDate: work.startDate,
                endDate: work.endDate,
                description: tailored.tailored
                  ? experienceDescriptionToHtml(
                      tailored.intro,
                      tailored.bullets,
                    )
                  : work.description,
              },
            });
          }

          for (const education of section.educations) {
            await tx.education.create({
              data: {
                resumeSectionId: createdSection.id,
                institution: education.institution,
                degree: education.degree,
                fieldOfStudy: education.fieldOfStudy,
                locationId: education.locationId,
                startDate: education.startDate,
                endDate: education.endDate,
                description: education.description,
              },
            });
          }

          for (const license of section.licenseOrCertifications) {
            await tx.licenseOrCertification.create({
              data: {
                resumeSectionId: createdSection.id,
                title: license.title,
                organization: license.organization,
                issueDate: license.issueDate,
                expirationDate: license.expirationDate,
                credentialUrl: license.credentialUrl,
              },
            });
          }

          for (const other of section.others) {
            await tx.otherSection.create({
              data: {
                resumeSectionId: createdSection.id,
                title: other.title,
                content: other.content,
              },
            });
          }
        }

        if (!summaryWritten) {
          await writeSummary("Summary", paragraphsToHtml(draft.summary));
        }
        if (!skillsWritten && selectedSkills.length > 0) {
          const createdSection = await tx.resumeSection.create({
            data: {
              resumeId: newResume.id,
              sectionTitle: "Skills",
              sectionType: SectionType.SKILLS,
            },
            select: { id: true },
          });
          await writeSkills(
            createdSection.id,
            selectedSkills.map((s) => ({
              tagId: s.tagId,
              category: s.category,
            })),
          );
        }

        await tx.job.update({
          where: { id: job.id, userId: user.id },
          data: { resumeId: newResume.id },
        });

        return newResume;
      },
      { timeout: 15000 },
    );

    revalidatePath("/dashboard/profile");
    revalidatePath(`/dashboard/myjobs/${job.id}`);
    return { success: true, data: { id: created.id, title } };
  } catch (error) {
    return handleError(error, "Failed to save the tailored CV.");
  }
};
