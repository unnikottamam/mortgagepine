import type { Config } from "@docusaurus/types";
import type * as Preset from "@docusaurus/preset-classic";
import { themes as prismThemes } from "prism-react-renderer";

const config: Config = {
  title: "MortgagePine Docs",
  tagline: "All-in-one platform for independent mortgage agents & brokerages",
  favicon: "img/favicon.svg",

  url: "https://docs.mortgagepine.com",
  baseUrl: "/",

  organizationName: "mortgagepine",
  projectName: "mgeneral",

  // Internal docs: surface broken links loudly rather than shipping them.
  onBrokenLinks: "throw",
  markdown: { hooks: { onBrokenMarkdownLinks: "warn" } },

  i18n: { defaultLocale: "en", locales: ["en"] },

  presets: [
    [
      "classic",
      {
        docs: {
          routeBasePath: "/", // docs-only site (no landing page split)
          sidebarPath: "./sidebars.ts",
        },
        blog: false,
        theme: {
          customCss: "./src/css/custom.css",
        },
      } satisfies Preset.Options,
    ],
  ],

  themeConfig: {
    colorMode: { respectPrefersColorScheme: true },
    navbar: {
      title: "MortgagePine",
      items: [
        { type: "docSidebar", sidebarId: "docs", position: "left", label: "Docs" },
        { to: "/roadmap", label: "Roadmap", position: "left" },
        { to: "/api-reference", label: "API", position: "left" },
      ],
    },
    footer: {
      style: "dark",
      copyright:
        "MortgagePine — internal engineering & product documentation. Built with Docusaurus.",
    },
    prism: {
      theme: prismThemes.github,
      darkTheme: prismThemes.dracula,
      additionalLanguages: ["bash", "python", "json", "sql"],
    },
  } satisfies Preset.ThemeConfig,
};

export default config;
