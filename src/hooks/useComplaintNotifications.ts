import { useEffect } from "react";
import { toast } from "sonner";
import { complaintsAPI } from "@/integrations/firebase/complaintsAPI";
import { siteDetailsAPI } from "@/integrations/firebase/siteDetailsAPI";
import { technicalProjectsAPI } from "@/integrations/firebase/technicalProjectsAPI";

export function useComplaintNotifications() {
  useEffect(() => {
    return complaintsAPI.subscribeCreatedAfter(new Date().toISOString(), async (complaint) => {
      const [site, project] = await Promise.all([
        siteDetailsAPI.getById(complaint.siteId),
        technicalProjectsAPI.getById(complaint.projectId),
      ]);

      toast.info(`New Support Ticket`, {
        description: `"${complaint.subject}"\n${project?.name || "Unknown Project"} • ${site?.millName || "Unknown Site"}\nCreated by: ${complaint.createdByName || "User"}`,
        duration: 6000,
      });
    });
  }, []);
}
