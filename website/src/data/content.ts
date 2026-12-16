export const LINKS = {
  repo: 'https://github.com/PriVeer007/PocketPal',
  releasePage: 'https://github.com/PriVeer007/PocketPal/releases/tag/1.6.23',
  apkDownload:
    'https://github.com/PriVeer007/PocketPal/releases/download/1.6.23/PocketPal__.apk',
  feedbackForm:
    'https://docs.google.com/forms/d/e/1FAIpQLScaCpfu5523qb_Ck7kdXsqP-pq45AMBB8uyY7_C578hS3HqrQ/viewform?usp=dialog',
  version: 'v1.6.23',
  apkName: 'PocketPal__.apk',
  apkSize: '157.8 MB',
} as const;

export interface NavItem {
  label: string;
  href: string;
}

export const NAV_ITEMS: NavItem[] = [
  { label: "What's New", href: '#whats-new' },
  { label: 'Pacing Lab', href: '#pacing-lab' },
  { label: '3D Showcase', href: '#showcase' },
  { label: 'Install', href: '#install' },
  { label: 'FAQ', href: '#faq' },
];

export interface HighlightItem {
  number: string;
  title: string;
  description: string;
}

export const HIGHLIGHTS: HighlightItem[] = [
  {
    number: '01',
    title: 'UI Refactor & Smooth Animations',
    description:
      'Refactored layouts, spacing, alignment, and visual hierarchy across screens with smoother transitions and dynamic UI interactions.',
  },
  {
    number: '02',
    title: 'Monthly Cycle Rollover',
    description:
      'Carry a Monthly Cycle closing balance forward as rollover, with eligible income received during a cycle included in available funds.',
  },
  {
    number: '03',
    title: 'Offline Alerts & 43-Step Tutorial',
    description:
      'Local Android budget notifications, 20%/10%/0% popup guardrails, and an interactive 43-step walkthrough using isolated demo data.',
  },
  {
    number: '04',
    title: '100% Offline SQLite',
    description:
      'No bank logins, no cloud accounts, and no telemetry. Export CSV spreadsheets or full JSON backups anytime.',
  },
];

export interface InstallStep {
  step: string;
  title: string;
  detail: string;
}

export const INSTALL_STEPS: InstallStep[] = [
  {
    step: '01',
    title: 'Download PocketPal__.apk',
    detail: 'Grab the verified v1.6.23 Android build (157.8 MB) directly from GitHub Releases.',
  },
  {
    step: '02',
    title: 'Allow APK Install',
    detail: 'If prompted by Android, enable "Install unknown apps" for your browser.',
  },
  {
    step: '03',
    title: 'Let Play Protect Scan',
    detail: 'Allow your device to run its standard security scan—the full source is open on GitHub.',
  },
  {
    step: '04',
    title: 'Follow Tutorial or Start Offline',
    detail: 'Pick your currency, try the 43-step interactive tutorial with demo data, or start tracking offline.',
  },
];

export interface TechItem {
  label: string;
  value: string;
}

export const TECH_STACK: TechItem[] = [
  { label: 'Mobile Framework', value: 'Expo SDK 58 & React Native' },
  { label: 'Navigation & Types', value: 'Expo Router & TypeScript' },
  { label: 'Local Persistence', value: 'Expo SQLite (Integer Minor Units)' },
  { label: 'Alerts & Reminders', value: 'Offline Expo Notifications & Budget Modals' },
  { label: 'Data Portability', value: 'CSV Export & JSON Backup / Restore' },
  { label: 'Privacy Model', value: 'Zero Cloud Telemetry · Zero Bank Links' },
];

