"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import { AppVersionInfo } from "@/models/version.model";
import { APP_CONSTANTS } from "@/lib/constants";
import packageJson from "../../package.json";

interface SupportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  version?: AppVersionInfo | null;
}

export function SupportDialog({
  open,
  onOpenChange,
  version,
}: SupportDialogProps) {
  const appVersion = packageJson.version;
  const repo = APP_CONSTANTS.GITHUB_REPO;
  const repoUrl = repo ? `https://github.com/${repo}` : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>About ApplyDeck</DialogTitle>
          <DialogDescription>
            Self-hosted job search workspace with an AI assistant.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <h3 className="text-sm font-semibold">Version</h3>
            <p className="text-sm text-muted-foreground">v{appVersion}</p>
            {version?.updateAvailable && (
              <p className="text-sm">
                <a
                  href={version.releaseUrl ?? undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary hover:underline"
                >
                  {version.latest} is available
                </a>
              </p>
            )}
          </div>
          {repoUrl && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">Repository</h3>
              <a
                href={repoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm text-primary hover:underline"
              >
                {repoUrl}
              </a>
            </div>
          )}
          <div className="space-y-2">
            <h3 className="text-sm font-semibold">License</h3>
            <p className="text-sm text-muted-foreground">
              Open source under the MIT License.
            </p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
