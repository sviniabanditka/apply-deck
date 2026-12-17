import type { JobBoard } from "@/models/automation.model";
import type { PortalProvider } from "./types";
import { freehireProvider } from "./freehire";
import { linkedInProvider } from "./linkedin";
import { douProvider } from "./dou";
import { djinniProvider } from "./djinni";
import { jobicoProvider } from "./jobico";
import { robotaUaProvider, workUaProvider } from "./ua-generic";
import { remoteOkProvider } from "./remoteok";
import { arbeitnowProvider } from "./arbeitnow";
import { himalayasProvider } from "./himalayas";
import { wwrProvider } from "./weworkremotely";
import { workingNomadsProvider } from "./workingnomads";
import { relocateProvider } from "./relocate";
import {
  baytProvider,
  euresProvider,
  flexjobsProvider,
  fractionalJobsProvider,
  goFractionalProvider,
  indeedProvider,
  jobgetherProvider,
  remoteRocketshipProvider,
  stepstoneProvider,
  wttjProvider,
} from "./generic";

// Server-only: these call the network. Client code reads PORTAL_BOARDS from
// automation.model.ts instead.
export const PORTAL_PROVIDERS: Partial<Record<JobBoard, PortalProvider>> = {
  linkedin: linkedInProvider,
  freehire: freehireProvider,
  dou: douProvider,
  djinni: djinniProvider,
  jobico: jobicoProvider,
  workua: workUaProvider,
  robotaua: robotaUaProvider,
  remoteok: remoteOkProvider,
  arbeitnow: arbeitnowProvider,
  himalayas: himalayasProvider,
  wwr: wwrProvider,
  workingnomads: workingNomadsProvider,
  relocate: relocateProvider,
  jobgether: jobgetherProvider,
  remoterocketship: remoteRocketshipProvider,
  wttj: wttjProvider,
  indeed: indeedProvider,
  flexjobs: flexjobsProvider,
  fractionaljobs: fractionalJobsProvider,
  gofractional: goFractionalProvider,
  eures: euresProvider,
  stepstone: stepstoneProvider,
  bayt: baytProvider,
};
