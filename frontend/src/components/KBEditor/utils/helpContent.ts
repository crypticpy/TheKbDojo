import { IconType } from "react-icons";
import {
  FaBold,
  FaItalic,
  FaHeading,
  FaListUl,
  FaListOl,
  FaQuoteLeft,
  FaLink,
  FaImage,
  FaTable,
  FaStickyNote,
  FaExclamationTriangle,
  FaInfoCircle,
  FaUndo,
  FaRedo,
  FaSearch,
  FaFileAlt,
  FaRobot,
  FaBrain,
  FaKeyboard,
  FaCog,
  FaMagic,
  FaLightbulb,
  FaClipboard,
  FaDownload,
  FaUpload,
  FaTrash,
  FaExpand,
  FaCompress,
  FaLanguage,
  FaCode,
  FaProjectDiagram,
} from "react-icons/fa";
import {
  MdSnippetFolder,
  MdCached,
  MdSummarize,
  MdAnalytics,
} from "react-icons/md";
import { RiSparklingLine, RiMoonClearFill, RiSunFill } from "react-icons/ri";
import { HiLightBulb } from "react-icons/hi";
import { IoMdAlert } from "react-icons/io";
import { SiMermaid } from "react-icons/si";
import { GoWorkflow } from "react-icons/go";

export interface HelpCategory {
  id: string;
  title: string;
  icon: IconType;
  description: string;
  features: HelpFeature[];
}

export interface HelpFeature {
  id: string;
  title: string;
  icon?: IconType;
  description: string;
  howTo?: string;
  shortcut?: string;
  tips?: string[];
  action?: string; // Action identifier for "Try it" functionality
}

