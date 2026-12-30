export const LINKS = {
  repo: 'https://github.com/PriVeer007/PocketPal',
  releasePage: 'https://github.com/PriVeer007/PocketPal/releases/tag/v1.8.37',
  apkDownload:
    'https://github.com/PriVeer007/PocketPal/releases/download/v1.8.37/PocketPal.1.apk',
  feedbackForm:
    'https://docs.google.com/forms/d/e/1FAIpQLScaCpfu5523qb_Ck7kdXsqP-pq45AMBB8uyY7_C578hS3HqrQ/viewform?usp=dialog',
  version: 'v1.8.37',
  apkName: 'PocketPal.1.apk',
  apkSize: '151.4 MB',
} as const;

export interface NavItem {
  label: string;
  href: string;
}

export const NAV_ITEMS: NavItem[] = [
  { label: 'Try On Web', href: '#whats-new' },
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
    title: 'Glassmorphic UI & AMOLED Dark',
    description:
      'A complete Glassmorphic UI with frosted surfaces across Light and true-black AMOLED Dark themes.',
  },
  {
    number: '02',
    title: 'Animations, Sound & Haptics',
    description:
      'Enhanced animations, smoother transitions, subtle UI sound effects, and tactile haptic feedback.',
  },
  {
    number: '03',
    title: 'Reworked Insights & Spending Style',
    description:
      'Improved spending analytics paired with flexible Spending Style classification and Monthly Cycle rollover.',
  },
  {
    number: '04',
    title: 'Redesigned Settings, Tutorial & About',
    description:
      'Responsive card layouts with clearer visual hierarchy, tighter tutorial integration, and a refreshed About section.',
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
    title: 'Download PocketPal.apk',
    detail: 'Grab the verified v1.7.32 Android build (151.2 MB) directly from GitHub Releases.',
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
    title: 'Explore Freely or Pick a Tutorial',
    detail: 'No forced startup tutorial—launch either the 6-step Quick Guide or 65-step Walkthrough anytime from Settings.',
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
    version: 'v1.7.32',
    date: 'Dec 26, 2026',
    title: 'Tutorial System — Quick (6 Steps) & Complete (65 Steps)',
    notes: [
      'Introduced a tutorial selection screen with two options: Quick and Brief (6 steps) and In-depth and Complete Walkthrough (65 steps).',
      'Restored the original 6-step quick tutorial while retaining the complete 65-step interactive walkthrough.',
      'Both tutorials can be launched independently through the Tutorial option in Settings.',
      'Removed automatic tutorial launching during first-time app startup, allowing users to explore PocketPal freely.',
      'Preserved sandboxed tutorial demonstrations to prevent changes to actual financial records and user settings.',
      'Updated tutorial selection UI to follow PocketPal’s existing design language and theme system.',
    ],
  },
  {
    version: 'v1.7.2',
    date: 'Dec 16, 2026',
    title: 'Glassmorphic UI, AMOLED Dark & Reworked Insights',
    notes: [
      'Implemented a complete Glassmorphic UI with Light and AMOLED Dark themes.',
      'Enhanced animations, transitions, sound effects and haptic feedback.',
      'Reworked Insights with improved spending analytics and flexible Spending Style classification.',
      'Redesigned Settings with responsive card layouts and improved visual hierarchy.',
      'Improved tutorial integration (streamlined 6-step Quick Tour) and About section.',
    ],
  },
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
    tag: 'Glassmorphism',
    title: 'Light & AMOLED Dark Themes',
    points: [
      'Complete Glassmorphic UI across all screens',
      'True-black AMOLED Dark & crisp Light themes',
      'Redesigned Settings with responsive card layouts',
    ],
  },
  {
    number: '02',
    tag: 'Tactile UX',
    title: 'Animations, Sound & Haptics',
    points: [
      'Enhanced screen transitions & micro-animations',
      'Subtle UI sound effects & haptic feedback',
      'Improved tutorial integration & About section',
    ],
  },
  {
    number: '03',
    tag: 'Insights v2',
    title: 'Analytics & Spending Style',
    points: [
      'Reworked Insights with richer spending analytics',
      'Flexible Spending Style classification',
      'Monthly Cycle rollover & 20%/10%/0% guardrails',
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

export interface FeedbackEntry {
  id: string;
  rating: number | null;
  overall: string;
  quote: string;
  feature: string;
  suggestion?: string;
  date: string;
  recommend: boolean;
}

export const FEEDBACK_ROW_1: FeedbackEntry[] = [
  {
    id: 'fb-1',
    rating: 5,
    overall: 'Good',
    quote: 'Tracking feature — well good enough.',
    feature: 'Expense Tracking',
    date: 'Nov 25, 2026',
    recommend: true,
  },
  {
    id: 'fb-2',
    rating: 5,
    overall: 'Good',
    quote: 'The different budget section.',
    feature: 'Daily Spending Overview',
    date: 'Nov 26, 2026',
    recommend: true,
  },
  {
    id: 'fb-3',
    rating: 5,
    overall: 'Good',
    quote: 'Very good for building expense tracking habit.',
    feature: 'Expense Tracking',
    suggestion: 'Make logging simpler by making notes optional.',
    date: 'Nov 27, 2026',
    recommend: true,
  },
  {
    id: 'fb-4',
    rating: 5,
    overall: 'Good',
    quote: 'Interesting problem and great solution, it is very useful for me.',
    feature: 'Savings Goals',
    suggestion: 'Flexibility about expenditure categories.',
    date: 'Nov 27, 2026',
    recommend: true,
  },
  {
    id: 'fb-5',
    rating: 4,
    overall: 'Good',
    quote: 'Easy UI.',
    feature: 'Daily Spending Overview',
    suggestion: 'Allowance without cycle requirement.',
    date: 'Nov 28, 2026',
    recommend: true,
  },
  {
    id: 'fb-6',
    rating: 4,
    overall: 'Good',
    quote: "It's simple, and really helpful for tracking daily expenses.",
    feature: 'Daily Spending Overview',
    date: 'Nov 28, 2026',
    recommend: true,
  },
  {
    id: 'fb-7',
    rating: 4,
    overall: 'Needs Improvement',
    quote: 'Hostel can manage daily expenses.',
    feature: 'Expense Tracking',
    suggestion: 'Add budget alert to warn students.',
    date: 'Nov 28, 2026',
    recommend: true,
  },
  {
    id: 'fb-8',
    rating: 5,
    overall: 'Good',
    quote: 'It makes savings easy.',
    feature: 'Daily Spending Overview',
    date: 'Nov 28, 2026',
    recommend: true,
  },
  {
    id: 'fb-9',
    rating: 5,
    overall: 'Good',
    quote: 'The design was LITTTT.',
    feature: 'Savings Goals',
    suggestion: 'Probably a tutorial when opening for the first time.',
    date: 'Nov 28, 2026',
    recommend: true,
  },
  {
    id: 'fb-10',
    rating: 4,
    overall: 'Good',
    quote: 'Easy to use.',
    feature: 'Daily Spending Overview',
    date: 'Nov 28, 2026',
    recommend: true,
  },
  {
    id: 'fb-11',
    rating: 5,
    overall: 'Good',
    quote: 'Good.',
    feature: 'Expense Tracking',
    date: 'Dec 03, 2026',
    recommend: true,
  },
  {
    id: 'fb-12',
    rating: 5,
    overall: 'Good',
    quote: 'Their way of systematic money management.',
    feature: 'Spending Insights',
    date: 'Dec 23, 2026',
    recommend: true,
  },
  {
    id: 'fb-13',
    rating: 4,
    overall: 'Good',
    quote: '3d effect.',
    feature: 'Savings Goals',
    date: 'Dec 23, 2026',
    recommend: true,
  },
  {
    id: 'fb-14',
    rating: 5,
    overall: 'Good',
    quote: 'It is very unique than everything.',
    feature: 'Expense Tracking',
    date: 'Dec 23, 2026',
    recommend: true,
  },
];

export const FEEDBACK_ROW_2: FeedbackEntry[] = [
  {
    id: 'fb-15',
    rating: null,
    overall: 'Good',
    quote: "It's overview and structure.",
    feature: 'Expense Tracking',
    date: 'Dec 24, 2026',
    recommend: true,
  },
  {
    id: 'fb-16',
    rating: 5,
    overall: 'Good',
    quote: 'All.',
    feature: 'Spending Insights',
    date: 'Dec 24, 2026',
    recommend: true,
  },
  {
    id: 'fb-17',
    rating: 5,
    overall: 'Average',
    quote: 'Everything.',
    feature: 'Savings Goals',
    suggestion: 'Add AI.',
    date: 'Dec 24, 2026',
    recommend: true,
  },
  {
    id: 'fb-18',
    rating: 5,
    overall: 'Average',
    quote: 'UI.',
    feature: 'Daily Spending Overview',
    suggestion: 'Add cloud feature.',
    date: 'Dec 24, 2026',
    recommend: true,
  },
  {
    id: 'fb-19',
    rating: 5,
    overall: 'Good',
    quote: 'Reminders.',
    feature: 'Savings Goals',
    date: 'Dec 24, 2026',
    recommend: true,
  },
  {
    id: 'fb-20',
    rating: 4,
    overall: 'Good',
    quote: 'Goals section.',
    feature: 'Spending Insights',
    suggestion: 'Make it available in Play Store.',
    date: 'Dec 24, 2026',
    recommend: true,
  },
  {
    id: 'fb-21',
    rating: 3,
    overall: 'Average',
    quote: 'Design.',
    feature: 'Other',
    date: 'Dec 24, 2026',
    recommend: true,
  },
  {
    id: 'fb-22',
    rating: 4,
    overall: 'Average',
    quote: 'Daily tracking.',
    feature: 'Daily Spending Overview',
    suggestion: 'UI improvements.',
    date: 'Dec 24, 2026',
    recommend: false,
  },
  {
    id: 'fb-23',
    rating: 3,
    overall: 'Average',
    quote: 'Monitors our daily spends so we know where our money goes.',
    feature: 'Expense Tracking',
    suggestion: 'Make typing spend description optional.',
    date: 'Nov 26, 2026',
    recommend: false,
  },
  {
    id: 'fb-24',
    rating: 3,
    overall: 'Needs Improvement',
    quote: 'UI & Expense Tracking.',
    feature: 'Spending Insights',
    suggestion: 'Remove, edit or modify incomes.',
    date: 'Nov 28, 2026',
    recommend: false,
  },
  {
    id: 'fb-25',
    rating: 3,
    overall: 'Needs Improvement',
    quote: 'The simple design of the app.',
    feature: 'Daily Spending Overview',
    suggestion: 'Add monthly savings tracker.',
    date: 'Nov 28, 2026',
    recommend: false,
  },
  {
    id: 'fb-26',
    rating: 3,
    overall: 'Average',
    quote: 'The app helps students track their spending.',
    feature: 'Daily Spending Overview',
    suggestion: 'Adding a reminder for daily expenses.',
    date: 'Nov 28, 2026',
    recommend: false,
  },
  {
    id: 'fb-27',
    rating: 4,
    overall: 'Needs Improvement',
    quote: 'Most of it.',
    feature: 'Other',
    suggestion: 'UI improvements.',
    date: 'Dec 16, 2026',
    recommend: true,
  },
  {
    id: 'fb-28',
    rating: 5,
    overall: 'Good',
    quote: 'All.',
    feature: 'Daily Spending Overview',
    date: 'Dec 24, 2026',
    recommend: true,
  },
];

export const FAQS: FaqItem[] = [
  {
    question: 'What changed in v1.7.32 (PocketPal.apk)?',
    answer:
      'v1.7.32 introduces a tutorial selection screen inside Settings with both the restored 6-step Quick and Brief guide and the full 65-step In-depth Walkthrough. First-time startup no longer launches a tutorial automatically, and both modes stay fully sandboxed so your real data is never altered.',
  },
  {
    question: 'Do the tutorials overwrite my real transactions?',
    answer:
      'No. Both the 6-step Quick Guide and the 65-step Complete Walkthrough run on isolated sandboxed demo data so your actual balances, expenses, settings, and savings goals stay completely protected.',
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
