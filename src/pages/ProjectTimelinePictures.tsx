import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { realtimeProjectTrackingAPI } from "@/integrations/firebase/realtimeAPI";
import type { ProjectTracking } from "@/integrations/firebase/projectTrackingAPI";

export default function ProjectTimelinePictures() {
  const { siteId, projectId } = useParams<{ siteId: string; projectId: string }>();
  const navigate = useNavigate();
  const [site, setSite] = useState<ProjectTracking | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!siteId) return;
    const unsubscribe = realtimeProjectTrackingAPI.subscribeById(siteId, (data) => {
      setSite(data);
      setIsLoading(false);
    });
    return () => unsubscribe();
  }, [siteId]);

  const pictures = site?.timelinePictures ?? [];

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <Button variant="outline" size="sm" onClick={() => navigate(`/project-sites/${siteId}/${projectId}`)}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Site
        </Button>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-base sm:text-lg">Status Pictures</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Loading pictures...</p>
          ) : pictures.length === 0 ? (
            <p className="text-sm text-muted-foreground">No pictures uploaded for this site.</p>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {pictures.map((picture, index) => (
                <a
                  key={`${picture.url}-${index}`}
                  href={picture.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="overflow-hidden rounded-md border hover:opacity-90"
                >
                  <img src={picture.url} alt={picture.name} className="h-64 w-full object-contain bg-muted" />
                  <p className="truncate p-2 text-xs text-muted-foreground">{picture.name}</p>
                </a>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
