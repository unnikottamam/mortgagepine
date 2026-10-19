import { ArrowRight, Inbox, Globe, Columns3, Workflow, TreePine } from "lucide-react";
import { APP_HOST } from "@/lib/config";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

const FEATURES = [
  { icon: Inbox, title: "Lead capture", body: "Forms, landing pages, and instant follow-up." },
  { icon: Globe, title: "Your own website", body: "A branded site per broker, custom domain ready." },
  { icon: Columns3, title: "Client pipeline", body: "Track every deal through the mortgage lifecycle." },
  { icon: Workflow, title: "Automations", body: "Email follow-up, tasks, and reminders." },
];

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center gap-10 px-4 py-20">
      <div className="flex flex-col gap-5">
        <span className="bg-primary/10 text-primary flex w-fit items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold">
          <TreePine className="h-3.5 w-3.5" /> MortgagePine
        </span>
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
          Everything a mortgage broker needs, in one place.
        </h1>
        <p className="text-muted-foreground max-w-2xl text-lg">
          Capture leads, run your own branded website, and manage every client from first
          inquiry to funded loan — with an AI-assisted document and qualification engine.
        </p>
        <div className="flex items-center gap-3">
          <Button size="lg" render={<a href={`http://${APP_HOST}`} />}>
            Open the app <ArrowRight className="h-4 w-4" />
          </Button>
          <span className="text-muted-foreground text-sm">Phase 1 · CRM core</span>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {FEATURES.map(({ icon: Icon, title, body }) => (
          <Card key={title}>
            <CardContent className="flex items-start gap-3">
              <div className="bg-primary/10 text-primary flex h-9 w-9 shrink-0 items-center justify-center rounded-lg">
                <Icon className="h-4 w-4" />
              </div>
              <div>
                <p className="font-semibold">{title}</p>
                <p className="text-muted-foreground text-sm">{body}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </main>
  );
}