export interface ChangelogEntry {
  version: string;
  date: string;
  title: string;
  notes: string[];
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: 'v1.6.23',
    date: 'Dec 12, 2026',
    title: 'UI Refactor, Animation Update & Monthly Rollover',
    notes: [
      'UI Refactor: Cleaner, more consistent appearance with improved layouts, spacing, alignment, and visual hierarchy across application screens.',
      'Animations & Transitions: Updated interface components with basic animations and smoother screen transitions for a more polished, dynamic feel.',
      'Monthly Rollover: Carry a Monthly Cycle closing balance forward as rollover; eligible income received during a cycle is included in available funds.',
      'Note: Primarily focuses on UI improvements, smoother usability, and monthly rollover without major workflow disruptions.',
    ],
  },
  {
    version: 'V1.6.12',
    date: 'Dec 1, 2026',
    title: 'Notifications, Budget Popups & 43-Step Interactive Tutorial',
    notes: [
      'Notifications: Local Android notifications for budget thresholds and daily check-in reminders across Monthly Cycle and No Fixed Cycle modes—offline with duplicate prevention.',
      'Popup Alerts: In-app alerts at 20%, 10%, and 0% budget remaining, supporting review/dismiss, re-triggering after recovery, and live updates across expense, income, and savings changes.',
      'Interactive Tutorial: 43-step guided walkthrough with interactive spotlights, real UI demonstrations, and isolated demo data that protects your actual records.',
    ],
  },
  {
    version: 'v1.4.17',
    date: 'Nov 28, 2026',
    title: 'Major fixes & flexible cycle modes',
    notes: [
      'Improved Monthly Cycle and No Fixed Cycle switching with reversible transitions and preserved history.',
      'Descriptions are now optional; blank entries default to "Unspecified Expense" / "Unspecified Income".',
      'Major fixes to income-source handling, persistence, and cycle budget top-ups across all source types.',
      'Improved balance consistency across Dashboard, Activity, and Insights.',
    ],
  },
  {
    version: 'v1.3.16',
    date: 'Initial Release',
    title: 'Offline Edition',
    notes: [
      'Allowance cycles (1st–28th), Adaptive vs. Fixed daily pacing, and optional spending reflections.',
      'Searchable Activity ledger, Insights donut & calendar heat map, Savings Goals, and Dark Mode.',
      'On-device SQLite storage with CSV export and JSON backup/restore.',
    ],
  },
];

export interface ReleaseFeatureSpotlight {
  number: string;
  tag: string;
  title: string;
  points: string[];
}

export const LATEST_RELEASE_FEATURES: ReleaseFeatureSpotlight[] = [
  {
    number: '01',
    tag: 'UI Refactor',
    title: 'Cleaner Layouts & Visual Hierarchy',
    points: [
      'Refactored UI for a cleaner, more consistent appearance',
      'Improved spacing, alignment & visual hierarchy',
      'Visual consistency across all application screens',
    ],
  },
  {
    number: '02',
    tag: 'Animations',
    title: 'Smoother Transitions & Interactions',
    points: [
      'Added animations & transitions for dynamic interactions',
      'Updated interface components for a smoother UX',
      'More polished, modern presentation & usability',
    ],
  },
  {
    number: '03',
    tag: 'Monthly Rollover',
    title: 'Carry Closing Balances Forward',
    points: [
      'Monthly Cycle closing balance carries forward as rollover',
      'Eligible cycle income included in available funds',
      'Reversible cycle switching with preserved history',
    ],
  },
];

export interface ReviewItem {
  id: string;
  author: string;
  context: string;
  quote: string;
}

export const GENUINE_REVIEWS: ReviewItem[] = [
  {
    id: 'walter',
    author: 'Walter Vatsav',
    context: 'Android tester · Shared live Today screen',
    quote: 'Broooo — this is good. Imma use it from now on.',
  },
  {
    id: 'peer-1',
    author: 'Student Tester',
    context: 'Peer review',
    quote:
      'A good and meaningful student project that addresses a real-life problem. Practical, and helps build better money habits.',
  },
  {
    id: 'peer-2',
    author: 'Student Tester',
    context: 'Usability feedback',
    quote:
      'Very easy to use for students. You can clearly see how much you have spent and it helps me protect my savings.',
  },
];

export interface FaqItem {
  question: string;
  answer: string;
}

export const FAQS: FaqItem[] = [
  {
    question: 'What changed in v1.6.23 (PocketPal__.apk)?',
    answer:
      'v1.6.23 delivers a full UI refactor for cleaner layouts, spacing, and visual hierarchy, adds smoother animations and screen transitions, and introduces Monthly Cycle rollover so closing balances carry forward.',
  },
  {
    question: 'Does the 43-step tutorial overwrite my real transactions?',
    answer:
      'No. Tutorial mode runs on isolated demo data so your actual balances, expenses, and savings goals stay completely protected—you can even restart it anytime from settings.',
  },
  {
    question: 'Does PocketPal require a bank login or account?',
    answer:
      'No. PocketPal works completely offline using local SQLite storage on your Android device—no sign-up, no bank credentials, and no cloud sync.',
  },
  {
    question: 'Why does Android show a scan prompt when installing the APK?',
    answer:
      'Because PocketPal is distributed directly via GitHub Releases rather than Google Play, Android shows its standard APK install and Play Protect scan prompt. The full source code is public on GitHub.',
  },
  {
    question: 'Can I export or back up my records?',
    answer:
      'Yes. You can export your expenses as a CSV spreadsheet or create and restore a full JSON database backup directly from the You tab.',
  },
];
