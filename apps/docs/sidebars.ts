import type { SidebarsConfig } from "@docusaurus/plugin-content-docs";

const sidebars: SidebarsConfig = {
  docs: [
    "intro",
    "architecture",
    "tech-stack",
    "data-model",
    {
      type: "category",
      label: "Codebase",
      items: ["backend", "frontend"],
    },
    {
      type: "category",
      label: "Features",
      items: [
        "features/leads-crm",
        "features/calendar",
        "features/automations",
        "features/affordability",
        "features/documents",
        "features/reporting-audit",
        "features/webhooks",
      ],
    },
    "api-reference",
    "local-dev",
    "deployment",
    "compliance",
    "roadmap",
  ],
};

export default sidebars;
