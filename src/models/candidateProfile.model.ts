// Types for the candidate's own profile, the job-search context that every
// AI workflow (fit evaluation, document drafting, interview prep) reads.

export interface CandidateLanguage {
  language: string;
  level: string;
}

export interface CandidatePreferences {
  salaryBaseline: string;
  targetRoles: string[];
  targetSectors: string[];
  dealBreakers: string[];
  languages: CandidateLanguage[];
}

export interface CandidateProfileData {
  id?: string;
  userId?: string;
  fullName?: string | null;
  headline?: string | null;
  email?: string | null;
  phone?: string | null;
  location?: string | null;
  profileMarkdown?: string;
  behavioralMarkdown?: string;
  writingStyleMarkdown?: string;
  preferences?: CandidatePreferences;
  createdAt?: Date;
  updatedAt?: Date;
}

export const defaultCandidatePreferences: CandidatePreferences = {
  salaryBaseline: "",
  targetRoles: [],
  targetSectors: [],
  dealBreakers: [],
  languages: [],
};

export const emptyCandidateProfile: CandidateProfileData = {
  fullName: "",
  headline: "",
  email: "",
  phone: "",
  location: "",
  profileMarkdown: "",
  behavioralMarkdown: "",
  writingStyleMarkdown: "",
  preferences: defaultCandidatePreferences,
};