export const helpCategories: HelpCategory[] = [
  {
    id: "getting-started",
    title: "Getting Started",
    icon: FaLightbulb,
    description: "Learn the basics of KB Dojo Editor",
    features: [
      {
        id: "overview",
        title: "What is KB Dojo?",
        icon: FaFileAlt,
        description:
          "A professional knowledge base editor with AI-powered assistance for creating, editing, and managing documentation.",
        tips: [
          "Start typing or paste content to begin",
          "Select text to see AI improvement options",
          "Use keyboard shortcuts for faster editing",
        ],
      },
      {
        id: "interface",
        title: "Interface Overview",
        icon: FaMagic,
        description:
          "The editor has three main areas: the toolbar at top for formatting, the main editor in center, and the AI panel for intelligent assistance.",
        howTo:
          "The toolbar provides formatting options, the editor is where you write, and the AI panel helps with research and improvements.",
      },
    ],
  },
  {
    id: "editor-tools",
    title: "Editor Tools",
    icon: FaBold,
    description: "Text formatting and editing features",
    features: [
      {
        id: "formatting",
        title: "Text Formatting",
        icon: FaBold,
        description:
          "Apply bold, italic, strikethrough, and highlight formatting to selected text.",
        howTo:
          "Select text and click toolbar buttons or use keyboard shortcuts.",
        shortcut: "Bold: Cmd/Ctrl+B, Italic: Cmd/Ctrl+I",
      },
      {
        id: "headings",
        title: "Headings",
        icon: FaHeading,
        description:
          "Create hierarchical document structure with different heading levels.",
        howTo: "Click the heading dropdown in toolbar and select H1-H6.",
        shortcut: "Cmd/Ctrl+Alt+1-6",
      },
      {
        id: "lists",
        title: "Lists",
        icon: FaListUl,
        description:
          "Create bullet points or numbered lists for organized content.",
        howTo: "Click the bullet or numbered list button in the toolbar.",
        shortcut: "Bullet: Cmd/Ctrl+Shift+8, Numbered: Cmd/Ctrl+Shift+7",
      },
      {
        id: "quotes",
        title: "Block Quotes",
        icon: FaQuoteLeft,
        description:
          "Highlight important quotes or references with styled block quotes.",
        howTo: "Select text and click the quote button in toolbar.",
        shortcut: "Cmd/Ctrl+Shift+B",
      },
      {
        id: "links",
        title: "Links",
        icon: FaLink,
        description:
          "Add hyperlinks to external resources or internal references.",
        howTo: "Select text and click link button, then enter URL.",
        shortcut: "Cmd/Ctrl+K",
      },
      {
        id: "images",
        title: "Images",
        icon: FaImage,
        description: "Insert images from URLs or upload from your computer.",
        howTo: "Click image button and provide URL or upload file.",
      },
      {
        id: "tables",
        title: "Tables",
        icon: FaTable,
        description:
          "Create and edit tables with customizable rows and columns.",
        howTo:
          "Click table button, then use the table menu to add/remove rows and columns.",
        tips: [
          "Right-click table cells for more options",
          "Tab key navigates between cells",
        ],
      },
      {
        id: "callouts",
        title: "Callout Boxes",
        icon: FaInfoCircle,
        description:
          "Add colored callout boxes for notes, warnings, and important information.",
        howTo:
          "Use toolbar buttons for Info (blue), Warning (yellow), or Note (green) callouts.",
        tips: [
          "Use for highlighting important information",
          "Each type has distinct styling",
        ],
      },
      {
        id: "undo-redo",
        title: "Undo/Redo",
        icon: FaUndo,
        description: "Reverse or replay your recent editing actions.",
        howTo: "Click undo/redo buttons or use keyboard shortcuts.",
        shortcut: "Undo: Cmd/Ctrl+Z, Redo: Cmd/Ctrl+Shift+Z",
      },
    ],
  },
  {
    id: "ai-features",
    title: "AI Features",
    icon: RiSparklingLine,
    description: "AI-powered assistance and automation",
    features: [
      {
        id: "ai-panel",
        title: "AI Assistant Panel",
        icon: RiSparklingLine,
        description:
          "The command center for AI features - enter prompts to research topics or get assistance.",
        howTo:
          "Type your request in the AI panel input field at the top of the editor.",
        tips: [
          "Be specific in your prompts",
          "Use for research, improvements, and analysis",
        ],
      },
      {
        id: "research",
        title: "Research Query",
        icon: FaSearch,
        description:
          "Search the web and generate comprehensive content on any topic.",
        howTo: "Enter a topic in AI panel and click 'Research Query' button.",
        action: "research",
        tips: [
          "Results include sources",
          "Can be inserted directly into document",
        ],
      },
      {
        id: "document-review",
        title: "Document Review",
        icon: FaFileAlt,
        description:
          "Get AI analysis of your entire document with improvement suggestions.",
        howTo:
          "Click 'Review Document' button in AI panel for comprehensive feedback.",
        action: "review",
      },
      {
        id: "context-toolbar",
        title: "Smart Selection Tools",
        icon: FaMagic,
        description:
          "When you select text, a context toolbar appears with AI-powered improvements.",
        howTo:
          "Select any text to see options like 'Make Concise', 'Expand', 'Clarify', and more.",
        tips: [
          "Works on any selected text",
          "Includes research and transformation options",
        ],
      },
      {
        id: "improvements",
        title: "Text Improvements",
        icon: FaBrain,
        description:
          "AI can make text more concise, expand ideas, fix grammar, or adjust tone.",
        howTo:
          "Select text and choose an improvement option from the context toolbar.",
        tips: [
          "Preview changes before applying",
          "Multiple improvement options available",
        ],
      },
      {
        id: "transformations",
        title: "Text Transformations",
        icon: FaCode,
        description:
          "Convert text to different formats: extract keywords, create workflows, generate diagrams.",
        howTo: "Select text and use transformation options in context toolbar.",
        tips: [
          "Extract Keywords for SEO",
          "Convert processes to Mermaid diagrams",
        ],
      },
      {
        id: "cache",
        title: "Clear Cache",
        icon: MdCached,
        description: "Clear stored AI responses to get fresh results.",
        howTo: "Click 'Clear Cache' button in AI panel.",
        action: "clear-cache",
      },
    ],
  },
  {
    id: "incident-mode",
    title: "Incident Management",
    icon: IoMdAlert,
    description: "Tools for incident analysis and troubleshooting",
    features: [
      {
        id: "incident-toggle",
        title: "Incident Mode",
        icon: IoMdAlert,
        description:
          "Switch to specialized mode for analyzing logs and troubleshooting issues.",
        howTo: "Toggle the 'Incident Mode' switch in the AI panel.",
        shortcut: "Cmd/Ctrl+Shift+I",
        action: "incident-mode",
      },
      {
        id: "log-analysis",
        title: "Log Analysis",
        icon: MdAnalytics,
        description:
          "Paste logs for AI-powered error detection and pattern analysis.",
        howTo: "In incident mode, paste logs and use analysis tools.",
        tips: ["Handles large log files", "Identifies errors automatically"],
      },
      {
        id: "troubleshoot",
        title: "Troubleshooting",
        icon: FaExclamationTriangle,
        description:
          "Get step-by-step troubleshooting guidance for identified issues.",
        howTo: "Click 'Troubleshoot' after pasting error logs.",
        shortcut: "Cmd/Ctrl+Shift+T",
      },
      {
        id: "root-cause",
        title: "Root Cause Analysis",
        icon: FaProjectDiagram,
        description: "Deep dive into issues to identify underlying causes.",
        howTo: "Select problematic text and click 'Root Cause Analysis'.",
        shortcut: "Cmd/Ctrl+Shift+C",
      },
      {
        id: "kb-generation",
        title: "Generate KB Article",
        icon: FaFileAlt,
        description:
          "Automatically create knowledge base articles from resolved incidents.",
        howTo:
          "After analysis, click 'Generate KB-IT' to create documentation.",
        shortcut: "Cmd/Ctrl+Shift+K",
      },
    ],
  },
  {
    id: "productivity",
    title: "Productivity Tools",
    icon: MdSnippetFolder,
    description: "Features to speed up your workflow",
    features: [
      {
        id: "snippets",
        title: "Snippets Manager",
        icon: MdSnippetFolder,
        description:
          "Save and reuse frequently used text blocks with tags for easy searching.",
        howTo:
          "Click 'Snippets' button to open manager. Save current selection or insert saved snippets.",
        shortcut: "Open: Cmd/Ctrl+Shift+S",
        action: "snippets",
        tips: [
          "Tag snippets for easy finding",
          "Import/export snippet collections",
        ],
      },
      {
        id: "research-jobs",
        title: "Research Jobs",
        icon: FaBrain,
        description:
          "Track background research tasks and view results when ready.",
        howTo:
          "Research queries run in background. Click notification badge to view results.",
        tips: [
          "Multiple researches can run simultaneously",
          "Results are saved for later",
        ],
      },
      {
        id: "shortcuts",
        title: "Keyboard Shortcuts",
        icon: FaKeyboard,
        description:
          "Speed up editing with keyboard shortcuts for common actions.",
        howTo: "Press '?' to view shortcut cheat sheet anytime.",
        shortcut: "View shortcuts: ?",
        action: "shortcuts",
      },
      {
        id: "settings",
        title: "Settings",
        icon: FaCog,
        description:
          "Customize editor behavior, themes, and default preferences.",
        howTo: "Click 'Settings' button in AI panel to configure options.",
        action: "settings",
        tips: ["Set diagram themes", "Configure default insert modes"],
      },
    ],
  },
  {
    id: "display-modes",
    title: "Display Modes",
    icon: RiMoonClearFill,
    description: "Visual customization options",
    features: [
      {
        id: "dark-mode",
        title: "Light/Dark Mode",
        icon: RiSunFill,
        description:
          "Toggle between light and dark themes for comfortable viewing.",
        howTo: "Click the Light/Dark button in the header.",
        tips: [
          "Automatically saves preference",
          "Reduces eye strain in low light",
        ],
      },
      {
        id: "ambient-mode",
        title: "Ambient Mode",
        icon: RiMoonClearFill,
        description:
          "Enhanced visual mode with glassmorphism effects and animations.",
        howTo:
          "Click 'Ambient Mode' button in the header for immersive experience.",
        tips: ["Adds visual depth", "Best for focused writing sessions"],
      },
    ],
  },
  {
    id: "tips",
    title: "Tips & Tricks",
    icon: HiLightBulb,
    description: "Pro tips for power users",
    features: [
      {
        id: "selection-ai",
        title: "Quick AI Actions",
        description:
          "Select any text to instantly access AI improvements without opening panels.",
        tips: [
          "Fastest way to improve text",
          "Context toolbar follows your selection",
        ],
      },
      {
        id: "multi-research",
        title: "Parallel Research",
        description:
          "Run multiple research queries simultaneously for comprehensive coverage.",
        tips: [
          "Research jobs run in background",
          "Check notification badge for results",
        ],
      },
      {
        id: "snippet-workflow",
        title: "Snippet Workflow",
        description:
          "Build a library of reusable content blocks for consistent documentation.",
        tips: ["Tag snippets by category", "Export/import between projects"],
      },
      {
        id: "diagram-generation",
        title: "Auto-Diagram Creation",
        description:
          "Select process descriptions and convert to Mermaid diagrams automatically.",
        tips: [
          "Works with step-by-step processes",
          "Supports flowcharts and sequences",
        ],
      },
      {
        id: "keyboard-first",
        title: "Keyboard-First Editing",
        description:
          "Master keyboard shortcuts to edit without touching the mouse.",
        tips: [
          "Press '?' for shortcut reference",
          "Most actions have shortcuts",
        ],
      },
    ],
  },
];

export const getFeatureById = (featureId: string): HelpFeature | undefined => {
  for (const category of helpCategories) {
    const feature = category.features.find((f) => f.id === featureId);
    if (feature) return feature;
  }
  return undefined;
};

export const searchFeatures = (query: string): HelpFeature[] => {
  const lowerQuery = query.toLowerCase();
  const results: HelpFeature[] = [];

  for (const category of helpCategories) {
    for (const feature of category.features) {
      if (
        feature.title.toLowerCase().includes(lowerQuery) ||
        feature.description.toLowerCase().includes(lowerQuery) ||
        feature.shortcut?.toLowerCase().includes(lowerQuery) ||
        feature.tips?.some((tip) => tip.toLowerCase().includes(lowerQuery))
      ) {
        results.push(feature);
      }
    }
  }

  return results;
};
